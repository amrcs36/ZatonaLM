from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from langchain_google_genai.chat_models import GoogleAPIError, GoogleRateLimitError

from app.config import FRONTEND_ORIGIN, MAX_UPLOAD_MB
from app.compat_api import router as compatibility_router
from app.db import init_db, list_documents, save_document
from app.schemas import ChatRequest, GenerateExamRequest, SubmitExamRequest
from app.services.exams import generate_exam, grade_exam
from app.services.tutor_graph import ask_tutor
from app.services.vector_store import ingest_pdf

@asynccontextmanager
async def lifespan(_: FastAPI):
    # Create the SQLite tables before serving the first request.
    init_db()
    yield


app = FastAPI(
    title="ZatonaLM API",
    description="AI study assistant prototype using LangChain, LangGraph, ChromaDB and Gemini.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_ORIGIN, "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(compatibility_router)


@app.exception_handler(GoogleRateLimitError)
async def google_rate_limit_handler(_: Request, exc: GoogleRateLimitError) -> JSONResponse:
    """Quota/rate limit: tell the user to check billing or switch models."""
    return JSONResponse(
        status_code=429,
        content={
            "detail": (
                "Gemini quota for this model is exhausted. Check your plan/billing "
                "in Google AI Studio, wait for the quota to reset, or use a "
                "different GEMINI_MODEL."
            )
        },
    )


@app.exception_handler(GoogleAPIError)
async def google_api_error_handler(_: Request, exc: GoogleAPIError) -> JSONResponse:
    """Return a readable 503 when Gemini is overloaded or rate-limited."""
    return JSONResponse(
        status_code=503,
        content={
            "detail": (
                "The AI model is temporarily unavailable or rate-limited "
                "(Google 5xx/quota). Please try again in a moment."
            )
        },
    )


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "app": "ZatonaLM"}


@app.get("/documents")
def documents(subject: str | None = None) -> dict:
    return {"documents": list_documents(subject)}


@app.post("/upload")
async def upload_pdf(
    file: UploadFile = File(...),
    subject: str = Form(...),
    document_type: str = Form("lecture"),
) -> dict:
    if not subject.strip():
        raise HTTPException(status_code=400, detail="Subject is required.")
    if document_type not in {"lecture", "past_exam"}:
        raise HTTPException(status_code=400, detail="document_type must be lecture or past_exam.")
    filename = Path(file.filename or "uploaded.pdf").name
    if Path(filename).suffix.lower() != ".pdf":
        raise HTTPException(status_code=400, detail="Only PDF files are supported in this prototype.")

    # Reject oversized files before reading the whole body into memory.
    if file.size is not None and file.size > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File is too large. Limit: {MAX_UPLOAD_MB} MB.")
    content = await file.read()
    if not content.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="The uploaded file does not look like a valid PDF.")
    if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File is too large. Limit: {MAX_UPLOAD_MB} MB.")

    try:
        record = ingest_pdf(content, filename, subject.strip(), document_type)
        save_document(record)
        return {"message": "PDF indexed successfully.", **record}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (GoogleAPIError, GoogleRateLimitError):
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"PDF processing failed: {exc}") from exc


@app.post("/chat")
def chat(request: ChatRequest) -> dict:
    try:
        result = ask_tutor(
            question=request.question,
            subject=request.subject,
            session_id=request.session_id,
        )
        return result
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (GoogleAPIError, GoogleRateLimitError):
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Tutor request failed: {exc}") from exc


@app.post("/exam/generate")
def exam_generate(request: GenerateExamRequest) -> dict:
    try:
        return generate_exam(request.subject, request.mcq_count, request.short_count)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (GoogleAPIError, GoogleRateLimitError):
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Exam generation failed: {exc}") from exc


@app.post("/exam/submit")
def exam_submit(request: SubmitExamRequest) -> dict:
    try:
        answers = [answer.model_dump() for answer in request.answers]
        return grade_exam(request.exam_id, answers)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (GoogleAPIError, GoogleRateLimitError):
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Grading failed: {exc}") from exc
