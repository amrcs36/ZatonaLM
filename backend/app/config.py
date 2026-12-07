from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")

DATA_DIR = BACKEND_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip()
# Optional model used only when the primary is out of quota / overloaded.
# Leave empty to always use GEMINI_MODEL.
GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "").strip()
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "gemini-embedding-001")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "15"))

_chroma_dir = Path(os.getenv("CHROMA_DIR", "./data/chroma"))
CHROMA_DIR = _chroma_dir if _chroma_dir.is_absolute() else BACKEND_DIR / _chroma_dir
CHROMA_DIR.mkdir(parents=True, exist_ok=True)

_sqlite_path = Path(os.getenv("SQLITE_PATH", "./data/zatona.sqlite3"))
SQLITE_PATH = _sqlite_path if _sqlite_path.is_absolute() else BACKEND_DIR / _sqlite_path
SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)

FRONTEND_ORIGIN = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")


def require_google_api_key() -> str:
    if not GOOGLE_API_KEY or GOOGLE_API_KEY == "PASTE_YOUR_GEMINI_API_KEY_HERE":
        raise RuntimeError(
            "Gemini API key is missing. Add GOOGLE_API_KEY to backend/.env "
            "and restart the backend."
        )
    return GOOGLE_API_KEY
