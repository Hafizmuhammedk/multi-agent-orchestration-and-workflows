# Mentrex Academy Multi-Agent AI Assistant

> A full-stack student support assistant that routes every message to the right specialist: course guidance, finance support, or PDF-grounded answers.

```text
React + Vite frontend
FastAPI backend
Agno multi-agent router
Airtable course and fee data
Pinecone PDF RAG
Groq answer generation
Redis caching on the Compute Engine VM
```

## At A Glance

| Area | What It Does |
| --- | --- |
| Smart routing | Sends each student message to the best specialist automatically. |
| Course support | Alex answers course, syllabus, batch, certification, and admission questions. |
| Finance support | Simon answers fee, duration, EMI, discount, refund, and callback questions. |
| PDF RAG | Ethan answers only from uploaded PDFs using Pinecone retrieval. |
| Streaming chat | `/chat/stream` returns Server-Sent Events for a live chat feel. |
| Conversation history | SQLite stores conversations and messages locally. |
| Shared cache | Redis stores shared routing, history, rate, and response-cache state in production. |
| Upload flow | PDFs can be uploaded, chunked, embedded, and indexed per session. |

## Specialists

| Agent | Role | Handles |
| --- | --- | --- |
| **Alex** | Course Advisor | Courses, syllabus, admissions, batches, certifications, career guidance, learning paths |
| **Simon** | Financial Manager | Fees, duration, payment plans, EMI, discounts, refunds, callback/contact requests |
| **Ethan** | PDF RAG Agent | Questions answered only from uploaded PDF content |

## Feature Highlights

- Session-aware multi-agent conversations.
- Final response metadata showing which specialist answered.
- Direct all-fees support for questions like "What should I know about course fees and payment plans?"
- Simon fee guard to prevent guessed or invented financial figures.
- Contact request flow with name, phone, email, reason, and explicit confirmation.
- Airtable-backed course and fee tools.
- PDF upload, Pinecone indexing, and PDF-only question answering.
- Groq chat models for agents and RAG answer generation.
- Gemini embeddings for Pinecone vector search.
- React dashboard with live specialist status and chat history.

## Architecture

```text
Student
  |
  v
React Frontend
  |
  v
FastAPI Backend
  |
  v
Agno Team Router
  |--------------------|--------------------|
  v                    v                    v
Alex                 Simon                Ethan
Course Advisor       Finance Manager      PDF RAG Agent
  |                    |                    |
  v                    v                    v
Airtable Courses     Airtable Fees        Pinecone PDF Context
                                           |
                                           v
                                      Groq Answer
```

## Repository Structure

```text
.
|-- backend/
|   |-- app/
|   |   |-- agents/       # Alex, Simon, Ethan factories
|   |   |-- core/         # logger, paths, event helpers
|   |   |-- prompts/      # specialist and router prompts
|   |   |-- rag/          # PDF ingest and RAG inference
|   |   |-- schemas/      # Pydantic request/response models
|   |   |-- services/     # AI service and conversation store
|   |   |-- tools/        # Airtable, fee, course, and guard tools
|   |   `-- main.py       # FastAPI application
|   |-- main.py           # wrapper for uvicorn main:app
|   |-- orchestrator.py   # wrapper for terminal chat
|   `-- requirements.txt
|-- frontend/
|   |-- src/
|   |-- package.json
|   `-- vite.config.ts
`-- README.md
```

## Tech Stack

| Layer | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, Axios, Framer Motion, Lucide React, React Markdown |
| API | FastAPI, Pydantic, Server-Sent Events |
| Agents | Agno Team, Agno Agents, Groq |
| Data | PostgreSQL/SQLite, Airtable, Pinecone, Redis |
| RAG | LangChain, Pinecone, Gemini embeddings, Groq generation |
| Integrations | Gmail tools, Airtable API |

## Quick Start

### 1. Clone And Enter The Project

```bash
git clone https://github.com/Hafizmuhammedk/multi-agent-orchestration-and-workflows.git
cd multi-agent-orchestration-and-workflows
```

### 2. Configure Environment

Create a `.env` file at the project root or in the backend runtime environment.

```env
GROQ_API_KEY=
model=

AIRTABLE_TOKEN=
AIRTABLE_BASE_ID=
AIRTABLE_COURSES_TABLE=
AIRTABLE_FEES_TABLE=

GOOGLE_API_KEY=
PINECONE_API_KEY=
index_name=
RAG_DEFAULT_NAMESPACE=default

CONTACT_REQUEST_TO_EMAIL=
```

Important notes:

- `model` is the Groq chat model used by agents and RAG answer generation.
- `GOOGLE_API_KEY` is used for `models/gemini-embedding-001` embeddings.
- `index_name` is the Pinecone index name used by the RAG modules.
- Gmail contact sending expects `backend/credentials.json` and `backend/token.json`.

### 3. Start The Backend

```bash
cd backend
python -m venv .venv
```

Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
python -m pip install -r requirements.txt
```

Run FastAPI:

```bash
uvicorn main:app --reload --port 8000
```

Open API docs:

```text
http://localhost:8000/docs
```

### 4. Start The Frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the app:

```text
http://localhost:5173
```

## API Reference

### Health

```http
GET /
```

Returns backend status.

### Chat

```http
POST /chat
Content-Type: application/json
```

```json
{
  "message": "What are the course fees?",
  "session_id": "default"
}
```

Returns:

- assistant response
- selected agent
- session id
- stored assistant message

### Streaming Chat

```http
POST /chat/stream
Content-Type: application/json
```

Server-Sent Event format:

```text
data: {"chunk":"...", "agent": null}
data: {"chunk":"", "agent": {"id":"financial-manager","name":"Simon","role":"Financial Manager"}, "done": true}
```

### Conversations

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/conversations` | List conversations |
| POST | `/conversations` | Create a conversation |
| GET | `/conversations/{conversation_id}` | Get one conversation |
| PATCH | `/conversations/{conversation_id}` | Rename a conversation |
| DELETE | `/conversations/{conversation_id}` | Delete a conversation |

### Upload A PDF For Ethan

```http
POST /rag/upload
Content-Type: multipart/form-data
```

Fields:

| Field | Type | Description |
| --- | --- | --- |
| `file` | PDF | File to index |
| `session_id` | string | Conversation namespace, defaults to `default` |

Example response:

```json
{
  "status": "indexed",
  "file_name": "curriculum.pdf",
  "session_id": "default",
  "namespace": "default",
  "pages": 4,
  "chunks": 18
}
```

### Ask A PDF Question Directly

```http
POST /rag/ask
Content-Type: application/json
```

```json
{
  "question": "What does the uploaded PDF say about the curriculum?",
  "session_id": "default",
  "k": 5
}
```

Returns Ethan's answer from indexed PDF context only.

## Agent Rules

### Alex

Alex handles course and admission topics. He uses Airtable-backed course tools for official course information.

Best for:

- available courses
- syllabus
- batch schedules
- certifications
- admission guidance
- learning paths

### Simon

Simon handles finance topics and must use official fee lookup data before giving financial details.

Best for:

- all course fees
- one course fee
- duration
- EMI and payment plans
- discounts
- refunds
- callback/contact requests

Simon supports broad questions such as:

```text
What should I know about course fees and payment plans?
Show all course fees.
What are the available prices?
```

For contact requests, Simon collects:

1. Full name
2. Phone number
3. Email address
4. Reason for contact

He submits only after explicit confirmation.

### Ethan

Ethan answers only from uploaded PDF content.

RAG flow:

1. PDF is uploaded with `/rag/upload`.
2. Pages are split into chunks.
3. Chunks are embedded with Gemini embeddings.
4. Vectors are stored in Pinecone.
5. Ethan retrieves relevant chunks.
6. Groq generates the final grounded answer.

If the PDF context does not contain the answer, Ethan should say he does not know.

## Runtime Files

Generated runtime data lives in `backend/tmp/`.

| Path | Purpose |
| --- | --- |
| `backend/tmp/agent.db` | Agno team and agent history |
| `backend/tmp/conversations.db` | Frontend conversation history |
| `backend/tmp/rag_uploads/` | Uploaded PDF files |
| `backend/logs/` | Backend logs |

## Development Commands

Backend syntax check:

```bash
python -m py_compile backend/app/main.py backend/app/services/ai_service.py backend/app/orchestrator.py
```

Frontend lint:

```bash
cd frontend
npm run lint
```

Frontend build:

```bash
cd frontend
npm run build
```

Terminal chat:

```bash
cd backend
python orchestrator.py
```

## Deploy The Backend To Google Cloud

The production VM deployment uses a Redis server installed on the Compute Engine
VM. The backend uses password authentication, bounded connection pooling, and
required-cache readiness checks. Redis port `6379` must remain closed to public
ingress.

Follow the [Compute Engine and Redis runbook](backend/deploy/gcp/README.md) and
use its production [Compose file](backend/deploy/gcp/compose.yaml). Local
development can disable the cache with `REDIS_ENABLED=false`.

## Troubleshooting

### `ModuleNotFoundError: langchain_groq`

Install dependencies in the same Python environment that runs FastAPI:

```bash
cd backend
python -m pip install -r requirements.txt
```

### RAG Upload Fails

Check:

- `PINECONE_API_KEY` is set.
- `index_name` points to an existing Pinecone index.
- `GOOGLE_API_KEY` is set for embeddings.
- The uploaded file is a valid PDF.

### Fee Answers Are Missing

Check:

- `AIRTABLE_TOKEN` is set.
- `AIRTABLE_BASE_ID` is set.
- `AIRTABLE_FEES_TABLE` points to the fee table, or a fallback table name exists.
- Fee rows include recognizable course name and fee fields.

### Gmail Contact Submission Fails

Check:

- `CONTACT_REQUEST_TO_EMAIL` is set.
- `backend/credentials.json` exists.
- `backend/token.json` is valid for Gmail compose/send permissions.

## Security Notes

- Do not commit `.env`, API keys, Gmail tokens, or OAuth credentials.
- Keep production CORS origins explicit.
- Keep Gmail credential files local.
- Avoid exposing tools, databases, prompts, API providers, or backend implementation details in user-facing responses.

## Current Status

The app is ready for local development with:

- backend API on `http://localhost:8000`
- frontend dev server on `http://localhost:5173`
- API docs on `http://localhost:8000/docs`



https://api.thanseef.in/