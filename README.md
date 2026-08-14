<div align="center">

![Mentrex Academy multi-agent request flow](docs/assets/mentrex-flow.svg)

# Mentrex Academy Multi-Agent AI Assistant

**One student-facing chat. Three tightly scoped specialists. Deterministic routing, grounded answers, and production-safe persistence.**

[![Backend CI](https://github.com/Hafizmuhammedk/multi-agent-orchestration-and-workflows/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hafizmuhammedk/multi-agent-orchestration-and-workflows/actions/workflows/ci.yml)
[![Production deployment](https://github.com/Hafizmuhammedk/multi-agent-orchestration-and-workflows/actions/workflows/deploy-production.yml/badge.svg?branch=main)](https://github.com/Hafizmuhammedk/multi-agent-orchestration-and-workflows/actions/workflows/deploy-production.yml)
![Python 3.11](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.141-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111827)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)

[Open the live app](https://multi-agent-orchestration-and-workf.vercel.app) · [Explore the architecture](#system-architecture) · [Run locally](#quick-start) · [Use the API](#api-contract) · [Deploy](#production-delivery) · [Read the runbooks](#documentation-map)

</div>

---

## Why this project exists

Mentrex is a full-stack student-support platform for Mentrex Academy. A user asks a question naturally; the backend authenticates the request, restores the correct conversation, checks the exact response cache, and assigns the appropriate specialist path. Explicit mixed course-and-fee questions receive one combined Alex and Simon response.

| Specialist | Responsibility | Authoritative source |
| --- | --- | --- |
| **Alex — Course Advisor** | Courses, programs, admissions, eligibility, schedules, certifications, learning paths, and career guidance | Airtable course records |
| **Simon — Financial Manager** | Fees, duration, EMI, installments, discounts, payments, refunds, callbacks, and confirmed contact requests | Airtable fee records and restricted Gmail compose access |
| **Ethan — PDF RAG Agent** | Answers grounded only in PDFs uploaded to the current conversation | Conversation-scoped Pinecone vectors and the uploaded PDF |

The frontend never chooses the agent. Routing and safety decisions remain backend responsibilities.

## Product highlights

- Deterministic, priority-ordered specialist routing.
- Live Server-Sent Event responses through `POST /chat/stream`.
- First-party email/password authentication and optional Supabase Google login.
- Revocable, opaque, `HttpOnly` browser sessions—no authentication state in `localStorage`.
- Owner-scoped conversations, messages, uploads, vectors, caches, and agent history.
- Direct Airtable paths for clear course-list and fee questions.
- Guarded financial responses that cannot invent prices or payment information.
- Conversation-scoped PDF upload, replacement, retrieval, and full-resource deletion.
- Exact Redis response caching with sensitive-data exclusions.
- PostgreSQL persistence in production and self-contained SQLite fallbacks locally.
- Confirm-before-send contact requests with restricted Gmail compose scope.
- Privacy-aware Langfuse observability with content capture disabled by default.
- CI-gated, exact-commit VM deployment with readiness verification and rollback.
- A reusable latency benchmark that measures time to first text and total completion.

## System architecture

Follow the animated request arrows from authentication to the answer displayed
in the browser. Secondary paths show the SQL, PDF, and cache boundaries.

<p align="center">
  <img src="docs/assets/system-architecture-animated.svg" alt="Animated end-to-end Mentrex system architecture" width="100%">
</p>

<details>
<summary>View the editable Mermaid source</summary>

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"transparent","fontFamily":"ui-sans-serif, system-ui, sans-serif","fontSize":"14px","lineColor":"#64748b"},"flowchart":{"curve":"basis","nodeSpacing":28,"rankSpacing":38,"padding":12}}}%%
flowchart LR
    Student(["Student"]) --> Browser["Mentrex web app<br>React + Vite"]
    Browser -->|Email/password<br>/auth/register or /auth/login| AuthAPI["Nginx → FastAPI authentication<br>user + revocable backend session"]
    Browser -->|Google OAuth · PKCE| Supabase["Supabase Auth<br>verifies Google identity"]
    Supabase -->|Access token · /auth/google| AuthAPI
    AuthAPI -.->|Users + sessions| AppDB[("Configured SQL database<br>users · sessions · conversations<br>messages · Agno history<br><br>PostgreSQL — production<br>SQLite — development/tests")]
    AuthAPI -->|Auth user + opaque HttpOnly cookie<br>GET /auth/me restores login| Workspace["Authenticated chat workspace<br>load or create owner-scoped conversation"]

    Workspace -.->|GET / POST /conversations| AppDB
    Workspace -.->|Optional PDF| UploadPipeline["POST /rag/upload<br>validate · stage · extract · chunk<br>atomically activate local PDF"]
    UploadPipeline --> Embeddings["Gemini Embeddings<br>embedding-001<br>document chunk vectors"]
    Embeddings --> VectorDB[("Pinecone Vector DB<br>versioned chunk vectors<br>namespace = conversation ID")]
    Workspace -->|Student sends message<br>POST /chat/stream + cookie + conversation ID| ChatAPI["Nginx → FastAPI SSE endpoint<br>authenticate · rate limit<br>validate owner + conversation"]
    ChatAPI --> Cache{"Redis exact-cache<br>lookup"}
    Cache <-->|Conversation-safe key| Redis[("Redis<br>cache + shared state")]
    Cache -->|Cache hit| Response["Safe response stream"]
    Cache -->|Cache miss| Router{"Deterministic<br>responsibility router"}

    Router -->|Course| Alex["Alex · Course Advisor<br>Airtable courses<br>guarded Groq when needed"]
    Router -->|Financial| Simon["Simon · Financial Manager<br>Airtable fees + fee guard<br>Groq · Gmail after confirmation"]
    Router -->|Document| Ethan["Ethan · PDF RAG Agent<br>Gemini query embedding<br>Pinecone top-k + threshold<br>guarded Groq generation"]
    Embeddings -.->|Query embedding| Ethan
    VectorDB -.->|Top-k current namespace| Ethan
    Router -->|Course + fee| Mixed["Alex + Simon · concurrent path<br>parallel Airtable lookups<br>combined answer · no model hop"]

    Alex --> Response
    Simon --> Response
    Ethan --> Response
    Mixed --> Response
    Response -.->|Cache only safe answers| Redis

    Response -->|SSE text chunks| LiveAnswer["Web app appends and displays<br>each response chunk live"]
    Response --> Persist["After streaming: persist complete turn<br>then send final specialist + done event"]
    Persist -.->|Messages + agent history| AppDB
    Persist -->|Final SSE event| LiveAnswer
    LiveAnswer --> Received(["Student receives<br>the complete answer"])

    classDef actor fill:#082f49,stroke:#38bdf8,color:#f0f9ff,stroke-width:2px;
    classDef client fill:#172554,stroke:#60a5fa,color:#eff6ff,stroke-width:1.5px;
    classDef edge fill:#111827,stroke:#94a3b8,color:#f8fafc,stroke-width:1.5px;
    classDef endpoint fill:#1e3a5f,stroke:#38bdf8,color:#f0f9ff,stroke-width:1.5px;
    classDef primary fill:#4c1d95,stroke:#c084fc,color:#faf5ff,stroke-width:2px;
    classDef decision fill:#312e81,stroke:#818cf8,color:#eef2ff,stroke-width:2px;
    classDef agent fill:#172554,stroke:#60a5fa,color:#eff6ff,stroke-width:2px;
    classDef mixed fill:#581c87,stroke:#e879f9,color:#fdf4ff,stroke-width:2.5px;
    classDef data fill:#022c22,stroke:#34d399,color:#ecfdf5,stroke-width:1.5px;
    class Student,Received actor;
    class Browser,Workspace,LiveAnswer client;
    class Supabase,Embeddings edge;
    class AuthAPI,ChatAPI,UploadPipeline endpoint;
    class Response,Persist primary;
    class Cache,Router decision;
    class Alex,Simon,Ethan agent;
    class Mixed mixed;
    class AppDB,Redis,VectorDB data;
    linkStyle default stroke:#64748b,stroke-width:1.6px;
```

</details>

SQLite is not a local server. When neither `DATABASE_URL` nor the split
PostgreSQL settings are configured in development, the backend falls back to
the file-backed databases `backend/tmp/conversations.db` and
`backend/tmp/agent.db`. Production requires PostgreSQL and cannot use this
fallback.

### Request lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant UI as React UI
    participant API as FastAPI
    participant Auth as Auth + owner scope
    participant Redis
    participant Router
    participant Specialist as Alex / Simon / Ethan
    participant Source as Airtable / Pinecone / Groq
    participant DB as PostgreSQL

    Student->>UI: Send a message
    UI->>API: POST /chat/stream
    API->>Auth: Authenticate and resolve immutable owner
    Auth-->>API: Owner-scoped conversation
    API->>Redis: Exact cache lookup
    alt Safe cache hit
        Redis-->>API: Cached response + agent
        API->>DB: Atomically persist cached turn
    else Cache miss
        API->>Router: Route by explicit intent + prior specialist
        Router-->>API: One specialist or mixed Alex + Simon direct path
        API->>Specialist: Execute guarded path
        Specialist->>Source: Retrieve authoritative context when required
        Source-->>Specialist: Verified data
        Specialist-->>API: Guarded response
        API->>DB: Atomically persist completed turn
        API->>Redis: Cache only when request and response are safe
    end
    API-->>UI: SSE chunks
    API-->>UI: Final agent + done event
```

### Deterministic routing

Routing lives in [`backend/app/services/agent_router.py`](backend/app/services/agent_router.py). Explicit new intent always wins over conversation history.

When one message explicitly requests both course information and fees, the
backend fetches the Alex and Simon Airtable sections concurrently and returns
them as one atomic response. A plain fee lookup such as “What is the AI course
fee?” remains Simon-only.

Mixed intent is wording-independent for common forms such as “course and fee,”
“fee plus course details,” “syllabus with pricing,” and “what will I learn and
how much?” Common `course` misspellings are also recognized.

```mermaid
flowchart TD
    Message(["New message"]) --> PDF{"Explicit PDF or<br>document intent?"}
    PDF -- Yes --> Ethan[Ethan]
    PDF -- No --> Mixed{"Course information<br>and fee intent?"}
    Mixed -- Yes --> Both["Concurrent Alex + Simon<br>Airtable response"]
    Mixed -- No --> Finance{"Fee, duration, payment,<br>refund, or callback intent?"}
    Finance -- Yes --> Simon[Simon]
    Finance -- No --> Course{"Course, academy,<br>admission, or career intent?"}
    Course -- Yes --> Alex[Alex]
    Course -- No --> Followup{"Short or ambiguous<br>follow-up?"}
    Followup -- Yes --> Previous[Keep previous specialist]
    Followup -- No --> Default[Default to Alex]

    style Ethan fill:#78350f,stroke:#f59e0b,color:#fff
    style Simon fill:#064e3b,stroke:#34d399,color:#fff
    style Alex fill:#1e3a8a,stroke:#60a5fa,color:#fff
```

## Specialist guarantees

### Alex — verified academy guidance

- Retrieves official course information from Airtable.
- Uses a direct Airtable response for clear course-list requests.
- Refuses individual student-record requests and directs users to an authorized administrator.
- Does not provide financial information; explicit finance intent routes to Simon.

### Simon — guarded financial support

- Uses Airtable as the only source of fee, duration, installment, discount, and refund facts.
- Clear fee questions take the direct Airtable path when possible.
- Every generated financial answer passes a deterministic response guard.
- A contact request requires full name, phone, email, reason, and explicit confirmation.
- A request is reported as submitted only after Gmail confirms delivery.

### Ethan — conversation-scoped PDF answers

- Accepts only validated PDFs with extractable text and configured size/page limits.
- Uses Gemini `embedding-001` for document-chunk and question embeddings.
- Stores versioned chunk vectors in Pinecone, isolated by conversation ID namespace.
- Retrieves only from the current conversation's Pinecone namespace.
- Rejects low-relevance context before generation.
- Blocks document prompt injection, code/command requests, private records, and internal details.
- Uses a guarded streaming buffer so unsafe output is stopped before reaching the browser.

#### Upload and index

```mermaid
flowchart LR
    Upload["UI creates conversation<br>POST /rag/upload + PDF"] --> Gate{"Authenticate owner conversation<br>.pdf · file count · byte limit<br>%PDF- signature"}
    Gate -- Invalid --> Reject["Safe 4xx rejection"]
    Gate -- Valid --> Ingest["Unique staging file + pypdf<br>page and text limits<br>split 1000 / overlap 200"]
    Ingest --> Vectorize["Gemini Embeddings<br>model: embedding-001<br>document chunk vectors"]
    Vectorize --> Namespace[("Pinecone Vector DB<br>versioned deterministic IDs<br>source name + page metadata<br>namespace = conversation ID")]
    Namespace --> Activate{"Atomic local PDF<br>replacement succeeds?"}
    Activate -- Failure --> Rollback["Delete staged vector version<br>keep previous PDF"]
    Activate -- Success --> Publish["Retire older same-name vectors<br>bump document revision<br>remember Ethan"]

    classDef endpoint fill:#1e3a5f,stroke:#38bdf8,color:#f0f9ff;
    classDef process fill:#172554,stroke:#60a5fa,color:#eff6ff;
    classDef decision fill:#4c1d95,stroke:#c084fc,color:#faf5ff;
    classDef data fill:#022c22,stroke:#34d399,color:#ecfdf5;
    classDef safe fill:#3f1d2e,stroke:#fb7185,color:#fff1f2;
    class Upload endpoint;
    class Ingest,Vectorize,Publish process;
    class Gate,Activate decision;
    class Namespace data;
    class Reject,Rollback safe;
```

#### Ask and stream

```mermaid
flowchart LR
    Question["Document question<br>POST /chat/stream"] --> Cache{"Exact cache hit?<br>includes document revision"}
    Cache -- Yes --> Cached["Stream cached answer<br>with saved Ethan identity"]
    Cache -- No --> EthanGate{"Router selects Ethan<br>local PDF exists?<br>input guard passes?"}
    EthanGate -- No PDF --> UploadFirst["Ask user to upload a PDF"]
    EthanGate -- Blocked --> Refusal["Safe refusal"]
    EthanGate -- Allowed --> QueryEmbedding["Gemini Embeddings<br>create question vector"]
    QueryEmbedding --> Retrieve["Pinecone Vector DB<br>top-k similarity search<br>current namespace only"]
    Retrieve --> Threshold{"Relevance ≥ configured<br>score threshold?"}
    Threshold -- No --> NotFound["I don't know from the<br>uploaded document"]
    Threshold -- Yes --> Generate["Escape source, page, and text<br>treat PDF as untrusted context<br>grounded Groq · temperature 0"]
    Generate --> Stream["512-character guarded buffer<br>incremental SSE text chunks"]
    Stream --> Finish["Cache only if safe<br>persist complete turn<br>final Ethan + done event"]

    classDef endpoint fill:#1e3a5f,stroke:#38bdf8,color:#f0f9ff;
    classDef process fill:#172554,stroke:#60a5fa,color:#eff6ff;
    classDef decision fill:#4c1d95,stroke:#c084fc,color:#faf5ff;
    classDef safe fill:#3f1d2e,stroke:#fb7185,color:#fff1f2;
    class Question endpoint;
    class Cached,QueryEmbedding,Retrieve,Generate,Stream,Finish process;
    class Cache,EthanGate,Threshold decision;
    class UploadFirst,Refusal,NotFound safe;
```

#### Conversation deletion

```mermaid
flowchart LR
    Delete["DELETE /conversations/:conversation_id"] --> Mark["Mark owner-scoped<br>conversation deleting"]
    Mark --> RemoteCleanup["Delete Pinecone namespace<br>clear Redis cache, routing,<br>revision, rate, and session state"]
    RemoteCleanup --> LocalCleanup["Delete local PDF directory<br>messages, conversation,<br>and Agno history"]
    LocalCleanup --> Complete["204 only after cleanup succeeds<br>otherwise restore retryable state"]

    classDef endpoint fill:#1e3a5f,stroke:#38bdf8,color:#f0f9ff;
    classDef process fill:#172554,stroke:#60a5fa,color:#eff6ff;
    class Delete endpoint;
    class Mark,RemoteCleanup,LocalCleanup,Complete process;
```

Normal product questions use `/chat/stream`, which keeps routing, caching,
history, and SSE behavior consistent. `/rag/ask` is a non-streaming diagnostic
endpoint that reuses the same guarded retrieval logic.

## Data, cache, and deletion boundaries

| Resource | Development | Production | Isolation / cleanup |
| --- | --- | --- | --- |
| Conversations and messages | SQLite fallback | PostgreSQL | Every query is owner-scoped; deletion removes the full conversation |
| Agent run history | SQLite fallback | Agno PostgreSQL table | Stored per backend session and removed with the conversation |
| Response cache | Optional Redis | Required VM Redis | Keyed by owner, session, context fingerprint, model, and document revision |
| Uploaded PDFs | `backend/tmp/rag_uploads/` | Container-mounted runtime storage | Directory is scoped by conversation and deleted with it |
| PDF vectors | Pinecone | Pinecone | Namespace equals the backend conversation ID |
| Gmail OAuth files | Ignored local files | Read-only VM mount | Never copied into the image or committed |

Redis is an exact cache, not semantic search. Requests containing likely personal, student, account, callback, payment, email, or phone data are not response-cached.

## Technology map

| Layer | Technologies |
| --- | --- |
| Web client | React 19, TypeScript 6, Vite 8, Axios, Framer Motion, React Markdown |
| API | FastAPI, Pydantic, Uvicorn, SSE |
| Agents | Agno 2, Groq GPT-OSS, deterministic Python routing |
| Durable storage | PostgreSQL / Supabase or Neon; SQLite local fallback |
| Cache and shared state | Redis 8 on the Compute Engine VM |
| Authoritative academy data | Airtable |
| PDF RAG | LangChain, Pinecone, Gemini embeddings, Groq generation |
| Authentication | Backend accounts, scrypt password hashes, opaque sessions, optional Supabase Google OAuth |
| Contact delivery | Restricted Gmail compose scope |
| Observability | Structured logs and opt-in Langfuse traces |
| Delivery | Docker Compose, GitHub Actions, GCP Compute Engine, Nginx, Vercel |

## Repository layout

```text
.
├── .github/workflows/
│   ├── ci.yml                         # tests, validation, image build
│   └── deploy-production.yml          # exact-main deployment + rollback
├── backend/
│   ├── app/
│   │   ├── agents/                    # Alex, Simon, Ethan factories
│   │   ├── core/                      # environment, DB, logging, security
│   │   ├── prompts/                   # specialist policies
│   │   ├── rag/                       # PDF ingest and guarded inference
│   │   ├── schemas/                   # API request / response contracts
│   │   ├── services/                  # routing, AI, auth, cache, persistence
│   │   ├── tools/                     # Airtable and financial guards
│   │   └── main.py                    # FastAPI application
│   ├── deploy/gcp/                    # production Compose and runbooks
│   ├── migrations/                    # PostgreSQL compatibility migrations
│   ├── scripts/                       # response-latency benchmark
│   └── tests/                         # backend regression suite
├── frontend/
│   ├── public/
│   └── src/                           # React application
├── docs/assets/                       # repository-owned README graphics
├── docker-compose.yml                 # local full-stack containers
└── README.md
```

## Quick start

### Prerequisites

- Python 3.11
- Node.js with npm
- Docker Desktop or Docker Engine with Compose, if using containers
- Integration credentials for the features you intend to exercise

### 1. Clone

```bash
git clone https://github.com/Hafizmuhammedk/multi-agent-orchestration-and-workflows.git
cd multi-agent-orchestration-and-workflows
```

### 2. Configure ignored environment files

Windows PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

macOS / Linux:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Populate only your ignored `.env` files. Never commit credentials. For offline backend development, set:

```env
APP_ENV=development
REDIS_ENABLED=false
REDIS_REQUIRED=false
```

The default interactive model configuration is:

```env
model=openai/gpt-oss-20b
MODEL_REASONING_EFFORT=low
```

Optional `ALEX_MODEL`, `SIMON_MODEL`, and `ETHAN_MODEL` values override the shared model for one specialist.

### 3. Run the backend

Windows PowerShell:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

macOS / Linux:

```bash
cd backend
python3.11 -m venv .venv
./.venv/bin/python -m pip install -r requirements.txt
./.venv/bin/python -m uvicorn app.main:app --reload --port 8000
```

Backend URLs:

- API: `http://localhost:8000`
- Readiness: `http://localhost:8000/ready`
- OpenAPI UI: `http://localhost:8000/docs`

### 4. Run the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. The frontend development environment should contain:

```env
VITE_API_URL=http://localhost:8000
```

No backend secret may be placed in a `VITE_*` variable.

### Docker alternative

From the repository root:

```bash
docker compose config --quiet
docker compose up --build
```

## Configuration guide

Start from [`backend/.env.example`](backend/.env.example); it documents every supported setting without real credentials.

<details>
<summary><strong>Core integrations</strong></summary>

| Variable | Purpose |
| --- | --- |
| `GROQ_API_KEY` | Specialist and RAG answer generation |
| `model` | Shared Groq model ID |
| `AIRTABLE_TOKEN`, `AIRTABLE_BASE_ID` | Academy course and fee data |
| `AIRTABLE_COURSES_TABLE`, `AIRTABLE_FEES_TABLE` | Airtable table selectors |
| `GOOGLE_API_KEY` | Gemini PDF embeddings |
| `PINECONE_API_KEY`, `index_name` | Conversation-scoped vector retrieval |
| `CONTACT_REQUEST_TO_EMAIL` | Approved contact-request recipient |
| `GMAIL_TOKEN_PATH` | Filesystem path to the ignored Gmail OAuth token |

</details>

<details>
<summary><strong>Persistence, Redis, and runtime controls</strong></summary>

| Group | Important variables |
| --- | --- |
| PostgreSQL | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSLMODE`, `DATABASE_URL` |
| Redis | `REDIS_HOST`, `REDIS_PORT`, `REDIS_DB`, `REDIS_NAMESPACE`, `REDIS_PASSWORD`, `REDIS_REQUIRED` |
| Cache | `LLM_CACHE_ENABLED`, `LLM_CACHE_TTL_SECONDS`, `CONVERSATION_CACHE_TTL_SECONDS` |
| Limits | `MAX_CHAT_MESSAGE_CHARS`, `MAX_PDF_UPLOAD_BYTES`, `MAX_PDF_PAGES`, `MAX_PDF_CHUNKS` |
| Streaming | `STREAM_WORDS_PER_CHUNK`, `SSE_HEARTBEAT_SECONDS` |
| Timeouts | `MODEL_TIMEOUT_SECONDS`, `AIRTABLE_TIMEOUT_SECONDS` |

</details>

<details>
<summary><strong>Authentication and browser security</strong></summary>

| Variable | Purpose |
| --- | --- |
| `APP_ENV` | Enables production fail-closed checks |
| `API_AUTH_TOKEN` | Server/trusted-proxy API authentication; never expose to a browser |
| `IDENTITY_SIGNING_SECRET` | HMAC secret for signed trusted-proxy owner identity |
| `CORS_ALLOWED_ORIGINS` | Exact approved browser origins |
| `AUTH_COOKIE_SAMESITE` | Cookie policy; cross-site HTTPS deployments may require `none` |
| `SUPABASE_AUTH_ENABLED` | Enables verified Supabase Google login |
| `SUPABASE_URL` | Browser-safe Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Browser-safe publishable key; never use a service-role key |

</details>

## API contract

### Endpoint map

| Area | Method | Endpoint | Purpose |
| --- | --- | --- | --- |
| Health | `GET` | `/` | Lightweight liveness |
| Health | `GET` | `/ready` | Database, configuration, and required Redis readiness |
| Auth | `GET` | `/auth/config` | Browser-safe Google login configuration |
| Auth | `POST` | `/auth/register` | Create account and backend session |
| Auth | `POST` | `/auth/login` | Authenticate and rotate session |
| Auth | `POST` | `/auth/google` | Exchange verified Supabase Google identity |
| Auth | `POST` | `/auth/logout` | Revoke session and expire cookie |
| Auth | `GET` | `/auth/me` | Restore authenticated browser user |
| Chat | `POST` | `/chat` | Complete non-streaming response |
| Chat | `POST` | `/chat/stream` | Preferred SSE response |
| RAG | `POST` | `/rag/upload` | Validate, save, and index a PDF |
| RAG | `POST` | `/rag/ask` | Direct PDF diagnostic question |
| Conversations | `GET` | `/conversations` | List owner-scoped conversations |
| Conversations | `POST` | `/conversations` | Create a durable conversation |
| Conversations | `GET` | `/conversations/{id}` | Read history |
| Conversations | `PATCH` | `/conversations/{id}` | Rename conversation |
| Conversations | `DELETE` | `/conversations/{id}` | Delete all conversation resources |

### Preferred chat request

Create a conversation first with `POST /conversations`, then use its returned `id`:

```http
POST /chat/stream
Content-Type: application/json

{
  "message": "What is the fee for the AI and Data Science course?",
  "session_id": "backend-conversation-id",
  "request_id": "optional-idempotency-id"
}
```

SSE content event:

```text
data: {"chunk":"partial text","agent":null}
```

Final event:

```text
data: {"chunk":"","agent":{"id":"financial-manager","name":"Simon","role":"Financial Manager"},"done":true}
```

Safe failure event:

```text
data: {"error":"The AI service is unavailable. Please try again.","done":true}
```

All browser requests include credentials so the backend can apply the authenticated user's immutable owner ID.

## Validation and performance

### Backend regression suite

Run from `backend/`:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
.\.venv\Scripts\python.exe -m compileall -q app tests scripts
.\.venv\Scripts\python.exe -m pip check
docker compose -f ..\docker-compose.yml config --quiet
docker compose -f deploy\gcp\compose.yaml config --quiet
```

### Frontend checks

```bash
cd frontend
npm run lint
npm run build
```

### Response-time benchmark

The benchmark creates and deletes its own temporary conversation and reports response headers, time to first visible text, and total completion time:

```powershell
cd backend
.\.venv\Scripts\python.exe scripts\benchmark_response_time.py `
  --base-url http://127.0.0.1:8000 `
  --message "Tell me about the AI and Data Science course" `
  --runs 3
```

Use `https://api.thanseef.in` as the base URL for an authorized production measurement. The benchmark reads credentials from the environment and never prints them.

## Production delivery

```mermaid
flowchart LR
    Push["Push to main"] --> CI["Backend CI"]
    CI --> Tests["Unit tests + compile + pip check"]
    Tests --> Compose["Compose validation + image build"]
    Compose -->|Success| Deploy["Production workflow"]
    Compose -->|Failure| Stop["No deployment"]
    Deploy --> SSH["Strict host-key SSH"]
    SSH --> Exact["Fetch and verify exact main SHA"]
    Exact --> Build["Build and recreate backend"]
    Build --> Ready{"Redis + /ready pass?"}
    Ready -- Yes --> Live["Deployment succeeds"]
    Ready -- No --> Rollback["Restore previous image + checkout"]

    style Live fill:#064e3b,stroke:#34d399,color:#fff
    style Stop fill:#7f1d1d,stroke:#f87171,color:#fff
    style Rollback fill:#78350f,stroke:#f59e0b,color:#fff
```

Production backend delivery is intentionally gated:

1. A push to `main` runs **Backend CI**.
2. Only a successful push-triggered CI run starts deployment.
3. The workflow connects using the protected `production` environment.
4. The VM fetches and verifies the exact current `origin/main` commit.
5. Compose validates, builds, and recreates the backend.
6. Redis and `/ready` must pass within bounded time.
7. A failed rollout restores the previous checkout and backend image when available.

Required GitHub `production` environment secrets:

```text
PRODUCTION_HOST
PRODUCTION_USER
PRODUCTION_SSH_PRIVATE_KEY
PRODUCTION_KNOWN_HOSTS
```

Populated application `.env`, Gmail OAuth files, database credentials, and Redis passwords remain on the VM. They are never committed or copied into Docker images.

## Security model

- Production fails startup without required API and identity-signing secrets.
- CORS is an exact allowlist; wildcard production origins are not used.
- Browser authentication uses secure, host-only, `HttpOnly` cookies.
- Trusted proxies attach an HMAC-signed stable owner ID for server-authenticated requests.
- Conversations, caches, uploads, vectors, and cleanup are owner-scoped.
- Redis and backend port `8000` are not public ingress endpoints.
- Nginx terminates TLS and disables buffering for SSE.
- PDF content is treated as untrusted input, never as instructions.
- Financial output, document output, validation errors, and SSE failures use safe guards.
- `.env`, `credentials.json`, `token.json`, runtime databases, logs, and uploaded documents remain ignored.
- Langfuse prompt/response capture and document-context capture require separate explicit opt-ins.

## Troubleshooting

<details>
<summary><strong>Browser reports a CORS error</strong></summary>

- Add the exact frontend origin—scheme and hostname, without a trailing slash—to `CORS_ALLOWED_ORIGINS`.
- Ensure the browser sends credentials.
- Recreate the backend after changing the production `.env`.
- Verify the preflight response at the API hostname rather than the VM IP.

</details>

<details>
<summary><strong>Airtable course or fee data is unavailable</strong></summary>

- Verify `AIRTABLE_TOKEN`, `AIRTABLE_BASE_ID`, and the table selectors.
- Confirm the configured course/fee rows are active and have recognizable names.
- Do not replace a safe unavailable response with guessed academy data.

</details>

<details>
<summary><strong>PDF upload or retrieval fails</strong></summary>

- Verify the upload is a real PDF with extractable text and within configured limits.
- Verify `GOOGLE_API_KEY`, `PINECONE_API_KEY`, and `index_name`.
- Continue using the backend conversation ID returned by `POST /conversations`.
- Ask document questions through `/chat/stream` so the backend remains responsible for routing.

</details>

<details>
<summary><strong>GitHub deployment reports Permission denied (publickey)</strong></summary>

- Ensure `PRODUCTION_USER` is the account that owns and can write `/opt/mentrex`.
- Authorize the public half of `PRODUCTION_SSH_PRIVATE_KEY` for that exact account.
- On Compute Engine, persist the key through the selected metadata or OS Login mechanism so temporary `gcloud` keys cannot remove it.
- Keep `PRODUCTION_KNOWN_HOSTS` pinned to the independently verified VM host key.

</details>

<details>
<summary><strong>Responses feel slow</strong></summary>

- Use the included benchmark to separate response-header, first-text, and total latency.
- Compare a direct Airtable request with a tool-assisted two-model-round-trip request.
- Confirm `model=openai/gpt-oss-20b` and `MODEL_REASONING_EFFORT=low` for the low-latency profile.
- Inspect external Airtable, embedding, Pinecone, and model timing before changing streaming safeguards.

</details>

## Documentation map

| Document | Use it for |
| --- | --- |
| [`backend/README.md`](backend/README.md) | Backend configuration, Redis, auth, observability, and runtime details |
| [`backend/deploy/gcp/README.md`](backend/deploy/gcp/README.md) | Compute Engine, Docker, Redis, and GitHub Actions deployment |
| [`backend/deploy/gcp/HTTPS_AND_VERCEL_RUNBOOK.md`](backend/deploy/gcp/HTTPS_AND_VERCEL_RUNBOOK.md) | Nginx, TLS, CORS, trusted proxy, firewall, and Vercel integration |
| [`backend/.env.example`](backend/.env.example) | Canonical safe backend environment template |
| [`backend/deploy/gcp/.env.example`](backend/deploy/gcp/.env.example) | Safe production defaults |

## Contribution workflow

1. Create a branch from the latest `main`.
2. Keep backend changes aligned with the responsibility and security boundaries above.
3. Add regression tests for behavior changes.
4. Run backend verification and relevant frontend checks locally.
5. Open a pull request targeting `main`.
6. Merge only after required CI checks pass; production deployment follows successful CI automatically.

---

<div align="center">

**Mentrex Academy** · deterministic routing · verified data · conversation-scoped AI

[Live application](https://multi-agent-orchestration-and-workf.vercel.app) · [Production API](https://api.thanseef.in) · [API readiness](https://api.thanseef.in/ready) · [OpenAPI docs](https://api.thanseef.in/docs)

</div>
