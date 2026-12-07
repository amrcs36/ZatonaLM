from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    question: str = Field(min_length=1, max_length=4000)
    session_id: str = Field(min_length=1, max_length=100)


class GenerateExamRequest(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    mcq_count: int = Field(default=5, ge=0, le=15)
    short_count: int = Field(default=2, ge=0, le=5)


class AnswerItem(BaseModel):
    question_id: str
    answer: str = ""


class SubmitExamRequest(BaseModel):
    exam_id: str
    answers: list[AnswerItem]


class QuestionDraft(BaseModel):
    question_type: Literal["mcq", "short_answer"]
    question: str
    options: list[str] = Field(default_factory=list)
    correct_answer: str
    explanation: str
    topic: str
    points: int = Field(default=1, ge=1, le=10)
    rubric: list[str] = Field(default_factory=list)
    source_pages: list[int] = Field(default_factory=list)


class ExamDraft(BaseModel):
    title: str
    questions: list[QuestionDraft]


class OneEssayGrade(BaseModel):
    question_id: str
    score: float = Field(ge=0)
    feedback: str
    missing_concepts: list[str] = Field(default_factory=list)


class EssayGrades(BaseModel):
    grades: list[OneEssayGrade]
