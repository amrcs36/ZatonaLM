# <img width="131" height="48" alt="image" src="https://github.com/user-attachments/assets/2b5f83ab-5e09-4113-bc01-047dbee3bcc0" /> ZatonaLM

Upload your lecture PDFs, ask an AI tutor questions about them, and generate
practice exams — all running on your own computer.

**Stack:** FastAPI + LangChain + ChromaDB + Gemini (backend) · React + Vite (frontend)
---
<img width="1492" height="765" alt="image" src="https://github.com/user-attachments/assets/faf3b246-6d1b-4271-b609-6eb367e4e411" />

---

## ✅ What you need first

| Tool | Version | Download |
|---|---|---|
| Python | 3.11 or newer | https://www.python.org/downloads/ |
| Node.js | 18 or newer | https://nodejs.org/ |
| Gemini API key | free | https://aistudio.google.com/apikey |

> ⚠️ **Windows:** when installing Python, tick **"Add python.exe to PATH"** on the first screen.

---

## 1️⃣ Download the project

**Option A — no Git needed (easiest)**

1. Click the green **Code** button at the top of this page
2. Click **Download ZIP**
3. Right-click the ZIP → **Extract All**
4. Open the extracted folder in a terminal

**Option B — with Git**

```bash
git clone https://github.com/amrcs36/ZatonaLM.git
cd ZatonaLM
```

---

## 2️⃣ Start the backend

Open a terminal **inside the project folder** and run:

### Windows (PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
notepad .env
```

### macOS / Linux

```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp .env.example .env
nano .env
```

**In the file that just opened**, replace this line:

```
GOOGLE_API_KEY=PASTE_YOUR_GEMINI_API_KEY_HERE
```

with your real key:

```
GOOGLE_API_KEY=AIza...your key here...
```

Save and close. Then start the server:

```powershell
# Windows
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

```bash
# macOS / Linux
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

✅ You should see:

```
Uvicorn running on http://127.0.0.1:8010
```

**Leave this window open.** If you close it, the app stops working.

---

## 3️⃣ Start the frontend

Open a **second terminal** in the project folder:

```powershell
cd frontend
npm install
npm run dev
```

✅ You should see:

```
Local: http://127.0.0.1:5173/
```

---

## 4️⃣ Open the app

Go to **http://127.0.0.1:5173** in your browser.

### Try it in 3 steps

1. **My Materials** → upload a PDF that contains **real text** (not a scanned image)
2. **AI Tutor** → ask a question about it
3. **Exam Lab** → generate a 5-question practice exam

---

## 🛠 Troubleshooting

| Problem | Fix |
|---|---|
| `python` is not recognized | Reinstall Python and tick **"Add python.exe to PATH"** |
| `npm` is not recognized | Reinstall Node.js, then close and reopen the terminal |
| `Activate.ps1 cannot be loaded` | You don't need to activate — use `.\.venv\Scripts\python.exe` directly (as shown above) |
| Port 8010 already in use | Use `--port 8020` in the backend command, and change `8010` → `8020` in `frontend/vite.config.ts` |
| `The AI model is temporarily unavailable` | Google is overloaded. Wait a few seconds and try again |
| `quota ... exceeded` | Your free Gemini quota ran out. Wait for it to reset, enable billing, or create a new key in a new Google project |
| `401` / `API key not valid` | The key in `backend/.env` is wrong. Fix it and **restart the backend** |
| Upload says "no text found" | The PDF is a scan. Use a text-based PDF (try Ctrl+F inside the PDF — if search works, it has text) |
| Changes to `.env` do nothing | `.env` is only read at startup — stop the backend (`Ctrl+C`) and start it again |

---


## 📁 Project structure

```
backend/
  app/
    main.py            FastAPI app + startup
    compat_api.py      /api endpoints used by the UI
    db.py              SQLite helpers
    config.py          Reads .env
    services/
      ai.py            Gemini chat + embeddings
      vector_store.py  PDF ingestion + search
      tutor_graph.py   RAG tutor
      exams.py         Exam generation + grading
  .env.example         Copy to .env, add your key
  requirements.txt

frontend/
  src/
    App.tsx, screens/, components/
  vite.config.ts       Proxies /api to the backend
```

---



افتح **http://127.0.0.1:5173** وارفع PDF فيه نص حقيقي.

> المفتاح من: https://aistudio.google.com/apikey — وكل واحد محتاج مفتاحه الخاص.
