# Backend

FastAPI backend for the Mentrex Academy multi-agent assistant.

## PostgreSQL persistence

Production uses PostgreSQL for both frontend conversation history and Agno
specialist sessions. Set `DATABASE_URL` to a Supabase or Neon connection string:

```bash
DATABASE_URL="postgresql://user:password@host:5432/database?sslmode=require"
AGNO_DB_SCHEMA="ai"
```

The backend normalizes standard `postgresql://` and `postgres://` URLs to the
psycopg v3 SQLAlchemy driver. `DATABASE_URL` is mandatory when
`APP_ENV=production`. Local development without `DATABASE_URL` retains an
isolated SQLite fallback; ECS production does not.

## Run

```bash
uvicorn main:app --reload --port 8000
```

## Valkey cache and memory

Valkey is optional. When `VALKEY_URL` is configured, the backend uses Valkey for:

- context-aware LLM response caching to reduce repeat model calls
- cached conversation reads for faster history loading
- shared backend memory across API workers

Customer requests follow this priority:

```text
Customer query
  -> Valkey response cache lookup
  -> cache hit: skip LLM, agent, Airtable, and RAG work
  -> persist the cached user/assistant turn in conversation history
  -> cache miss: validate/load conversation context
  -> AI agent / LLM processing
  -> tool or database lookup only when needed by the agent
  -> store successful final response in Valkey with TTL
  -> return response
```

Cached responses are keyed by session, request, model, conversation context, and
uploaded-document revision. Cache entries therefore cannot cross conversations,
and uploading or replacing a PDF invalidates old Ethan answers. Requests or
responses containing personal-data indicators, email addresses, phone numbers,
student records, account data, or payment data are never response-cached.

The Python client is included in `requirements.txt`:

```bash
pip install -r requirements.txt
```

### Backend `.env`

Add or keep these values in `backend/.env`:

```bash
GROQ_API_KEY="your-groq-api-key"
model="llama-3.3-70b-versatile"

VALKEY_URL="valkey://localhost:6379/0"
VALKEY_NAMESPACE="mentrex"
VALKEY_ENABLED=true
VALKEY_CLUSTER_MODE=false
VALKEY_DEFAULT_TTL_SECONDS=3600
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
unnecessary model call. Alex responses stream model output incrementally.
Ethan streams longer answers through a safety buffer that blocks unsafe document
content before emission. Simon validates financial answers before sending them
as SSE chunks so unverified values cannot leak. Valkey hits use the same SSE format. Set
`STREAM_CHUNK_SIZE` to control completed-response chunk size; it defaults to `32`
characters.

Set `VALKEY_ENABLED=false` or leave `VALKEY_URL` empty to run without the
optional response and conversation cache. PostgreSQL remains the durable source
of truth.

### AWS ElastiCache Serverless for Valkey

ElastiCache Serverless requires TLS and a cluster-capable client. Use the cache
endpoint from the AWS console without an `https://` prefix:

```bash
VALKEY_URL="valkeys://<cache-endpoint>:6379"
VALKEY_NAMESPACE="mentrex"
VALKEY_ENABLED=true
VALKEY_CLUSTER_MODE=true
VALKEY_DEFAULT_TTL_SECONDS=3600
```

The backend must run in a VPC with network access to the cache. Allow traffic
from the backend security group to the cache security group on ports `6379` and
`6380`. If the cache has user-group authentication enabled, include the
URL-encoded username and password in `VALKEY_URL`.

The legacy `REDIS_*` settings are accepted temporarily for migration, but new
deployments should use `VALKEY_*`.

### Langfuse observability

Create a project in Langfuse, copy its API keys into `backend/.env`, and restart
the backend:

```bash
LANGFUSE_ENABLED=true
LANGFUSE_PUBLIC_KEY="pk-lf-..."
LANGFUSE_SECRET_KEY="sk-lf-..."
LANGFUSE_BASE_URL="https://cloud.langfuse.com"
LANGFUSE_CAPTURE_CONTENT=false
```

Each `/chat` and `/chat/stream` request creates a `mentrex-chat` agent trace,
grouped by the backend conversation ID. Alex and Simon model calls appear as
nested generation observations. Ethan's LangChain generation is captured when
content capture is enabled.

Content capture is disabled by default: Langfuse receives message and response
lengths, agent identity, model name, session ID, environment, and latency, but
not prompts, model responses, or uploaded PDF context. Set
`LANGFUSE_CAPTURE_CONTENT=true` only when exporting that content is permitted by
your data policy. Leave the keys empty or set `LANGFUSE_ENABLED=false` to disable
tracing. Queued observations are flushed during application shutdown.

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
- Deleting a conversation removes Valkey state, agent history, local PDFs, and its Pinecone namespace.

### Install Valkey on macOS

Using Homebrew:

```bash
brew install valkey
```

Start Valkey as a background service:

```bash
brew services start valkey
```

Or run Valkey in the current terminal:

```bash
valkey-server
```

Check that Valkey is running:

```bash
valkey-cli ping
```

Expected output:

```text
PONG
```

Stop the background service:

```bash
brew services stop valkey
```

### Install Valkey on Windows

Recommended option: run Valkey with Docker Desktop:

```powershell
docker run --name mentrex-valkey -p 6379:6379 -d valkey/valkey:9.0
```

Check that Valkey is running:

```powershell
docker exec -it mentrex-valkey valkey-cli ping
```

Expected output:

```text
PONG
```

Stop Valkey:

```powershell
docker stop mentrex-valkey
```

Start it again:

```powershell
docker start mentrex-valkey
```

### Run with Valkey

Start Valkey first, then run the backend:

```bash
uvicorn main:app --reload --port 8000
```

Health check:

```bash
curl http://localhost:8000/
```

### Test the cache

Use the frontend normally, then inspect Valkey keys:

```bash
valkey-cli --scan --pattern 'mentrex:*'
```

Expected key examples:

```text
mentrex:conversation_list
mentrex:conversation:<conversation-id>
mentrex:llm_cache:<hash>
```

Watch Valkey live while using the frontend:

```bash
valkey-cli MONITOR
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
