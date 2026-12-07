from __future__ import annotations

from functools import lru_cache
from typing import Any

from langchain_core.messages import BaseMessage
from langchain_google_genai import ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings
from langchain_google_genai.chat_models import GoogleAPIError, GoogleRateLimitError

from app.config import (
    EMBEDDING_MODEL,
    GEMINI_FALLBACK_MODEL,
    GEMINI_MODEL,
    require_google_api_key,
)

# Errors that mean "this model cannot serve the request right now" (overload,
# quota, rate limit). They are safe to retry on the fallback model.
TRANSIENT_MODEL_ERRORS = (GoogleAPIError, GoogleRateLimitError)


def _new_chat_model(model_name: str) -> ChatGoogleGenerativeAI:
    # Gemini 4 Hydrogen uses fixed sampling defaults, so no ``temperature`` is
    # passed (the SDK would warn that it is ignored).
    return ChatGoogleGenerativeAI(
        model=model_name,
        google_api_key=require_google_api_key(),
        max_retries=2,
    )


@lru_cache(maxsize=1)
def get_chat_model() -> ChatGoogleGenerativeAI:
    """Primary model from GEMINI_MODEL (default: Gemini 4 Hydrogen)."""
    return _new_chat_model(GEMINI_MODEL)


@lru_cache(maxsize=1)
def get_fallback_chat_model() -> ChatGoogleGenerativeAI | None:
    """Optional model used when the primary is out of quota or overloaded."""
    if not GEMINI_FALLBACK_MODEL or GEMINI_FALLBACK_MODEL == GEMINI_MODEL:
        return None
    return _new_chat_model(GEMINI_FALLBACK_MODEL)


def _chat_models() -> list[ChatGoogleGenerativeAI]:
    models = [get_chat_model()]
    fallback = get_fallback_chat_model()
    if fallback is not None:
        models.append(fallback)
    return models


def invoke_chat(messages: list[BaseMessage]) -> Any:
    """Invoke the chat model, falling back on quota/overload errors."""
    last_error: Exception | None = None
    for model in _chat_models():
        try:
            return model.invoke(messages)
        except TRANSIENT_MODEL_ERRORS as exc:
            last_error = exc
    if last_error is not None:
        raise last_error
    raise RuntimeError("No chat model is configured.")


def invoke_structured(output_schema: Any, messages: list[BaseMessage]) -> Any:
    """Structured-output variant of :func:`invoke_chat`."""
    last_error: Exception | None = None
    for model in _chat_models():
        try:
            return model.with_structured_output(output_schema).invoke(messages)
        except TRANSIENT_MODEL_ERRORS as exc:
            last_error = exc
    if last_error is not None:
        raise last_error
    raise RuntimeError("No chat model is configured.")


@lru_cache(maxsize=1)
def get_embeddings() -> GoogleGenerativeAIEmbeddings:
    """Create the embedding model used by Chroma for both documents and queries."""
    return GoogleGenerativeAIEmbeddings(
        model=EMBEDDING_MODEL,
        google_api_key=require_google_api_key(),
    )
