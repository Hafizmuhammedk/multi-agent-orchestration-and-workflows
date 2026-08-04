# Backend

FastAPI backend for the Mentrex Academy multi-agent assistant.

## Run

```bash
uvicorn main:app --reload --port 8000
```

## Redis cache and memory

Redis is optional. When `REDIS_URL` is configured, the backend uses Redis for:

- context-aware LLM response caching to reduce repeat model calls
- cached conversation reads for faster history loading
- shared backend memory across API workers

Customer requests follow this priority:

```text
Customer query
  -> Redis response cache lookup
<<<<<<< HEAD
  -> cache hit: return immediately without LLM, agent, or database lookup
=======
  -> cache hit: skip LLM, agent, Airtable, and RAG work
  -> persist the cached user/assistant turn in conversation history
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
  -> cache miss: validate/load conversation context
  -> AI agent / LLM processing
  -> tool or database lookup only when needed by the agent
  -> store successful final response in Redis with TTL
  -> return response
```

<<<<<<< HEAD
Cached responses are keyed by the request, model, and a Redis-tracked
conversation context fingerprint. This avoids returning a response from the wrong
chat state while still allowing fast cache hits when the same non-sensitive
request context is seen again. Requests that look customer-specific, such as
account, payment, invoice, status, email, phone, or transaction questions, skip
LLM response caching by default unless the code is changed to explicitly allow
that data.
=======
Cached responses are keyed by session, request, model, conversation context, and
uploaded-document revision. Cache entries therefore cannot cross conversations,
and uploading or replacing a PDF invalidates old Ethan answers. Requests or
responses containing personal-data indicators, email addresses, phone numbers,
student records, account data, or payment data are never response-cached.
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04

The Python client is included in `requirements.txt`:

```bash
pip install -r requirements.txt
```

### Backend `.env`

Add or keep these values in `backend/.env`:

```bash
GROQ_API_KEY="your-groq-api-key"
model="llama-3.3-70b-versatile"

REDIS_URL="redis://localhost:6379/0"
REDIS_NAMESPACE="mentrex"
REDIS_ENABLED=true
LLM_CACHE_ENABLED=true
LLM_CACHE_TTL_SECONDS=3600
CONVERSATION_CACHE_TTL_SECONDS=86400
STREAM_CHUNK_SIZE=32

APP_ENV=development
API_AUTH_TOKEN=
MAX_PDF_UPLOAD_BYTES=10485760
RAG_SCORE_THRESHOLD=0.55
```

The backend automatically identifies the user's need and routes each request to
exactly one specialist before invoking a model: Simon handles financial/contact
requests, Alex handles academy and course guidance, and Ethan handles uploaded
PDF questions. Users do not need to mention an agent by name. Short replies such
as contact details or "yes" remain with the specialist from the previous turn.

Common fee and course-list questions use direct Airtable responses to avoid an
<<<<<<< HEAD
unnecessary model call. Other Alex and Ethan responses stream incrementally so
the first generated text reaches the client without waiting for completion.
Validated Simon responses and Redis cache hits are also emitted as multiple SSE
chunks. Set `STREAM_CHUNK_SIZE` to control completed-response chunk size; it
defaults to `32` characters.
=======
unnecessary model call. Alex responses stream model output incrementally.
Ethan streams longer answers through a safety buffer that blocks unsafe document
content before emission. Simon validates financial answers before sending them
as SSE chunks so unverified values cannot leak. Redis hits use the same SSE format. Set
`STREAM_CHUNK_SIZE` to control completed-response chunk size; it defaults to `32`
characters.
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04

Set `REDIS_ENABLED=false` or leave `REDIS_URL` empty to run with the existing
SQLite-only behavior.

### API authentication

Local development remains backward-compatible when `API_AUTH_TOKEN` is empty.
For deployment, set `APP_ENV=production` and configure a strong
`API_AUTH_TOKEN`. Production startup fails when the token is missing.

Authenticated clients may send either header:

```text
X-API-Key: <API_AUTH_TOKEN>
Authorization: Bearer <API_AUTH_TOKEN>
```

The health endpoint and API documentation remain accessible without the token.
Do not commit the real token or expose it in browser source; a production proxy
or server-side client should attach it.

### PDF RAG safety and lifecycle

- PDFs are size-limited and validated by extension and PDF signature.
- PDF parsing, embeddings, retrieval, and cleanup run outside FastAPI's event loop.
- Retrieval rejects chunks below `RAG_SCORE_THRESHOLD`.
- Ethan blocks code, commands, private records, internal details, and document prompt injection.
- Re-uploading the same filename replaces its vectors instead of duplicating them.
- Deleting a conversation removes Redis state, agent history, local PDFs, and its Pinecone namespace.

### Install Redis on macOS

Using Homebrew:

```bash
brew install redis
```

Start Redis as a background service:

```bash
brew services start redis
```

Or run Redis in the current terminal:

```bash
redis-server
```

Check that Redis is running:

```bash
redis-cli ping
```

Expected output:

```text
PONG
```

Stop the background service:

```bash
brew services stop redis
```

### Install Redis on Windows

Recommended option: run Redis with Docker Desktop:

```powershell
docker run --name mentrex-redis -p 6379:6379 -d redis:7
```

Check that Redis is running:

```powershell
docker exec -it mentrex-redis redis-cli ping
```

Expected output:

```text
PONG
```

Stop Redis:

```powershell
docker stop mentrex-redis
```

Start it again:

```powershell
docker start mentrex-redis
```

Alternative Windows option: use WSL2 Ubuntu:

```bash
sudo apt update
sudo apt install redis-server
sudo service redis-server start
redis-cli ping
```

### Run with Redis

Start Redis first, then run the backend:

```bash
uvicorn main:app --reload --port 8000
```

Health check:

```bash
curl http://localhost:8000/
```

### Test the cache

Use the frontend normally, then inspect Redis keys:

```bash
redis-cli --scan --pattern 'mentrex:*'
```

Expected key examples:

```text
mentrex:conversation_list
mentrex:conversation:<conversation-id>
mentrex:llm_cache:<hash>
```

Watch Redis live while using the frontend:

```bash
redis-cli MONITOR
```

You should see `GET` and `SET` commands when conversations load and responses
are cached. LLM response caching is context-aware, so repeating the same text in
the same chat may not hit the cache after the conversation history changes.

For terminal chat:

```bash
python orchestrator.py
```

## Structure

```text
app/
  agents/      Alex, Simon, and Ethan agent factories
  core/        shared logger, event helpers, and filesystem paths
  prompts/     system prompts for agents and team routing
  rag/         PDF ingest and inference for Ethan
  schemas/     API request/response models
  services/    AI service and conversation store
  tools/       Airtable, course, fee, and Simon guard tools
main.py        FastAPI app implementation
orchestrator.py terminal chat implementation
```

`main.py` and `orchestrator.py` in this folder are compatibility wrappers, so
existing commands keep working while the real code lives under `app/`.
