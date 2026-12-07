from __future__ import annotations

import json
from uuid import uuid4

from langchain_core.messages import HumanMessage, SystemMessage

from app.db import get_exam, save_exam
from app.schemas import EssayGrades, ExamDraft
from app.services.ai import invoke_structured
from app.services.vector_store import retrieve_documents, sources_from_documents


def _format_context(documents) -> str:
    parts = []
    for index, document in enumerate(documents, start=1):
        name = document.metadata.get("document_name", "Unknown file")
        page = document.metadata.get("page", "?")
        parts.append(f"[SOURCE {index} | File: {name} | Page: {page}]\n{document.page_content}")
    return "\n\n---\n\n".join(parts)


def generate_exam(subject: str, mcq_count: int, short_count: int, document_ids: list[str] | None = None) -> dict:
    if mcq_count + short_count == 0:
        raise ValueError("Choose at least one question.")

    lecture_docs = retrieve_documents(
        subject=subject,
        query="core concepts, definitions, explanations, formulas and examples for exam preparation",
        document_type="lecture",
        k=10,
        document_ids=document_ids,
    )
    if not lecture_docs:
        raise ValueError("Upload at least one lecture PDF for this subject before generating an exam.")

    past_exam_docs = retrieve_documents(
        subject=subject,
        query="past exam questions, wording, question formats and difficulty patterns",
        document_type="past_exam",
        k=5,
    )

    lecture_context = _format_context(lecture_docs)
    exam_style_context = _format_context(past_exam_docs) if past_exam_docs else "No past exams have been uploaded. Use a balanced, standard university-exam style."

    prompt = f"""Create a practice exam for the subject: {subject}.
Generate exactly {mcq_count} MCQ questions and exactly {short_count} short-answer questions.
Use the lecture excerpts as the ONLY source of academic facts. Use the past-exam excerpts ONLY to infer wording, format and difficulty; never copy a past question verbatim.
Each MCQ must have exactly four distinct options. Its correct_answer must exactly match one option.
Each short_answer question must have a concise model answer and a rubric with 2-4 assessable points.
Every question must test a meaningful concept, not an unsupported fact. Include a topic and source_pages based on the lecture source labels. Use 1 point for MCQ and 3 points for short-answer questions.
Output only the requested structured exam object.

LECTURE EXCERPTS:
{lecture_context}

PAST EXAM STYLE EXCERPTS:
{exam_style_context}
"""
    structured_model = invoke_structured
    draft: ExamDraft = structured_model(
        ExamDraft,
        [
            SystemMessage(content="You are an expert university exam setter. Follow counts and schema exactly. Do not invent course content."),
            HumanMessage(content=prompt),
        ],
    )

    mcqs = [q for q in draft.questions if q.question_type == "mcq"]
    shorts = [q for q in draft.questions if q.question_type == "short_answer"]
    if len(mcqs) < mcq_count or len(shorts) < short_count:
        raise ValueError(
            "The model returned fewer questions than requested. Please generate again with a smaller exam."
        )

    selected = mcqs[:mcq_count] + shorts[:short_count]
    valid_lecture_pages = {
        int(document.metadata.get("page", 0))
        for document in lecture_docs
        if int(document.metadata.get("page", 0)) > 0
    }
    fallback_pages = sorted(valid_lecture_pages)[:3]
    question_records = []
    for question in selected:
        if question.question_type == "mcq":
            if len(question.options) != 4 or question.correct_answer not in question.options:
                raise ValueError("The model returned an invalid MCQ. Please generate the exam again.")
            points = 1
        else:
            if not question.rubric:
                raise ValueError("The model did not create a grading rubric for a short-answer question. Please try again.")
            points = 3
        grounded_pages = sorted(
            set(int(page) for page in question.source_pages if int(page) in valid_lecture_pages)
        ) or fallback_pages
        question_id = str(uuid4())
        question_records.append(
            {
                "id": question_id,
                **question.model_dump(),
                "points": points,
                "source_pages": grounded_pages,
            }
        )

    exam_id = str(uuid4())
    payload = {
        "id": exam_id,
        "subject": subject,
        "title": draft.title or f"{subject} Practice Exam",
        "questions": question_records,
        "sources": sources_from_documents(lecture_docs),
    }
    save_exam(exam_id, subject, payload)

    public_questions = [
        {
            "id": q["id"],
            "question_type": q["question_type"],
            "question": q["question"],
            "options": q["options"] if q["question_type"] == "mcq" else [],
            "topic": q["topic"],
            "points": q["points"],
        }
        for q in question_records
    ]
    return {
        "exam_id": exam_id,
        "subject": subject,
        "title": payload["title"],
        "questions": public_questions,
        "question_count": len(public_questions),
    }


def grade_exam(exam_id: str, submitted_answers: list[dict]) -> dict:
    exam = get_exam(exam_id)
    if not exam:
        raise ValueError("Exam not found. Generate a new exam and try again.")

    answer_map = {item["question_id"]: item.get("answer", "") for item in submitted_answers}
    questions = exam["questions"]
    short_questions = [q for q in questions if q["question_type"] == "short_answer"]

    essay_grades_by_id: dict[str, dict] = {}
    answered_short = [q for q in short_questions if str(answer_map.get(q["id"], "")).strip()]
    if answered_short:
        grading_payload = []
        for q in answered_short:
            grading_payload.append(
                {
                    "question_id": q["id"],
                    "question": q["question"],
                    "student_answer": answer_map.get(q["id"], ""),
                    "model_answer": q["correct_answer"],
                    "rubric": q["rubric"],
                    "maximum_points": q["points"],
                }
            )
        grading_prompt = f"""Evaluate these short-answer exam responses using the supplied rubric only.
Be fair and evidence-based. Award partial credit only for correct concepts. Do not reward unsupported or contradictory claims. Do not exceed maximum_points. Return one grade for every question_id.

SUBMISSIONS:
{json.dumps(grading_payload, ensure_ascii=False, indent=2)}
"""
        structured_grader = invoke_structured
        grade_output: EssayGrades = structured_grader(
            EssayGrades,
            [
                SystemMessage(content="You are a strict but fair university examiner. Grade against the rubric, not writing style."),
                HumanMessage(content=grading_prompt),
            ],
        )
        essay_grades_by_id = {grade.question_id: grade.model_dump() for grade in grade_output.grades}

    results = []
    total_score = 0.0
    total_possible = 0.0
    weak_topics: set[str] = set()
    review_pages: set[int] = set()

    for q in questions:
        question_id = q["id"]
        student_answer = str(answer_map.get(question_id, "")).strip()
        maximum = float(q["points"])
        total_possible += maximum

        if q["question_type"] == "mcq":
            correct = student_answer.casefold().strip() == str(q["correct_answer"]).casefold().strip()
            earned = maximum if correct else 0.0
            feedback = "Correct." if correct else f"Not quite. Review the explanation: {q['explanation']}"
            missing = [] if correct else [q["topic"]]
        else:
            grade = essay_grades_by_id.get(question_id)
            if not student_answer:
                earned = 0.0
                feedback = "No answer submitted. Review the model answer and rubric."
                missing = q["rubric"][:]
            elif not grade:
                earned = 0.0
                feedback = "This response could not be graded. Please try submitting again."
                missing = q["rubric"][:]
            else:
                earned = max(0.0, min(maximum, float(grade.get("score", 0))))
                feedback = str(grade.get("feedback", "Review the rubric."))
                missing = grade.get("missing_concepts", [])

        total_score += earned
        if earned < maximum:
            weak_topics.add(q["topic"])
            for page in q.get("source_pages", []):
                review_pages.add(int(page))

        results.append(
            {
                "question_id": question_id,
                "question": q["question"],
                "question_type": q["question_type"],
                "student_answer": student_answer,
                "correct_answer": q["correct_answer"],
                "earned_points": round(earned, 2),
                "maximum_points": maximum,
                "feedback": feedback,
                "missing_concepts": missing,
                "topic": q["topic"],
                "source_pages": q.get("source_pages", []),
            }
        )

    percentage = round((total_score / total_possible) * 100, 1) if total_possible else 0.0
    return {
        "exam_id": exam_id,
        "title": exam["title"],
        "subject": exam["subject"],
        "score": round(total_score, 2),
        "total": round(total_possible, 2),
        "percentage": percentage,
        "results": results,
        "weak_topics": sorted(weak_topics),
        "review_pages": sorted(review_pages),
    }
