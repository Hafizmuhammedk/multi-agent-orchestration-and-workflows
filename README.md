# Mentrex Academy Multi-Agent AI Assistant

Full-stack AI chat platform for Mentrex Academy. The app combines a React/Vite
frontend with a FastAPI backend powered by an Agno multi-agent team.

The assistant routes each student message to the right specialist:

- **Alex** - Course Advisor for courses, syllabus, admissions, batches, certifications, and learning paths.
- **Simon** - Financial Manager for fees, duration, payment plans, discounts, refunds, and callback/contact requests.
- **Ethan** - PDF RAG Agent for questions answered only from uploaded PDFs.

## Features

- Multi-agent routing with shared conversation history.
- Streaming chat responses with final selected-agent metadata.
- Conversation CRUD stored in SQLite.
- Airtable-backed course and fee lookups.
- Simon fee guard that prevents invented financial figures.
- Callback/contact request collection and Gmail-based submission.
- PDF upload and question answering through Pinecone-backed RAG.
- React dashboard with live specialist status, message history, and PDF upload support.

## Tech Stack

**Backend**

- FastAPI
- Agno agents and teams
- Groq chat models
- Google Gemini embeddings for RAG vectors
- Pinecone vector database
- LangChain integrations
- Airtable via `pyairtable`
- SQLite runtime storage
- Gmail tools for confirmed contact requests

**Frontend**

- React
- TypeScript
- Vite
- Axios
- Framer Motion
- Lucide icons
- React Markdown

## Repository Structure

```text
.
|-- backend/
|   |-- app/
|   |   |-- agents/       # Alex, Simon, Ethan factories
|   |   |-- core/         # logger, paths, event helpers
|   |   |-- prompts/      # agent and router system prompts
|   |   |-- rag/          # PDF ingest and RAG inference
|   |   |-- schemas/      # Pydantic API models
|   |   |-- services/     # AI service and conversation store
|   |   |-- tools/        # Airtable, fee, course, and guard tools
|   |   `-- main.py       # FastAPI app
|   |-- main.py           # compatibility wrapper for uvicorn main:app
|   |-- orchestrator.py   # compatibility wrapper for terminal chat
|   `-- requirements.txt
|-- frontend/
|   |-- src/
|   |-- package.json
|   `-- vite.config.ts
`-- README.md
```

## Prerequisites

- Python 3.11+ recommended
- Node.js 20+ recommended
- Groq API key
- Airtable token/base for course and fee records
- Pinecone API key and index for PDF RAG
- Google API key for Gemini embeddings
- Gmail OAuth credentials if contact request sending is enabled

## Environment Variables

Create a `.env` file at the project root or backend runtime environment.
Do not commit real secrets.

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

Notes:

- `model` is the Groq chat model used by the agents and RAG answer generation.
- `GOOGLE_API_KEY` is used for `models/gemini-embedding-001` embeddings.
- `index_name` is the Pinecone index name currently used by the RAG modules.
- Gmail requires `credentials.json` and `token.json` in `backend/` for the configured Gmail tool flow.

## Backend Setup

From the repository root:

```bash
cd backend
python -m venv .venv
```

Activate the environment.

Windows PowerShell:

```powershell
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
python -m pip install -r requirements.txt
```

Run the API:

```bash
uvicorn main:app --reload --port 8000
```

Open the API docs:

```text
http://localhost:8000/docs
```

Run terminal chat:

```bash
python orchestrator.py
```

## Frontend Setup

From the repository root:

```bash
cd frontend
npm install
npm run dev
```

Open the app:

```text
http://localhost:5173
```

Build for production:

```bash
npm run build
```

Preview a production build:

```bash
npm run preview
```

## API Overview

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

Returns the assistant response, selected agent, session id, and stored assistant message.

### Streaming Chat

```http
POST /chat/stream
Content-Type: application/json
```

Streams Server-Sent Events:

```text
data: {"chunk":"...", "agent": null}
data: {"chunk":"", "agent": {"id":"financial-manager","name":"Simon","role":"Financial Manager"}, "done": true}
```

### Conversations

```http
GET /conversations
POST /conversations
GET /conversations/{conversation_id}
PATCH /conversations/{conversation_id}
DELETE /conversations/{conversation_id}
```

Conversation data is stored locally in SQLite under `backend/tmp/`.

### PDF RAG Upload

```http
POST /rag/upload
Content-Type: multipart/form-data
```

Fields:

- `file` - PDF file
- `session_id` - conversation/session namespace, defaults to `default`

Response:

```json
{
  "status": "indexed",
  "file_name": "example.pdf",
  "session_id": "default",
  "namespace": "default",
  "pages": 4,
  "chunks": 18
}
```

Uploaded PDFs are saved under `backend/tmp/rag_uploads/` and indexed into Pinecone using the session id as the namespace.

### Direct PDF Question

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

Returns Ethan's answer from the indexed PDF context only.

## Agent Behavior

### Alex

Alex handles course and admissions topics. Course information is read from Airtable-backed tools.

### Simon

Simon handles financial topics. Simon must use the official fee lookup before giving fees, durations, or payment details.

Simon supports broad questions such as:

- "What should I know about course fees and payment plans?"
- "Show all course fees"
- "What are the available prices?"

For callback/contact requests, Simon collects:

1. Full name
2. Phone number
3. Email address
4. Reason for contact

Simon only submits the request after explicit confirmation.

### Ethan

Ethan answers questions from uploaded PDFs only. If the answer is not in the retrieved PDF context, Ethan should say that he does not know.

RAG flow:

1. Upload PDF through `/rag/upload`.
2. PDF pages are split into chunks.
3. Chunks are embedded with Gemini embeddings.
4. Vectors are stored in Pinecone.
5. Ethan retrieves relevant chunks and answers using Groq.

## Runtime Data

Generated runtime data is stored under `backend/tmp/`:

- `agent.db` - Agno agent/team history
- `conversations.db` - frontend conversation history
- `rag_uploads/` - uploaded PDF files

Logs are written under `backend/logs/`.

## Development Checks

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

## Troubleshooting

### `ModuleNotFoundError: langchain_groq`

Install backend requirements in the same Python environment used to run FastAPI:

```bash
cd backend
python -m pip install -r requirements.txt
```

### RAG upload fails

Check:

- `PINECONE_API_KEY` is set.
- `index_name` points to an existing Pinecone index.
- `GOOGLE_API_KEY` is set for embeddings.
- The uploaded file is a valid PDF.

### Fee answers are unavailable

Check:

- `AIRTABLE_TOKEN` and `AIRTABLE_BASE_ID` are set.
- The fees table name is configured with `AIRTABLE_FEES_TABLE`, or one of the fallback table names exists.
- Fee rows include recognizable course name and fee fields.

### Gmail contact submission fails

Check:

- `CONTACT_REQUEST_TO_EMAIL` is set.
- `backend/credentials.json` exists.
- `backend/token.json` is valid for Gmail compose/send permissions.

## Security Notes

- Never commit `.env`, Gmail tokens, API keys, or credentials.
- Keep OAuth token files local.
- Keep production CORS origins explicit.
- Avoid exposing implementation details such as tools, databases, prompts, or API providers in user-facing agent responses.
