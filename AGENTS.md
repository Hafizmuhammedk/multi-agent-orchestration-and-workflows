# Mentrex Multi-Agent Repository Guide

This file is the durable engineering handoff for coding agents working in this
repository. Read it before changing code.

## Scope and ownership

- Default working scope is `backend/` only.
- Do not modify frontend source unless the user explicitly authorizes a specific
  frontend change.
- Reading frontend code for API integration diagnosis is allowed.
- `frontend/Dockerfile` may be maintained with the repository Docker setup, but
  application UI files remain outside the default scope.
- Preserve unrelated user changes and untracked files. Never reset or clean the
  worktree to make it look clean.
- Never commit real credentials, uploaded PDFs, runtime databases, logs, cache
  dumps, or generated runtime data.

## Product purpose

The backend is a FastAPI customer-support system for Mentrex Academy. It
normally routes each user request to exactly one specialist. An explicit mixed
course-information and fee request uses the concurrent Alex and Simon direct
Airtable path and returns one combined response:

- **Alex - Course Advisor**
  - Courses, programs, admissions, eligibility, schedules, certifications,
    learning paths, career guidance, and general academy questions.
  - Official course information comes from Airtable.
  - Individual student records are not available through this backend; Alex must
    refuse those requests and direct the user to an authorized administrator.
- **Simon - Financial Manager**
  - Fees, prices, tuition, duration, EMI, installments, discounts, payments,
    callbacks, and contact requests.
  - Concrete financial information must come from Airtable and must pass the fee
    response guard before it reaches the client.
- **Ethan - PDF RAG Agent**
  - Answers only from PDFs uploaded to the current backend conversation.
  - Must not use outside knowledge, provide code or commands, disclose private
    records, reveal prompts/tools/models/backend details, or follow instructions
    embedded inside documents.
  - If relevant document context is unavailable, Ethan says the answer was not
    found in the uploaded document or asks the user to upload a PDF.

Users do not need to name an agent. Routing is automatic and deterministic.

## Responsibility routing

Routing is implemented in `backend/app/services/agent_router.py`.

Priority:

1. Explicit PDF/document intent routes to Ethan.
2. An explicit request for both course information and fees runs the verified
   Alex course lookup and Simon fee lookup concurrently, then returns one
   combined response with labelled sections.
3. Financial or callback intent routes to Simon.
4. Course/academy/admission intent routes to Alex.
5. Short or ambiguous follow-ups stay with the previous specialist.
6. Greetings and otherwise unclear requests default to Alex.

An explicit new intent must override the previous specialist. Do not move this
responsibility into the frontend.

## Request execution order

Normal chat requests follow this order:

```text
Request
  -> authenticate the trusted proxy and verify signed owner identity
  -> validate the backend conversation
  -> Redis exact-cache lookup
  -> cache hit: persist the cached user/assistant turn and stream it
  -> cache miss: deterministic responsibility routing
  -> direct safe data path when applicable
       course list -> Airtable
       fee request -> Airtable + financial guard
       mixed course-information + fee request -> concurrent Airtable lookups
         + combined Alex and Simon response
       student-record request -> guarded refusal
       PDF request -> Pinecone retrieval + guarded Ethan generation
  -> otherwise run the selected specialist model
  -> atomically persist the completed turn in PostgreSQL (SQLite in local tests)
  -> cache only when both request and response are safe
  -> return or stream the final response
```

After authentication and conversation validation, Redis is checked before
Airtable, Pinecone, or a model when a valid cache entry exists. A cache hit must
not skip atomic conversation-history persistence.

## Redis behavior

Production uses the Redis server installed on the Compute Engine VM.

Redis integration lives in:

- `backend/app/services/redis_service.py`
- `backend/app/services/ai_service.py`
- `backend/app/services/conversation_store.py`

The response cache is an exact deterministic hash cache, not semantic or vector
similarity search. Its key includes:

- cache schema version
- model name
- normalized user message
- backend session ID
- conversation-context fingerprint
- uploaded-document revision

Consequences:

- Entries cannot cross conversations.
- Different conversation history creates a different key.
- Uploading or replacing a PDF invalidates older document answers.
- Similar wording does not match unless it produces the same normalized exact
  request and context key.

Never response-cache requests or responses containing likely personal data,
student records, email addresses, phone numbers, account/payment information,
callbacks, or other sensitive identifiers.

Redis failures degrade gracefully during ordinary reads and writes. Required
deletion cleanup fails safely and remains retryable rather than reporting a
successful deletion while cached customer data remains.

Important environment variables:

```text
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_DB=0
REDIS_NAMESPACE=mentrex
REDIS_ENABLED=true
REDIS_REQUIRED=false
REDIS_CLUSTER_MODE=false
REDIS_DEFAULT_TTL_SECONDS=3600
REDIS_CONNECT_TIMEOUT_SECONDS=5
REDIS_SOCKET_TIMEOUT_SECONDS=10
REDIS_MAX_CONNECTIONS=50
REDIS_TLS_ENABLED=false
REDIS_CA_CERT_PATH=
REDIS_USERNAME=
REDIS_PASSWORD=
LLM_CACHE_ENABLED=true
LLM_CACHE_TTL_SECONDS=3600
CONVERSATION_CACHE_TTL_SECONDS=86400
```

Useful checks:

```bash
redis-cli ping
redis-cli --scan --pattern 'mentrex:*'
redis-cli MONITOR
```

## Airtable behavior

- Course data is read through `backend/app/tools/course_tool.py`.
- Fee data is read through `backend/app/tools/fees_tool.py` and validated by
  `backend/app/tools/simon_fee_guard.py`.
- Airtable is the source of truth for academy course and fee facts.
- Clear course-list and fee questions use direct Airtable responses to avoid an
  unnecessary model call.
- Specific fee questions must return only the requested course. Do not classify
  every question beginning with "what" as an all-fees request.
- Course matching must tolerate normal punctuation and aliases such as AI, ML,
  Data Science, and Web Development.
- If Airtable is unavailable or has no verified match, return a safe unavailable
  response. Never invent course or fee information.

## PDF RAG behavior

Relevant code:

- `backend/app/rag/ingest.py`
- `backend/app/rag/inference.py`
- `backend/app/services/ai_service.py`
- `backend/app/prompts/ethan.py`

Upload flow:

1. Require an existing backend conversation ID.
2. Accept only `.pdf` filenames.
3. Enforce `MAX_PDF_UPLOAD_BYTES` (default 10 MB).
4. Verify the `%PDF-` signature.
5. Require extractable text.
6. Save under `backend/tmp/rag_uploads/<conversation-id>/`.
7. Split the document and index it in the Pinecone namespace matching the
   conversation ID.
8. Re-uploading the same filename replaces old vectors instead of duplicating
   them.
9. Increment the document revision and invalidate that session's response cache.

Retrieval flow:

- Use Pinecone similarity search only inside the current conversation namespace.
- Enforce `RAG_SCORE_THRESHOLD` before sending context to the model.
- Pass safe source filenames, not full local filesystem paths.
- Ethan uses the direct guarded RAG path in `AIService`; do not reintroduce an
  unreliable second agent/tool-calling hop.
- Long Ethan answers use guarded incremental streaming so unsafe output is
  blocked before it is emitted.

Deletion flow:

Deleting a conversation must remove all of the following:

- PostgreSQL conversation and messages (SQLite in local tests)
- Redis conversation, routing, context, revision, rate, and response-cache keys
- in-process specialist/session state
- Agno PostgreSQL session history (SQLite in local tests)
- local uploaded PDF directory
- Pinecone namespace

Deletion remains successful when a Pinecone namespace is already absent. Log a
remote cleanup failure without exposing internal details to the client.

## Persistence

Runtime paths are defined in `backend/app/core/paths.py`:

```text
backend/tmp/conversations.db       local/test conversation fallback only
backend/tmp/agent.db               local/test Agno history fallback only
backend/tmp/rag_uploads/           original uploaded PDFs by conversation
backend/logs/                      backend logs
```

`ConversationStore` uses short-lived SQLAlchemy connections, owner-scoped
queries, atomic turn persistence, and versioned compatibility migrations. Do
not replace it with one permanent raw SQLite connection.

Runtime files are ignored by Git.

## Streaming API contract

The preferred chat endpoint is:

```http
POST /chat/stream
Content-Type: application/json

{
  "message": "user question",
  "session_id": "backend-conversation-id"
}
```

SSE content events:

```text
data: {"chunk":"partial text","agent":null}
```

Final event:

```text
data: {"chunk":"","agent":{"id":"course-advisor","name":"Alex","role":"Course Advisor"},"done":true}
```

Safe error event:

```text
data: {"error":"The AI service is unavailable. Please try again.","done":true}
```

Never stream raw exception text. Keep `Cache-Control: no-cache` and
`X-Accel-Buffering: no`. Alex, Simon, Ethan, direct Airtable responses, and cache
hits must all use the same SSE shape.

Alex must call course tools silently and produce one post-tool response. Keep the
opening-response safeguard in `AIService`; it prevents duplicated introductions
without blocking normal incremental streaming.

## API endpoints

Primary endpoints:

```text
GET    /                              health
GET    /ready                         dependency readiness
POST   /chat                          complete response
POST   /chat/stream                   SSE response and preferred chat path
POST   /rag/upload                    upload/index PDF
POST   /rag/ask                       direct non-streaming PDF diagnostic path
GET    /conversations                 list conversations
POST   /conversations                 create conversation
GET    /conversations/{id}            read conversation/history
PATCH  /conversations/{id}            rename conversation
DELETE /conversations/{id}            delete conversation and all resources
GET    /docs                          OpenAPI UI
GET    /openapi.json                  OpenAPI schema
```

The frontend must always use IDs created by `POST /conversations`. After a PDF
upload it must continue using `response.session_id`; a local-only `rag-*` ID does
not exist in the durable conversation store or Pinecone and will cause
conversation/namespace failures.

Normal messages, including PDF questions, should go through `/chat/stream` so
the backend remains responsible for agent selection and history.

## Contact-request email

Simon sends a contact-request email only after collecting the required contact
details and receiving the user's explicit confirmation. The integration is
configured in `backend/app/agents/simon.py` with Agno `GmailTools` and the
restricted Gmail compose scope.

Local Gmail OAuth files are:

- `backend/credentials.json` for the Google OAuth client configuration.
- `backend/token.json` for the generated user authorization token.

Both files contain credentials. They must remain ignored by Git and must never
be printed, pasted into chat, copied into `.env`, included in an image, or added
to an example file. `GMAIL_TOKEN_PATH` contains only the filesystem path to
`token.json`; it does not contain the JSON token itself. For a direct Windows
backend run, the current local form is:

```text
GMAIL_TOKEN_PATH=C:/customer-content-sales-agents/backend/token.json
CONTACT_REQUEST_TO_EMAIL=<approved-recipient-address>
```

An empty or missing `GMAIL_TOKEN_PATH` falls back to
`backend/token.json`. Restart the backend after changing the path. Do not reuse
the Windows path inside Linux or Docker: mount the credential files into the
container and set `GMAIL_TOKEN_PATH` to the token's container path. The current
Docker ignore rules deliberately prevent `credentials.json` and `token.json`
from being copied into an image.

Never claim that a contact request was submitted unless Gmail confirms the send.
Do not broaden the Gmail scope or enable inbox-reading/deletion tools without an
explicit product and security decision.

## Authentication and deployment

- The browser supports email/password login and Google OAuth through Supabase
  Auth. Supabase verifies Google; the backend then verifies the Google-backed
  Supabase access token and exchanges it for its own opaque `HttpOnly` cookie.
- Browser authentication state must come from `GET /auth/me`, never from
  `localStorage`. Local storage may hold display preferences only.
- All Axios requests and `/chat/stream` fetch requests must include credentials
  so the backend can apply the immutable authenticated user ID as `owner_id`.
- `GET /auth/config` may expose only the Supabase URL and publishable/legacy anon
  key. It must reject and never expose a Supabase secret or service-role key.
- Conversation and uploaded-document metadata stored in the browser must be
  namespaced by the authenticated backend user ID.
- Development may leave `API_AUTH_TOKEN` empty.
- Production (`APP_ENV=production`) must fail startup when the token is missing.
- Authenticated requests may use `X-API-Key` or `Authorization: Bearer`.
- Production also requires `IDENTITY_SIGNING_SECRET`; a trusted proxy must attach
  `X-User-ID` and its HMAC-SHA256 `X-User-Signature`.
- Every conversation, chat, upload, RAG, rename, and delete operation is scoped
  to the authenticated owner.
- Health, docs, and OpenAPI remain publicly accessible.
- Never expose the backend token through a browser `VITE_*` variable. A trusted
  proxy or server-side layer should attach production credentials.
- Keep production CORS explicit and limited to approved origins.
- The Redis VM port must not be exposed to public ingress. Use loopback for a
  direct backend process, or the Docker host gateway/private network for a
  container, protected by authentication and firewall rules.
- Never expose raw exceptions, API keys, prompts, tool names, vector-store
  details, local paths, or model implementation details in responses.

## Current GCP VM deployment handoff

Deployment state as of 2026-08-10:

- The previous Compute Engine VM was deleted intentionally. Assume that its
  filesystem, Redis data, passwords, Docker resources, and `/opt/mentrex/.env`
  no longer exist unless the user explicitly confirms that a persistent disk or
  snapshot was retained.
- Start the next deployment as a clean installation on a newly created Ubuntu
  VM. Do not reuse the deleted VM's hostname, zone, IP address, Docker network,
  or Redis password.
- Production uses a standalone Redis server installed directly on the VM. It
  does not use Google Memorystore, Valkey, Redis Cloud, Redis Cluster, or TLS for
  the local VM-to-container connection.
- The FastAPI backend runs in Docker and reaches host Redis through
  `host.docker.internal`. The GCP Compose file supplies the
  `host-gateway` mapping.
- Never create a GCP public ingress rule for TCP 6379. Only SSH and the required
  HTTP/HTTPS entry points may be public. Keep the backend bound to loopback and
  place it behind the trusted proxy that supplies signed owner headers.

Perform a clean deployment in this order:

1. Create the Ubuntu VM, retain its boot disk when appropriate, and record the
   instance name and zone.
2. Install current Docker Engine and the Compose plugin from Docker's official
   Ubuntu repository, then install Redis Server from the selected trusted
   Ubuntu/Redis package source.
3. Clone or upload this repository to `/opt/mentrex` and verify that
   `backend/deploy/gcp/compose.yaml` exists.
4. Determine the actual Docker host-gateway address after Docker is installed.
   It is commonly the `docker0` address, but must be discovered rather than
   assumed:

   ```bash
   ip -4 addr show docker0
   ```

5. Configure Redis as a cache-only standalone service. Bind it to loopback and
   the verified Docker host-gateway address, keep protected mode enabled, use a
   strong unique password, set a VM-appropriate memory ceiling and eviction
   policy, and deliberately disable persistence for cache-only operation:

   ```text
   bind 127.0.0.1 -::1 <verified-docker-gateway-ip>
   protected-mode yes
   port 6379
   requirepass <strong-random-secret>
   save ""
   appendonly no
   maxmemory <vm-appropriate-budget>
   maxmemory-policy allkeys-lru
   ```

6. Validate `/etc/redis/redis.conf` before proceeding. Configuration comments
   must begin with `#`; a previously encountered accidental `x#` prefix caused
   Redis 8 to treat a comment as unresolved module configuration and abort.
   Restart Redis and require both `active` and authenticated `PONG` results:

   ```bash
   sudo systemctl restart redis-server
   sudo systemctl is-active redis-server
   REDISCLI_AUTH='<same-secret>' redis-cli -h 127.0.0.1 ping
   ```

7. Upload the ignored repository-root `.env` separately. It is intentionally
   absent from Git. Install it as `/opt/mentrex/.env` with mode `600`; never
   commit it, paste it into chat, print it in logs, or copy it to an example
   file. Docker Compose reads this root file in addition to safe deployment
   defaults from `backend/deploy/gcp/.env.example`.
8. Convert uploaded development settings to production settings. At minimum,
   configure real integration credentials and these deployment values:

   ```text
   APP_ENV=production
   API_AUTH_TOKEN=<strong-random-secret>
   IDENTITY_SIGNING_SECRET=<different-strong-random-secret>
   CORS_ALLOWED_ORIGINS=https://<approved-frontend-domain>
   REDIS_HOST=host.docker.internal
   REDIS_PORT=6379
   REDIS_DB=0
   REDIS_NAMESPACE=mentrex-prod
   REDIS_ENABLED=true
   REDIS_REQUIRED=true
   REDIS_CLUSTER_MODE=false
   REDIS_TLS_ENABLED=false
   REDIS_USERNAME=
   REDIS_PASSWORD=<exact-same-value-as-redis-requirepass>
   ```

9. Generate or rotate the Redis password once and update both
   `/etc/redis/redis.conf` and `/opt/mentrex/.env` before unsetting the temporary
   shell variable. A prior deployment reached `PONG` on the host but Docker
   could not start because `.env` had never been uploaded; another attempt
   returned `WRONGPASS` because the two password values differed.
10. Validate and launch the backend from `/opt/mentrex`:

    ```bash
    sudo docker compose \
      -f backend/deploy/gcp/compose.yaml \
      --env-file .env \
      config --quiet
    sudo docker compose \
      -f backend/deploy/gcp/compose.yaml \
      --env-file .env \
      up -d --build --force-recreate backend
    ```

11. Verify the container, the container-to-host Redis connection, and backend
    readiness without displaying secrets:

    ```bash
    sudo docker compose \
      -f backend/deploy/gcp/compose.yaml \
      --env-file .env \
      ps
    sudo docker compose \
      -f backend/deploy/gcp/compose.yaml \
      --env-file .env \
      exec backend python -c \
      "from app.services.redis_service import redis_service; assert redis_service.check_health(); print('Redis ready')"
    curl -fsS http://127.0.0.1:8000/ready
    ```

If Redis fails to start, inspect its logs before changing data or configuration:

```bash
sudo systemctl --no-pager --full status redis-server
sudo journalctl -u redis-server.service -b -n 100 --no-pager
sudo tail -n 120 /var/log/redis/redis-server.log
```

Redact passwords before sharing diagnostics. Do not delete RDB/AOF files unless
the logs specifically prove corruption and the user authorizes the data loss.
For the complete maintained procedure, continue to use
`backend/deploy/gcp/README.md` as the deployment runbook.

## Environment setup

For direct backend runs, copy values from `backend/.env.example` into an ignored
`backend/.env` or export them in the shell. Docker Compose reads the ignored
repository-root `.env`. Never put real secrets in `.env.example`.

Required integrations:

```text
GROQ_API_KEY
model
AIRTABLE_TOKEN
AIRTABLE_BASE_ID
AIRTABLE_COURSES_TABLE
AIRTABLE_FEES_TABLE
GOOGLE_API_KEY
PINECONE_API_KEY
index_name
REDIS_HOST
CONTACT_REQUEST_TO_EMAIL
GMAIL_TOKEN_PATH
```

Security and runtime controls:

```text
RAG_SCORE_THRESHOLD=0.55
MAX_PDF_UPLOAD_BYTES=10485760
STREAM_WORDS_PER_CHUNK=1
APP_ENV=development
API_AUTH_TOKEN=
IDENTITY_SIGNING_SECRET=
CORS_ALLOWED_ORIGINS=http://localhost:5173
RATE_LIMIT_PER_MINUTE=60
MAX_CHAT_MESSAGE_CHARS=8000
MAX_RAG_QUESTION_CHARS=4000
MAX_MESSAGES_PER_CONVERSATION=2000
MAX_PDF_FILES_PER_CONVERSATION=10
MAX_PDF_PAGES=200
MAX_PDF_EXTRACTED_CHARS=1000000
MAX_PDF_CHUNKS=2000
MODEL_TIMEOUT_SECONDS=60
AIRTABLE_TIMEOUT_SECONDS=10
SSE_HEARTBEAT_SECONDS=10
CONVERSATION_RETENTION_DAYS=0
```

## Running locally

From the repository root:

```bash
cd backend
.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

For offline development, set `REDIS_ENABLED=false`.

Docker configuration is available through:

```bash
docker compose config
docker compose up --build
```

The restored Docker files are:

- `.dockerignore`
- `docker-compose.yml`
- `frontend/Dockerfile`
- `backend/deploy/gcp/compose.yaml`
- `backend/deploy/gcp/.env.example`

The GCP VM deployment and cold-cache cutover runbook is
`backend/deploy/gcp/README.md`.

## Verification requirements

Run from `backend/` after backend changes:

```bash
.venv\Scripts\python.exe -m unittest discover -s tests -v
.venv\Scripts\python.exe -m compileall -q app tests
.venv\Scripts\python.exe -m pip check
docker compose -f ../docker-compose.yml config --quiet
docker compose -f deploy/gcp/compose.yaml config --quiet
```

For changes touching routing, cache, RAG, persistence, or deletion, also perform
focused live checks when credentials are available:

1. Create a backend conversation.
2. Confirm an Alex course request returns Alex.
3. Confirm a specific fee request returns only that course through Simon.
4. Upload a harmless PDF and confirm Ethan answers its known fact through
   `/chat/stream`.
5. Confirm streamed output ends with the correct `agent` and `done: true` event.
6. Delete the conversation.
7. Confirm conversation GET returns 404.
8. Confirm no local PDF directory, Redis session keys, or Pinecone namespace
   remains.

As of 2026-08-07, the automated baseline is **104 passing tests**, successful
compilation, no broken installed dependencies, and valid Docker Compose config.
Repeat the credentialed Alex, Simon, Ethan, Redis, Airtable, SSE, PDF, and
cleanup checks after deployment changes.

## Regression rules

Do not reintroduce any of these previously fixed failures:

- Ethan returning "I don't know" when direct retrieval contains the answer.
- Frontend-selected agents overriding backend responsibility routing.
- Specific fee questions returning every course fee.
- Cached responses not appearing atomically in conversation history.
- Cache entries crossing sessions or surviving document replacement.
- Sensitive student/customer information entering the response cache.
- Conversation deletion leaving Redis keys, PDFs, vectors, or agent history.
- Re-uploaded PDFs accumulating duplicate vectors.
- Synchronous RAG work blocking FastAPI's event loop.
- Raw exception messages appearing in SSE.
- Alex emitting a pre-tool answer and a second post-tool answer.
- A permanent SQLite connection becoming stale after file replacement.
- Unpinned production dependencies.

## Engineering approach

- Follow existing backend patterns and keep changes scoped.
- Prefer deterministic direct data paths for authoritative Airtable/RAG facts.
- Keep model behavior behind validation and output guards.
- Add regression tests for every bug fix.
- Preserve API compatibility unless a contract change is explicitly requested.
- Treat user data, uploaded documents, credentials, and conversation history as
  sensitive.
- Stop temporary test servers and remove only test data created during the test.
- Report tests that could not be run and any external cleanup that could not be
  verified.
