# Sekku

Sekku is a full-stack, AI-powered code review and repository intelligence platform. It analyzes GitHub repositories by leveraging Retrieval-Augmented Generation (RAG) and Large Language Models (LLMs) to provide automated, semantic code reviews across security, performance, architecture, and code quality vectors.

## Architecture Overview

The system is decoupled into a React SPA and a FastAPI backend service. The backend handles repository fetching, chunking, embedding, vector storage, and structured LLM review generation.

```mermaid
graph TD
    subgraph Frontend
        UI[React / Vite SPA]
    end

    subgraph Backend Services [FastAPI Backend]
        API[API Router]
        Auth[Auth Service]
        GHService[GitHub Fetcher]
        RAG[RAG Service]
        LLM[LLM Review Service]
    end

    subgraph External Dependencies
        GH[GitHub API]
        Gemini[Google Gemini API]
    end

    subgraph Storage
        Chroma[(ChromaDB)]
        SQLite[(SQLite)]
    end

    UI <-->|REST| API
    API --> Auth
    Auth <--> SQLite
    
    API --> GHService
    GHService <-->|Fetch Source| GH
    
    API --> RAG
    RAG <-->|Embeddings / Search| Chroma
    
    API --> LLM
    LLM <-->|Structured Prompts| Gemini
    RAG -->|Semantic Context| LLM
```

## Core Technologies

### Backend
* **FastAPI**: Asynchronous REST API framework.
* **LangChain & Google GenAI**: Orchestrates the LLM chains using Gemini models (e.g., `gemini-2.5-flash`).
* **ChromaDB & Sentence Transformers**: Local vector database utilizing `all-MiniLM-L6-v2` for semantic search and context retrieval.
* **SQLite**: Relational persistence for user accounts and historical review data.
* **PyGithub**: Integration with GitHub for fetching repository contents.

### Frontend
* **React 18 & Vite**: Component-based UI with fast HMR.
* **Lucide React**: Vector iconography.
* **Vanilla CSS**: Custom design system without heavy component libraries.

## Local Development

### Prerequisites
* Python 3.12+
* Node.js 18+
* GitHub Personal Access Token
* Google Gemini API Key

### Backend Setup

1. Initialize the virtual environment and install dependencies:
```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

2. Configure environment variables:
```bash
cp .env.example .env
```
Ensure you populate `GEMINI_API_KEY`, `GITHUB_TOKEN`, and `AUTH_SECRET_KEY` in the `.env` file.

3. Start the API server:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### Frontend Setup

1. Install Node modules:
```bash
cd frontend
npm install
```

2. Start the development server:
```bash
npm run dev
```
The frontend will be served at `http://localhost:5173`.

## Deployment

The repository includes a `render.yaml` specification for deploying the backend via Render as a standard web service using Python 3.12. The frontend can be statically built (`npm run build`) and served via any standard CDN or static host.
