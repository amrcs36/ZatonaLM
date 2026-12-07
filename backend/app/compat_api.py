from __future__ import annotations

import base64
import binascii
from datetime import datetime
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from app.config import MAX_UPLOAD_MB
from app.db import (
    delete_document as delete_document_record,
    delete_documents_for_subject,
    get_exam,
    list_documents,
    save_document,
)
from app.services.exams import generate_exam, grade_exam
from app.services.tutor_graph import ask_tutor
from app.services.vector_store import delete_document_vectors, ingest_pdf
from langchain_google_genai.chat_models import GoogleAPIError, GoogleRateLimitError

router = APIRouter(prefix="/api")


def _subject_id(name: str) -> str:
    # Subject IDs are opaque browser values. Keeping the original subject string
    # also supports non-Latin subject names without collisions.
    return name


def _format_date(value: str) -> tuple[str, str]:
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return dt.strftime("%b %d, %Y"), dt.strftime("%b %d")
    except Exception:
        return value, value


def _material_view(record: dict[str, Any]) -> dict[str, Any]:
    uploaded, uploaded_short = _format_date(str(record.get("created_at", "")))
    filename = str(record.get("filename", "Uploaded PDF"))
    subject = str(record.get("subject", ""))
    doc_type = "Past Exam" if record.get("document_type") == "past_exam" else "Lecture / Notes"
    short_title = filename[:-4] if filename.lower().endswith(".pdf") else filename
    if len(short_title) > 36:
        short_title = short_title[:33] + "..."
    return {
        "id": str(record["id"]),
        "title": filename,
        "shortTitle": short_title,
        "subjectId": _subject_id(subject),
        "subjectName": subject,
        "docType": doc_type,
        "uploadedAt": uploaded,
        "uploadedAtShort": uploaded_short,
        "summary": f"{record.get('pages', 0)} pages · {record.get('chunks', 0)} searchable sections",
    }


def _subject_name(subject_id: str) -> str:
    docs = list_documents()
    for record in docs:
        if _subject_id(str(record.get("subject", ""))) == subject_id:
            return str(record["subject"])
    raise HTTPException(status_code=400, detail="No uploaded materials found for this subject. Upload a PDF first.")


@router.get("/subjects")
def get_subjects() -> dict[str, Any]:
    records = list_documents()
    names = list(dict.fromkeys(str(row["subject"]) for row in records if row.get("subject")))
    subjects = [{"id": _subject_id(name), "name": name, "shortName": name[:14]} for name in names]
    return {"subjects": subjects}


@router.get("/materials")
def get_materials(subjectId: str | None = None) -> dict[str, Any]:
    all_records = list_documents()
    all_materials = [_material_view(row) for row in all_records]
    filtered = [m for m in all_materials if not subjectId or m["subjectId"] == subjectId]
    return {"materials": filtered, "allMaterials": all_materials}


@router.post("/materials")
async def upload_material(request: Request) -> JSONResponse:
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid upload request."}, status_code=400)
    if not isinstance(body, dict):
        return JSONResponse({"error": "Invalid upload request."}, status_code=400)
    filename = str(body.get("filename") or "").strip()
    subject = str(body.get("subjectName") or "").strip()
    encoded = body.get("fileBase64")
    doc_type_raw = body.get("docType")

    if not filename.lower().endswith(".pdf"):
        return JSONResponse({"error": "Please select a valid PDF file."}, status_code=400)
    if not subject:
        return JSONResponse({"error": "Please enter or select a subject."}, status_code=400)
    if not isinstance(encoded, str) or not encoded:
        return JSONResponse({"error": "The selected PDF could not be read."}, status_code=400)
    document_type = "past_exam" if doc_type_raw == "Past Exam" else "lecture"
    try:
        file_bytes = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        return JSONResponse({"error": "Invalid PDF upload data."}, status_code=400)
    if not file_bytes.startswith(b"%PDF"):
        return JSONResponse({"error": "The uploaded file is not a valid PDF."}, status_code=400)
    if len(file_bytes) > MAX_UPLOAD_MB * 1024 * 1024:
        return JSONResponse({"error": f"File is too large. The current limit is {MAX_UPLOAD_MB} MB."}, status_code=413)

    existing_names = {str(row["subject"]) for row in list_documents()}
    canonical_subject = next(
        (name for name in existing_names if name.casefold() == subject.casefold()),
        subject,
    )

    try:
        record = ingest_pdf(file_bytes, filename, canonical_subject, document_type)
        save_document(record)
        material = _material_view({**record, "created_at": datetime.now().astimezone().isoformat()})
        return JSONResponse({"material": material}, status_code=201)
    except ValueError as exc:
        return JSONResponse({"error": str(exc)}, status_code=422)
    except (GoogleAPIError, GoogleRateLimitError):
        raise
    except Exception as exc:
        return JSONResponse({"error": f"PDF processing failed: {exc}"}, status_code=500)


@router.delete("/materials/{document_id}")
def remove_material(document_id: str) -> dict[str, Any]:
    existing = next((row for row in list_documents() if str(row["id"]) == document_id), None)
    if not existing:
        raise HTTPException(status_code=404, detail="Document not found.")
    delete_document_vectors(document_id)
    delete_document_record(document_id)
    return {"deletedId": document_id}


@router.delete("/subjects/{subject_id:path}")
def remove_subject(subject_id: str) -> dict[str, Any]:
    # The subject value itself is used as its ID, including spaces and non-English text.
    rows = [row for row in list_documents() if str(row["subject"]) == subject_id]
    if not rows:
        raise HTTPException(status_code=404, detail="Subject not found.")
    for row in rows:
        delete_document_vectors(str(row["id"]))
    delete_documents_for_subject(subject_id)
    return {"deletedSubjectId": subject_id}


@router.post("/tutor/chat")
def tutor_chat(payload: dict[str, Any]) -> dict[str, Any]:
    message = str(payload.get("message") or "").strip()
    if not message:
        raise HTTPException(status_code=400, detail="Message cannot be empty.")
    if len(message) > 4000:
        raise HTTPException(status_code=400, detail="Message is too long. Please shorten it.")
    subject_id = str(payload.get("subjectId") or "")
    subject = _subject_name(subject_id)
    session_id = str(payload.get("sessionId") or "zatona-default-session")
    try:
        result = ask_tutor(question=message, subject=subject, session_id=session_id)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    answer = str(result.get("answer", ""))
    sources = result.get("sources", [])
    return {
        "reply": {
            "title": "Let's understand it",
            "intro": answer,
            "sources": [
                {
                    "title": f"{source.get('document_name', 'Course material')} · Page {source.get('page', '?')}",
                    "excerpt": f"Referenced from page {source.get('page', '?')} of your uploaded material.",
                }
                for source in sources
            ],
        }
    }


@router.post("/exam/generate")
def exam_generate(payload: dict[str, Any]) -> dict[str, Any]:
    subject = _subject_name(str(payload.get("subjectId") or ""))
    try:
        question_count = max(1, min(15, int(payload.get("questionCount") or 5)))
    except (TypeError, ValueError):
        question_count = 5
    qtypes = payload.get("questionTypes") or ["mcq", "short_answer"]
    if not isinstance(qtypes, list):
        qtypes = ["mcq", "short_answer"]
    want_mcq = "mcq" in qtypes
    want_short = "short_answer" in qtypes
    if not want_mcq and not want_short:
        raise HTTPException(status_code=400, detail="Choose at least one question type.")
    if want_mcq and want_short:
        mcq_count = (question_count + 1) // 2
        short_count = question_count - mcq_count
    elif want_mcq:
        mcq_count, short_count = question_count, 0
    else:
        mcq_count, short_count = 0, question_count

    raw_ids = payload.get("materialIds") or []
    selected_ids = [str(x) for x in raw_ids] if isinstance(raw_ids, list) else []
    try:
        exam = generate_exam(subject, mcq_count, short_count, document_ids=selected_ids or None)
        stored = get_exam(exam["exam_id"])
        if not stored:
            raise RuntimeError("Generated exam could not be retrieved from local storage.")
        questions = []
        for q in stored.get("questions", []):
            pages = q.get("source_pages") or []
            page_text = ", ".join(str(p) for p in pages) if pages else "see lecture"
            source_ref = f"{subject} · Page {page_text}"
            questions.append({
                "id": q["id"],
                "type": q["question_type"],
                "prompt": q["question"],
                "options": q.get("options", []),
                # Answer key and rubric intentionally stay on the server until submission.
                "keyIdea": "",
                "explanation": "",
                "topic": q.get("topic", "General concepts"),
                "sourceRef": source_ref,
            })
        return {
            "examId": exam["exam_id"],
            "examTitle": exam["title"],
            "subjectId": subject,
            "subjectName": subject,
            "questions": questions,
        }
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@router.post("/exam/submit")
def exam_submit(payload: dict[str, Any]) -> dict[str, Any]:
    exam_id = str(payload.get("examId") or "")
    if not exam_id:
        raise HTTPException(status_code=400, detail="Missing exam ID. Please generate a new exam.")
    stored = get_exam(exam_id)
    if not stored:
        raise HTTPException(status_code=404, detail="Exam not found. Please generate a new exam.")

    # Resolve the subject up front: it is used both in the per-question source
    # references below and in the final payload.
    subject = str(payload.get("subjectName") or stored.get("subject", ""))
    subject_id = str(payload.get("subjectId") or subject)

    questions_from_client = payload.get("questions") or []
    answers_map = payload.get("answers") or {}
    submitted = []
    for question in questions_from_client:
        question_id = str(question.get("id") or "")
        record = answers_map.get(question_id) or {}
        answer = ""
        if question.get("type") == "mcq":
            option_index = record.get("selectedOptionIndex")
            options = question.get("options") or []
            if isinstance(option_index, int) and 0 <= option_index < len(options):
                answer = str(options[option_index])
        else:
            answer = str(record.get("textAnswer") or "")
        submitted.append({"question_id": question_id, "answer": answer})

    try:
        result = grade_exam(exam_id, submitted)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    answer_by_id = {row["question_id"]: row for row in result.get("results", [])}
    stored_questions = {row["id"]: row for row in stored.get("questions", [])}
    breakdown = []
    for index, (question_id, graded) in enumerate(answer_by_id.items(), start=1):
        q = stored_questions.get(question_id, {})
        maximum = float(graded.get("maximum_points", 0))
        earned = float(graded.get("earned_points", 0))
        pages = q.get("source_pages") or []
        source_ref = f"{stored.get('subject', subject)} · Page {', '.join(str(p) for p in pages) if pages else 'see lecture'}"
        breakdown.append({
            "questionId": question_id,
            "number": index,
            "type": q.get("question_type", "mcq"),
            "prompt": graded.get("question", ""),
            "isCorrect": earned >= maximum and maximum > 0,
            "userAnswer": graded.get("student_answer", ""),
            "keyIdea": q.get("correct_answer", ""),
            "explanation": q.get("explanation", graded.get("feedback", "")),
            "topic": graded.get("topic", ""),
            "sourceRef": source_ref,
        })

    return {
        "result": {
            "subjectId": subject_id,
            "subjectName": subject,
            "score": result.get("score", 0),
            "total": result.get("total", 0),
            "percentage": result.get("percentage", 0),
            "topicsToRevise": result.get("weak_topics", []),
            "breakdown": breakdown,
        }
    }
