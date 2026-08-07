# Backend

FastAPI backend for the Mentrex Academy multi-agent assistant.

## PostgreSQL persistence

Production uses PostgreSQL for both frontend conversation history and Agno
specialist sessions. Configure either the split `DB_*` settings in
`.env.example` or a Supabase/Neon `DATABASE_URL`:

```bash
DATABASE_URL="postgresql://user:password@host:5432/database?sslmode=require"
AGNO_DB_SCHEMA="ai"
```

The backend normalizes standard `postgresql://` and `postgres://` URLs to the
psycopg v3 SQLAlchemy driver. PostgreSQL configuration is mandatory when
`APP_ENV=production`. Local development without PostgreSQL retains an isolated
SQLite fallback. Existing databases receive a startup compatibility migration;
the deployment migration is also recorded in
`migrations/20260806_owner_scope_and_workflows.sql`.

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
  -> authenticate proxy and verify signed owner identity
  -> validate and owner-scope the backend conversation
  -> Valkey response cache lookup
  -> cache hit: skip LLM, agent, Airtable, and RAG work
  -> persist the cached user/assistant turn atomically
  -> cache miss: load conversation context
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

### Environment file

For direct local runs, place values in `backend/.env` or export them in the
shell. Docker Compose reads the repository-root `.env`.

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
STREAM_WORDS_PER_CHUNK=1

APP_ENV=development
API_AUTH_TOKEN=
IDENTITY_SIGNING_SECRET=
CORS_ALLOWED_ORIGINS="http://localhost:5173"
MAX_PDF_UPLOAD_BYTES=10485760
MAX_PDF_FILES_PER_CONVERSATION=10
MAX_PDF_PAGES=200
MAX_PDF_EXTRACTED_CHARS=1000000
MAX_PDF_CHUNKS=2000
MAX_CHAT_MESSAGE_CHARS=8000
MAX_RAG_QUESTION_CHARS=4000
MAX_MESSAGES_PER_CONVERSATION=2000
RAG_SCORE_THRESHOLD=0.55
RATE_LIMIT_PER_MINUTE=60
MODEL_TIMEOUT_SECONDS=60
AIRTABLE_TIMEOUT_SECONDS=10
SSE_HEARTBEAT_SECONDS=10
CONVERSATION_RETENTION_DAYS=0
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
as SSE chunks so unverified values cannot leak. Valkey hits use the same SSE
format. Responses are normalized to whole-word chunks, including live model
output. Set `STREAM_WORDS_PER_CHUNK` to group multiple words per event; it
defaults to `1` for word-by-word streaming.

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
nested generation observations. Ethan's LangChain prompt and retrieved context
are captured only when both content-capture flags are explicitly enabled.

Content capture is disabled by default: Langfuse receives message and response
lengths, agent identity, model name, session ID, environment, and latency, but
not prompts, model responses, or uploaded PDF context. Set
`LANGFUSE_CAPTURE_CONTENT=true` only when exporting redacted content is permitted
by your data policy. PDF context additionally requires
`LANGFUSE_CAPTURE_DOCUMENT_CONTENT=true`. Leave the keys empty or set
`LANGFUSE_ENABLED=false` to disable tracing. Queued observations are flushed
during application shutdown.

### API authentication

Local development remains backward-compatible when `API_AUTH_TOKEN` is empty;
all local data belongs to the `local` owner unless `X-User-ID` is supplied.
For deployment, set `APP_ENV=production`, configure a strong `API_AUTH_TOKEN`
and `IDENTITY_SIGNING_SECRET`, and keep the backend reachable only from a
trusted proxy. Production startup fails when either secret is missing.

Authenticated clients may send either header:

```text
X-API-Key: <API_AUTH_TOKEN>
Authorization: Bearer <API_AUTH_TOKEN>
```

The trusted proxy must authenticate the end user and attach:

```text
X-User-ID: <stable-user-or-tenant-id>
X-User-Signature: <hex HMAC-SHA256 of X-User-ID using IDENTITY_SIGNING_SECRET>
```

The browser must never receive either backend secret. Conversation list, read,
rename, delete, chat, and PDF operations are scoped to the signed owner.
Configure cross-origin deployments with the comma-separated
`CORS_ALLOWED_ORIGINS`; same-origin proxy deployments may leave it empty.

Clients may include a stable `request_id` in `/chat` and `/chat/stream` bodies.
Completed retries with the same conversation and request ID return the existing
turn instead of generating or persisting it twice.

The health endpoint and API documentation remain accessible without the token.
Do not commit the real token or expose it in browser source; a production proxy
or server-side client should attach it.

### PDF RAG safety and lifecycle

- PDFs are size-limited and validated by extension and PDF signature.
- Page, extracted-character, chunk, file-count, and per-file byte limits are enforced.
- PDF parsing, embeddings, retrieval, and cleanup run outside FastAPI's event loop.
- Retrieval rejects chunks below `RAG_SCORE_THRESHOLD`.
- Ethan blocks standalone contact identifiers, private records, code, commands,
  internal details, and document prompt injection.
- Re-uploading stages and indexes a new version before atomically activating the local file.
- Deletion is owner-scoped and remains retryable when any required cleanup fails.
- `CONVERSATION_RETENTION_DAYS` enables periodic full-resource cleanup; `0` disables it.

### Readiness and streaming

`GET /` is a lightweight liveness endpoint. `GET /ready` verifies database
access and, in production, required integration configuration. Streaming emits
SSE comment heartbeats during slow guarded responses so clients and proxies do
not treat an active request as idle.

### Privacy-aware observability

Keep `LANGFUSE_CAPTURE_CONTENT=false` unless content export is approved.
When enabled, common identifiers are redacted. Retrieved PDF context requires a
second explicit opt-in, `LANGFUSE_CAPTURE_DOCUMENT_CONTENT=true`; conversation
deletion cannot remove traces already retained by an external observability
provider, so configure that provider's retention separately.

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
mentrex:conversation_list:<owner-hash>
mentrex:conversation:<owner-hash>:<conversation-id>
mentrex:llm_cache:<session-hash>:<response-hash>
```

Watch Valkey live while using the frontend:

```bash
valkey-cli MONITOR
```

You should see `GET` and `SET` commands when conversations load and responses
are cached. LLM response caching is context-aware, so repeating the same text in
the same chat may not hit the cache after the conversation history changes.

For terminal chat, the CLI now uses the same deterministic `AIService` routing,
guards, persistence, and safe errors as FastAPI:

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
