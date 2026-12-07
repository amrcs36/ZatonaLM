# ZatonaLM — Integrated Starter

AI study assistant prototype: upload lecture PDFs / past exams, chat with an
AI tutor grounded in those documents, and generate + grade practice exams.

- **Backend:** FastAPI, LangChain, LangGraph, ChromaDB, Google Gemini (Python)
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4

## Project layout

```
ZatonaLM_Integrated/
  backend/
    app/
      main.py           FastAPI app (legacy endpoints, lifespan startup)
      compat_api.py     /api endpoints used by the frontend
      db.py             SQLite helpers (documents, exams)
      config.py         Environment configuration
      schemas.py        Pydantic models
      services/
        ai.py           Gemini chat + embedding models
        vector_store.py PDF ingestion, retrieval, deletion
        tutor_graph.py  LangGraph RAG tutor
        exams.py        Exam generation + grading
    .env.example        Copy to .env and set GOOGLE_API_KEY
    requirements.txt
  frontend/
    src/
      App.tsx, screens/, components/, types.ts, apiError.ts
    package.json
```

## Backend setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env and set GOOGLE_API_KEY to a real key from https://aistudio.google.com/apikey
uvicorn app.main:app --reload --host 127.0.0.1 --port 8010
```

The app creates `backend/data/zatona.sqlite3` and `backend/data/chroma` on first
run (both are git-ignored).

## Frontend setup

```powershell
cd frontend
npm install
npm run dev
```

The dev server runs on `http://127.0.0.1:5173` and proxies `/api` to
`http://127.0.0.1:8010` (see `vite.config.ts`).

## Configuration

| Variable          | Default                 | Notes                                   |
| ----------------- | ----------------------- | --------------------------------------- |
| `GOOGLE_API_KEY`  | —                       | Required. Chat + embeddings.            |
| `GEMINI_MODEL`    | `gemini-4-hydrogen`     | Gemini 4 Hydrogen (GA).                 |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.5-flash-lite` | Used only when the primary is out of quota/overloaded. Empty = disabled. |
| `EMBEDDING_MODEL` | `gemini-embedding-001`  | Used by ChromaDB.                       |
| `MAX_UPLOAD_MB`   | `15`                    | The frontend enforces the same limit.   |
| `CHROMA_DIR`      | `./data/chroma`         | Vector store directory.                 |
| `SQLITE_PATH`     | `./data/zatona.sqlite3` | Metadata database.                      |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | CORS origin.                            |

## Run it on another machine

```powershell
git clone https://github.com/<your-user>/<your-repo>.git
cd <your-repo>\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# put your OWN key in .env -> GOOGLE_API_KEY=...
uvicorn app.main:app --reload --host 127.0.0.1 --port 8010
```

Then in a second terminal:

```powershell
cd <your-repo>\frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

> **Every user needs their own `GOOGLE_API_KEY`.** The key is billed and
> rate-limited per Google account, so it is never committed to the repository.

## Checks

```powershell
# Frontend type-check + production build
cd frontend
npm run build

# Backend syntax check
cd backend
python -m compileall app
```

## Security notes

- `backend/.env` holds your API key and is git-ignored. Never commit it.
- `backend/data/` (SQLite DB + Chroma vectors + your uploaded PDFs) is
  git-ignored, so private study material is not published.
- If a key ever lands in a commit, revoke it immediately in
  https://aistudio.google.com/apikey and create a new one.
