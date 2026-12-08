<p align="center"><img src="docs/banner.svg" alt="Sekku, with Sek the reviewer" width="100%"></p>

**Sekku** reads a whole public GitHub repo, scores it, and marks up what to fix: the file, the line and the change to make. Four passes (security, performance, architecture, code quality) run over the code with RAG context from the rest of the repo.

<p align="center"><img src="docs/landing.png" alt="Landing page" width="49%"> <img src="docs/report.png" alt="Review report" width="49%"></p>

## What you get

- A score out of 100, per-pass scores, and findings with severity, file, line and a suggested fix
- A ruler of hotspots per file, built from the real line numbers
- History of past reviews, and "copy as markdown" for any report
- Sign in with email and password; reviews are cached per repo fingerprint

## How it works

```
React + Vite  ──REST──▶  FastAPI ──▶ GitHub (fetch .py .js .ts .jsx .tsx)
                            │──▶ ChromaDB + MiniLM embeddings (repo context)
                            │──▶ Gemini, then Ollama if Gemini fails
                            └──▶ SQLite (users, history)
```

## Run it

You need Python 3.12+, Node 18+, a GitHub token and a Gemini key (or a local Ollama model).

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # set GITHUB_TOKEN, GEMINI_API_KEY, AUTH_SECRET_KEY
uvicorn app.main:app --reload --port 8000

# frontend (new terminal)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

The frontend reads `VITE_API_BASE_URL` (default `http://localhost:8000`).

## Models

Gemini answers first. If it hits a quota or rate limit, the same prompt goes to a local Ollama model.

```env
LLM_PROVIDERS=gemini,ollama     # "ollama" alone skips Gemini
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen3:8b
```

## Deploy

- **Frontend:** `npm run build`, then host `dist/` on Cloudflare Pages or any static host.
- **Backend:** needs about 1 GB RAM and a persistent disk for SQLite and Chroma. Fly.io, Railway or Render (paid, with a disk) all work; `render.yaml` is included.
- Before going live, set a long random `AUTH_SECRET_KEY` and set `ALLOWED_ORIGINS` to your frontend URL instead of `*`.

## Design

Dark desk, cream printout, highlighter marks. Type is Dela Gothic One and Martian Mono, both bundled. Sek, the mascot, follows your cursor and covers his eyes when you type a password.
