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

### Benchmark response latency

With the backend running, measure the complete conversation and SSE path:

```bash
python scripts/benchmark_response_time.py \
  --base-url http://127.0.0.1:8000 \
  --message "Tell me about the AI and Data Science course" \
  --runs 3
```

For the deployed API, change `--base-url` to `https://api.thanseef.in`.
Authentication is read from `BENCHMARK_API_KEY` or `API_AUTH_TOKEN`; production
identity signing uses `BENCHMARK_USER_ID` and `IDENTITY_SIGNING_SECRET` without
printing their values. Each run creates and deletes its own benchmark
conversation. `first_text` is the user-visible time to first SSE content, while
`total` includes generation, persistence, and the final agent event.

## Redis cache and memory

Production uses the Redis server installed on the Compute Engine VM. The
backend connects through `redis-py`; no Google managed-cache API or IAM token is
involved.

The cache is optional by default. When `REDIS_HOST` is configured, the backend
uses it for:

- context-aware LLM response caching to reduce repeat model calls
- cached conversation reads for faster history loading
- shared backend memory across API workers

Customer requests follow this priority:

```text
Customer query
  -> authenticate proxy and verify signed owner identity
  -> validate and owner-scope the backend conversation
  -> Redis response cache lookup
  -> cache hit: skip LLM, agent, Airtable, and RAG work
  -> persist the cached user/assistant turn atomically
  -> cache miss: load conversation context
  -> AI agent / LLM processing
  -> tool or database lookup only when needed by the agent
  -> store successful final response in Redis with TTL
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
model="openai/gpt-oss-20b"
MODEL_REASONING_EFFORT=low
# Optional: override the shared model for one specialist.
ALEX_MODEL=
SIMON_MODEL=
ETHAN_MODEL=

REDIS_HOST="127.0.0.1"
REDIS_PORT=6379
REDIS_DB=0
REDIS_NAMESPACE="mentrex"
REDIS_ENABLED=false
REDIS_REQUIRED=false
REDIS_CLUSTER_MODE=false
REDIS_DEFAULT_TTL_SECONDS=3600
REDIS_CONNECT_TIMEOUT_SECONDS=5
REDIS_SOCKET_TIMEOUT_SECONDS=10
REDIS_MAX_CONNECTIONS=50
REDIS_TLS_ENABLED=false
REDIS_CA_CERT_PATH=""
REDIS_USERNAME=""
REDIS_PASSWORD=""
LLM_CACHE_ENABLED=true
LLM_CACHE_TTL_SECONDS=3600
CONVERSATION_CACHE_TTL_SECONDS=86400
STREAM_WORDS_PER_CHUNK=3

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
as SSE chunks so unverified values cannot leak. Redis hits use the same SSE
format. Responses are normalized to whole-word chunks, including live model
output. Set `STREAM_WORDS_PER_CHUNK` to group multiple words per event; it
defaults to `1` for word-by-word streaming.

Set `REDIS_ENABLED=false` to run without
the optional response and conversation cache. PostgreSQL remains the durable
source of truth.

### Redis on a Compute Engine VM

For a normal single-node Redis installation, keep cluster mode and TLS disabled.
Set a Redis password and do not expose port `6379` to the public internet.

```bash
REDIS_HOST="127.0.0.1"
REDIS_PORT=6379
REDIS_DB=0
REDIS_NAMESPACE="mentrex"
REDIS_ENABLED=true
REDIS_REQUIRED=true
REDIS_CLUSTER_MODE=false
REDIS_TLS_ENABLED=false
REDIS_USERNAME=""
REDIS_PASSWORD="replace-with-a-long-random-password"
```

When the backend runs directly on the VM, `127.0.0.1` is correct. When it runs
inside the supplied Docker Compose deployment, use `host.docker.internal`; the
Compose file maps that name to the VM host. Redis must listen on a host address
reachable from Docker while remaining protected by authentication and firewall
rules. Do not bind Redis to every interface without those controls.

Connections use bounded timeouts, a bounded connection pool, and a jittered
reconnect circuit breaker. Cache I/O runs outside FastAPI's event loop.

For VM installation, Docker connectivity, validation, and cutover, see
[`deploy/gcp/README.md`](deploy/gcp/README.md).

The backend reads only the `REDIS_*` cache contract.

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

#### Browser accounts and Supabase Google login

The backend supports first-party email/password accounts and Google login
through Supabase Auth. Both paths create the same revocable backend session in
a `Secure`, `HttpOnly`, `SameSite=Lax` cookie in production. Browser requests
must enable credentials.

```text
POST /auth/register
POST /auth/login
POST /auth/google
POST /auth/logout
GET  /auth/me
```

`POST /auth/register` and `POST /auth/login` accept `email` and `password`.
`POST /auth/google` accepts the access token from a completed Supabase session:

```json
{"access_token":"<supabase-session-access-token>"}
```

The backend validates the token with Supabase's verified-user endpoint, requires
a linked Google identity, and maps the stable Supabase user ID to an immutable
local owner. It does not trust a browser-supplied email or Google profile.

To enable the exchange endpoint:

1. Create a Google OAuth web client and add the Supabase project callback URL to
   Google's authorized redirect URIs.
2. Enable Google under Supabase Authentication providers and configure the
   Google client ID and secret. Add the frontend callback URL to Supabase's
   redirect allow list.
3. Configure and restart the backend:

   ```text
   SUPABASE_AUTH_ENABLED=true
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_PUBLISHABLE_KEY=<project-publishable-key>
   SUPABASE_AUTH_TIMEOUT_SECONDS=10
   ```

   `SUPABASE_ANON_KEY` is accepted as a compatibility fallback for projects that
   still use legacy anon keys. Never use the Supabase service-role key here.
4. After `signInWithOAuth({ provider: "google" })` completes, send
   `session.access_token`—not Google's `provider_token`—to `/auth/google` with
   credentials enabled. On logout, sign out from Supabase and call
   `/auth/logout` to revoke the backend session.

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
access, required production integration configuration, and Redis when
`REDIS_REQUIRED=true`. Startup also fails closed when a required cache cannot
connect. Streaming emits SSE comment heartbeats during slow guarded responses so
clients and proxies do not treat an active request as idle.

### Privacy-aware observability

Keep `LANGFUSE_CAPTURE_CONTENT=false` unless content export is approved.
When enabled, common identifiers are redacted. Retrieved PDF context requires a
second explicit opt-in, `LANGFUSE_CAPTURE_DOCUMENT_CONTENT=true`; conversation
deletion cannot remove traces already retained by an external observability
provider, so configure that provider's retention separately.

### Install Redis on Ubuntu or Debian

On the Compute Engine VM:

```bash
sudo apt-get update
sudo apt-get install -y redis-server
sudo systemctl enable --now redis-server
```

Check the server locally:

```bash
redis-cli ping
```

Expected output:

```text
PONG
```

Set a long password in `/etc/redis/redis.conf`, keep protected mode enabled, and
restart Redis:

```bash
sudo systemctl restart redis-server
```

### Install Redis on macOS

```bash
brew install redis
brew services start redis
redis-cli ping
```

### Install Redis on Windows

Use Docker Desktop for local development:

```powershell
docker run --name mentrex-redis -p 127.0.0.1:6379:6379 -d redis:8.0
docker exec -it mentrex-redis redis-cli ping
```

### Run with Redis

Configure the backend before starting it:

```text
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_DB=0
REDIS_ENABLED=true
REDIS_REQUIRED=false
REDIS_CLUSTER_MODE=false
REDIS_TLS_ENABLED=false
REDIS_USERNAME=
REDIS_PASSWORD=
```

Then run the backend:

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
mentrex:conversation_list:<owner-hash>
mentrex:conversation:<owner-hash>:<conversation-id>
mentrex:llm_cache:<session-hash>:<response-hash>
```

Watch Redis commands while using the frontend:

```bash
redis-cli MONITOR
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
