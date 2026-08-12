"""
main.py - Mentrex Academy FastAPI Backend
==========================================

Run from the backend/ directory:
    cd backend
    uvicorn main:app --reload --port 8000

Docs:
    http://localhost:8000/docs
"""

import asyncio
import json
import os
import re
import shutil
import secrets
from pathlib import Path
from uuid import uuid4

from app.core.environment import load_application_environment

load_application_environment()

from fastapi import FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse

from app.core.database import close_agent_database, get_agent_database
from app.core.logger import get_logger
from app.core.observability import flush_langfuse
from app.core.paths import rag_session_dir
from app.core.security import (
    OWNER_ID_HEADER,
    OWNER_SIGNATURE_HEADER,
    current_owner_id,
    normalize_owner_id,
    reset_current_owner,
    set_current_owner,
    verify_identity_signature,
)
from app.schemas.auth import (
    AuthConfig,
    AuthUser,
    GoogleLoginRequest,
    LoginRequest,
    RegisterRequest,
)
from app.schemas.chat import (
    Agent,
    ChatRequest,
    ChatResponse,
    Conversation,
    ConversationCreate,
    ConversationRename,
    Message,
    RagAskRequest,
    RagAskResponse,
    RagUploadResponse,
)
from app.services.auth_service import (
    EmailAlreadyRegisteredError,
    InvalidCredentialsError,
    InvalidExternalIdentityError,
    auth_service,
)
from app.services.ai_service import (
    ai_service,
    iter_response_chunks,
    make_context_fingerprint,
)
from app.services.conversation_store import conversation_store
from app.services.redis_service import redis_service
from app.services.supabase_auth_service import (
    InvalidSupabaseCredentialError,
    SupabaseLoginUnavailableError,
    supabase_auth_service,
)
from app.services.rate_limit_service import (
    auth_rate_limit_service,
    rate_limit_service,
)

logger = get_logger(__name__)
ETHAN_RAG_AGENT = Agent(id="web-mentor", name="Ethan", role="PDF RAG Agent")
_SESSION_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
API_AUTH_TOKEN = os.getenv("API_AUTH_TOKEN", "").strip()
APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
IDENTITY_SIGNING_SECRET = os.getenv("IDENTITY_SIGNING_SECRET", "").strip()
_configured_cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
CORS_ALLOWED_ORIGINS = _configured_cors_origins or (
    []
    if APP_ENV in {"production", "prod"}
    else [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
    ]
)
AUTH_COOKIE_SECURE = APP_ENV in {"production", "prod"}
_configured_cookie_samesite = os.getenv("AUTH_COOKIE_SAMESITE", "lax").strip().lower()
AUTH_COOKIE_SAMESITE = (
    _configured_cookie_samesite
    if _configured_cookie_samesite in {"lax", "strict", "none"}
    else "lax"
)
AUTH_SESSION_COOKIE = (
    "__Host-mentrex_session" if AUTH_COOKIE_SECURE else "mentrex_session"
)
_AUTH_PUBLIC_PATHS = {
    "/auth/register",
    "/auth/login",
    "/auth/google",
    "/auth/logout",
    "/auth/config",
}
try:
    MAX_PDF_UPLOAD_BYTES = max(
        1024,
        int(os.getenv("MAX_PDF_UPLOAD_BYTES", str(10 * 1024 * 1024))),
    )
except ValueError:
    MAX_PDF_UPLOAD_BYTES = 10 * 1024 * 1024
try:
    MAX_PDF_FILES_PER_CONVERSATION = max(
        1,
        int(os.getenv("MAX_PDF_FILES_PER_CONVERSATION", "10")),
    )
except ValueError:
    MAX_PDF_FILES_PER_CONVERSATION = 10
try:
    SSE_HEARTBEAT_SECONDS = max(
        1,
        int(os.getenv("SSE_HEARTBEAT_SECONDS", "10")),
    )
except ValueError:
    SSE_HEARTBEAT_SECONDS = 10
try:
    CONVERSATION_RETENTION_DAYS = max(
        0,
        int(os.getenv("CONVERSATION_RETENTION_DAYS", "0")),
    )
except ValueError:
    CONVERSATION_RETENTION_DAYS = 0
try:
    RETENTION_SWEEP_SECONDS = max(
        300,
        int(os.getenv("RETENTION_SWEEP_SECONDS", "21600")),
    )
except ValueError:
    RETENTION_SWEEP_SECONDS = 21600
try:
    MAX_MESSAGES_PER_CONVERSATION = max(
        10,
        int(os.getenv("MAX_MESSAGES_PER_CONVERSATION", "2000")),
    )
except ValueError:
    MAX_MESSAGES_PER_CONVERSATION = 2000

app = FastAPI(
    title="Mentrex Academy API",
    description="HTTP API for the Mentrex Academy AI assistant.",
    version="1.0.0",
)

# Local frontend origin. Configure this explicitly for each deployed environment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Accept",
        "Authorization",
        "Cache-Control",
        "Content-Type",
        "X-API-Key",
        OWNER_ID_HEADER,
        OWNER_SIGNATURE_HEADER,
    ],
)


def _origin_is_allowed(request: Request) -> bool:
    origin = request.headers.get("Origin", "").rstrip("/")
    request_origin = f"{request.url.scheme}://{request.url.netloc}".rstrip("/")
    allowed_origins = {item.rstrip("/") for item in CORS_ALLOWED_ORIGINS}
    return not origin or origin == request_origin or origin in allowed_origins


@app.exception_handler(RequestValidationError)
async def safe_validation_error(
    _request: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    """Reject malformed input without echoing customer content in the response."""
    logger.info("Request validation rejected - error_count=%d", len(exc.errors()))
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": "Request validation failed."},
    )


@app.middleware("http")
async def require_api_auth(request: Request, call_next):
    """Authenticate an account session or the trusted proxy owner identity."""
    public_paths = {"/", "/ready", "/docs", "/redoc", "/openapi.json"}
    auth_public = request.url.path in _AUTH_PUBLIC_PATHS
    protected = (
        request.url.path not in public_paths
        and not auth_public
        and request.method != "OPTIONS"
    )
    if (
        request.method not in {"GET", "HEAD", "OPTIONS"}
        and (auth_public or request.cookies.get(AUTH_SESSION_COOKIE))
        and not _origin_is_allowed(request)
    ):
        return Response(status_code=status.HTTP_403_FORBIDDEN)

    session_token = request.cookies.get(AUTH_SESSION_COOKIE)
    session_user = None
    if session_token:
        session_user = await asyncio.to_thread(
            auth_service.authenticate_session,
            session_token,
        )

    if protected and session_user is not None:
        owner_id = session_user.id
    else:
        if API_AUTH_TOKEN and protected:
            bearer = request.headers.get("Authorization", "")
            supplied = request.headers.get("X-API-Key", "")
            if bearer.lower().startswith("bearer "):
                supplied = bearer[7:].strip()
            if not supplied or not secrets.compare_digest(supplied, API_AUTH_TOKEN):
                return Response(status_code=status.HTTP_401_UNAUTHORIZED)
        try:
            owner_id = normalize_owner_id(request.headers.get(OWNER_ID_HEADER))
        except ValueError:
            return Response(status_code=status.HTTP_400_BAD_REQUEST)
        if APP_ENV in {"production", "prod"} and protected:
            if owner_id == "local" or not verify_identity_signature(
                owner_id,
                request.headers.get(OWNER_SIGNATURE_HEADER, ""),
            ):
                return Response(status_code=status.HTTP_401_UNAUTHORIZED)

    auth_rate_limited = request.method == "POST" and request.url.path in {
        "/auth/register",
        "/auth/login",
        "/auth/google",
    }
    chat_rate_limited = request.method == "POST" and request.url.path in {
        "/chat",
        "/chat/stream",
        "/rag/ask",
        "/rag/upload",
    }
    if auth_rate_limited or chat_rate_limited:
        client_host = request.client.host if request.client else "unknown"
        limiter = auth_rate_limit_service if auth_rate_limited else rate_limit_service
        identity = (
            f"auth:{request.url.path}:{client_host}"
            if auth_rate_limited
            else f"{owner_id}:{client_host}"
        )
        allowed = await asyncio.to_thread(
            limiter.allow,
            identity,
        )
        if not allowed:
            return Response(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                headers={"Retry-After": "60"},
            )

    request.state.owner_id = owner_id
    request.state.auth_user = session_user
    owner_token = set_current_owner(owner_id)
    try:
        return await call_next(request)
    finally:
        reset_current_owner(owner_token)

@app.on_event("startup")
async def startup() -> None:
    """Connect shared services and build the default session specialists."""
    logger.info("Starting FastAPI app and initializing AI service")
    if _configured_cookie_samesite not in {"lax", "strict", "none"}:
        raise RuntimeError("AUTH_COOKIE_SAMESITE must be lax, strict, or none")
    if AUTH_COOKIE_SAMESITE == "none" and not AUTH_COOKIE_SECURE:
        raise RuntimeError(
            "AUTH_COOKIE_SAMESITE=none requires APP_ENV=production"
        )
    if APP_ENV in {"production", "prod"} and not API_AUTH_TOKEN:
        raise RuntimeError("API_AUTH_TOKEN is required when APP_ENV=production")
    if APP_ENV in {"production", "prod"} and not IDENTITY_SIGNING_SECRET:
        raise RuntimeError(
            "IDENTITY_SIGNING_SECRET is required when APP_ENV=production"
        )
    if supabase_auth_service.enabled and not supabase_auth_service.configured:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are required when "
            "SUPABASE_AUTH_ENABLED=true"
        )
    if APP_ENV in {"production", "prod"}:
        required = (
            "GROQ_API_KEY",
            "AIRTABLE_TOKEN",
            "AIRTABLE_BASE_ID",
            "GOOGLE_API_KEY",
            "PINECONE_API_KEY",
            "index_name",
        )
        missing = [name for name in required if not os.getenv(name, "").strip()]
        if missing:
            raise RuntimeError(
                "Required production integrations are not fully configured"
            )
    try:
        await asyncio.to_thread(auth_service.initialize)
        await asyncio.to_thread(conversation_store.initialize)
        await asyncio.to_thread(get_agent_database)
    except Exception as exc:
        logger.error("Database initialization failed - error_type=%s", type(exc).__name__)
        raise RuntimeError("The database could not be initialized") from None
    cache_connected = await asyncio.to_thread(redis_service.connect)
    if redis_service.required and not cache_connected:
        raise RuntimeError("The required cache could not be initialized")
    app.state.retention_task = None
    if CONVERSATION_RETENTION_DAYS > 0:
        app.state.retention_task = asyncio.create_task(_retention_cleanup_loop())
    logger.info("FastAPI app ready")


@app.on_event("shutdown")
async def shutdown() -> None:
    """Close shared backend resources."""
    retention_task = getattr(app.state, "retention_task", None)
    if retention_task:
        retention_task.cancel()
        try:
            await retention_task
        except asyncio.CancelledError:
            pass
    await asyncio.to_thread(flush_langfuse)
    await asyncio.to_thread(redis_service.close)
    await asyncio.to_thread(auth_service.close)
    await asyncio.to_thread(conversation_store.close)
    await asyncio.to_thread(close_agent_database)


@app.get("/", tags=["Health"])
async def health() -> dict:
    """Simple health check."""
    return {"status": "ok", "service": "Mentrex Academy API"}


@app.get("/ready", tags=["Health"])
async def readiness() -> dict:
    """Verify the durable database and required integration configuration."""
    database_ready = await asyncio.to_thread(conversation_store.check_health)
    auth_ready = await asyncio.to_thread(auth_service.check_health)
    cache_ready = True
    if redis_service.required:
        cache_ready = await asyncio.to_thread(redis_service.check_health)
    required_settings = (
        "GROQ_API_KEY",
        "AIRTABLE_TOKEN",
        "AIRTABLE_BASE_ID",
        "GOOGLE_API_KEY",
        "PINECONE_API_KEY",
        "index_name",
    )
    configuration_ready = all(os.getenv(name, "").strip() for name in required_settings)
    if not database_ready or not auth_ready or not cache_ready or (
        APP_ENV in {"production", "prod"} and not configuration_ready
    ):
        raise HTTPException(status_code=503, detail="Service is not ready")
    return {"status": "ready"}


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=AUTH_SESSION_COOKIE,
        value=token,
        max_age=auth_service.session_ttl_seconds,
        path="/",
        secure=AUTH_COOKIE_SECURE,
        httponly=True,
        samesite=AUTH_COOKIE_SAMESITE,
    )
    response.headers["Cache-Control"] = "no-store"


def _clear_session_cookie(response: Response) -> None:
    response.delete_cookie(
        key=AUTH_SESSION_COOKIE,
        path="/",
        secure=AUTH_COOKIE_SECURE,
        httponly=True,
        samesite=AUTH_COOKIE_SAMESITE,
    )
    response.headers["Cache-Control"] = "no-store"


@app.get("/auth/config", response_model=AuthConfig, tags=["Authentication"])
async def authentication_config() -> AuthConfig:
    """Return only browser-safe authentication configuration."""
    configured = supabase_auth_service.configured
    return AuthConfig(
        google_enabled=configured,
        supabase_url=supabase_auth_service.url if configured else "",
        supabase_publishable_key=(
            supabase_auth_service.publishable_key if configured else ""
        ),
    )


@app.post(
    "/auth/register",
    response_model=AuthUser,
    status_code=status.HTTP_201_CREATED,
    tags=["Authentication"],
)
async def register_account(payload: RegisterRequest, response: Response) -> AuthUser:
    """Create an account and begin a revocable browser session."""
    try:
        user = await asyncio.to_thread(auth_service.register, payload.email, payload.password)
    except EmailAlreadyRegisteredError:
        raise HTTPException(status_code=409, detail="Email is already registered") from None
    except ValueError:
        raise HTTPException(status_code=422, detail="A valid email address is required") from None
    token = await asyncio.to_thread(auth_service.create_session, user.id)
    _set_session_cookie(response, token)
    return AuthUser(id=user.id, email=user.email, created_at=user.created_at)


@app.post("/auth/login", response_model=AuthUser, tags=["Authentication"])
async def login_account(payload: LoginRequest, response: Response) -> AuthUser:
    """Verify credentials and rotate to a new server-side session."""
    try:
        user = await asyncio.to_thread(
            auth_service.authenticate_credentials,
            payload.email,
            payload.password,
        )
    except InvalidCredentialsError:
        raise HTTPException(status_code=401, detail="Invalid email or password") from None
    token = await asyncio.to_thread(auth_service.create_session, user.id)
    _set_session_cookie(response, token)
    return AuthUser(id=user.id, email=user.email, created_at=user.created_at)


@app.post("/auth/google", response_model=AuthUser, tags=["Authentication"])
async def login_with_google(
    payload: GoogleLoginRequest,
    response: Response,
) -> AuthUser:
    """Exchange a verified Supabase Google session for a backend session."""
    try:
        identity = await asyncio.to_thread(
            supabase_auth_service.verify_google_access_token,
            payload.access_token,
        )
        user = await asyncio.to_thread(
            auth_service.authenticate_external_identity,
            "supabase",
            identity.subject,
            identity.email,
            email_is_authoritative=identity.email_is_authoritative,
        )
    except (InvalidSupabaseCredentialError, InvalidExternalIdentityError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid Google login") from None
    except SupabaseLoginUnavailableError:
        raise HTTPException(status_code=503, detail="Google login is unavailable") from None

    token = await asyncio.to_thread(auth_service.create_session, user.id)
    _set_session_cookie(response, token)
    return AuthUser(id=user.id, email=user.email, created_at=user.created_at)


@app.post(
    "/auth/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Authentication"],
)
async def logout_account(request: Request, response: Response) -> None:
    """Revoke the current server-side session and expire its cookie."""
    await asyncio.to_thread(
        auth_service.revoke_session,
        request.cookies.get(AUTH_SESSION_COOKIE),
    )
    _clear_session_cookie(response)


@app.get("/auth/me", response_model=AuthUser, tags=["Authentication"])
async def authenticated_account(request: Request) -> AuthUser:
    """Return the account represented by the current session cookie."""
    user = getattr(request.state, "auth_user", None)
    if user is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    return AuthUser(id=user.id, email=user.email, created_at=user.created_at)


def _safe_pdf_filename(filename: str | None) -> str:
    name = Path(filename or "document.pdf").name
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("._")
    if not safe.lower().endswith(".pdf"):
        safe = f"{safe or 'document'}.pdf"
    return safe


def _validate_session_id(session_id: str) -> str:
    value = session_id.strip()
    if not _SESSION_ID_RE.fullmatch(value):
        raise HTTPException(status_code=400, detail="Invalid conversation ID")
    return value


def _safe_session_directory(session_id: str) -> Path:
    return rag_session_dir(session_id)


def _remove_failed_upload(target_path: Path) -> None:
    target_path.unlink(missing_ok=True)
    try:
        target_path.parent.rmdir()
    except OSError:
        pass


class _PdfTooLargeError(Exception):
    pass


def _write_upload_to_path(source, target_path: Path) -> None:
    """Copy a spooled upload with a strict byte limit outside the event loop."""
    source.seek(0)
    total_bytes = 0
    with target_path.open("wb") as target:
        while chunk := source.read(1024 * 1024):
            total_bytes += len(chunk)
            if total_bytes > MAX_PDF_UPLOAD_BYTES:
                raise _PdfTooLargeError
            target.write(chunk)


def _conversation_fingerprint(conversation: Conversation) -> str:
    return make_context_fingerprint(
        [
            {"role": message.role, "content": message.content}
            for message in conversation.messages
        ]
    )


def _persist_chat_turn(
    conversation: Conversation,
    user_message: str,
    response_text: str,
    agent: Agent,
    request_id: str | None = None,
    owner_id: str | None = None,
) -> Message:
    assistant_message = conversation_store.add_turn(
        conversation.id,
        user_message,
        response_text,
        agent,
        request_id=request_id,
        owner_id=owner_id,
    )
    ai_service.set_session_context_fingerprint(
        conversation.id,
        make_context_fingerprint(
            [
                {"role": message.role, "content": message.content}
                for message in conversation.messages
            ]
            + [
                {"role": "user", "content": user_message},
                {"role": "assistant", "content": response_text},
            ]
        ),
    )
    return assistant_message


async def _stream_with_heartbeats(source):
    """Yield stream items and ``None`` heartbeat markers during long waits."""
    queue: asyncio.Queue = asyncio.Queue()
    sentinel = object()

    async def consume() -> None:
        try:
            async for item in source:
                await queue.put(item)
        except BaseException as exc:
            await queue.put(exc)
        finally:
            await queue.put(sentinel)

    producer = asyncio.create_task(consume())
    try:
        while True:
            try:
                item = await asyncio.wait_for(
                    queue.get(),
                    timeout=SSE_HEARTBEAT_SECONDS,
                )
            except asyncio.TimeoutError:
                yield None
                continue
            if item is sentinel:
                break
            if isinstance(item, BaseException):
                raise item
            yield item
    finally:
        if not producer.done():
            producer.cancel()
        try:
            await producer
        except asyncio.CancelledError:
            pass


def _remember_last_specialist(conversation: Conversation) -> None:
    """Seed follow-up routing from persisted history after a restart/cache miss."""
    for message in reversed(conversation.messages):
        if message.role == "assistant" and message.agent:
            ai_service.set_session_agent(conversation.id, message.agent)
            return


def _prepare_conversation_context(conversation: Conversation) -> str:
    """Restore routing state and cache context outside the event loop."""
    _remember_last_specialist(conversation)
    fingerprint = _conversation_fingerprint(conversation)
    ai_service.set_session_context_fingerprint(conversation.id, fingerprint)
    return fingerprint


def _prepare_conversation_list(conversations: list[Conversation]) -> None:
    for conversation in conversations:
        _prepare_conversation_context(conversation)


def _initialize_conversation_context(conversation: Conversation) -> None:
    ai_service.set_session_agent(conversation.id, conversation.specialist)
    ai_service.set_session_context_fingerprint(
        conversation.id,
        _conversation_fingerprint(conversation),
    )


async def _cleanup_conversation_resources(
    conversation_id: str,
    owner_id: str,
) -> None:
    """Idempotently remove every backend resource for one owned conversation."""
    await asyncio.to_thread(
        conversation_store.mark_deleting,
        conversation_id,
        owner_id,
    )
    session_dir = _safe_session_directory(conversation_id)
    pinecone_configured = bool(
        os.getenv("PINECONE_API_KEY", "").strip()
        and os.getenv("index_name", "").strip()
    )
    if pinecone_configured or session_dir.exists():
        from app.rag.ingest import delete_namespace

        await asyncio.to_thread(delete_namespace, conversation_id)
    await asyncio.to_thread(ai_service.clear_session, conversation_id)
    await asyncio.to_thread(
        conversation_store.clear_cache_strict,
        owner_id,
        conversation_id,
    )
    if session_dir.exists():
        await asyncio.to_thread(shutil.rmtree, session_dir)
    await asyncio.to_thread(
        conversation_store.delete,
        conversation_id,
        owner_id,
    )


async def _retention_cleanup_loop() -> None:
    """Periodically apply the configured conversation retention policy."""
    while True:
        expired = await asyncio.to_thread(
            conversation_store.list_expired,
            CONVERSATION_RETENTION_DAYS,
        )
        for conversation_id, owner_id in expired:
            try:
                async with ai_service.session_guard(conversation_id):
                    await _cleanup_conversation_resources(conversation_id, owner_id)
            except Exception:
                logger.exception(
                    "Retention cleanup failed and will retry - session_id=%s",
                    conversation_id,
                )
                try:
                    await asyncio.to_thread(
                        conversation_store.restore_active,
                        conversation_id,
                        owner_id,
                    )
                except Exception:
                    logger.exception(
                        "Retention cleanup status restore failed - session_id=%s",
                        conversation_id,
                    )
        await asyncio.sleep(RETENTION_SWEEP_SECONDS)


@app.post("/rag/upload", response_model=RagUploadResponse, tags=["RAG"])
async def upload_pdf_for_ethan(
    file: UploadFile = File(...),
    session_id: str = Form("default"),
) -> RagUploadResponse:
    session_id = _validate_session_id(session_id)
    async with ai_service.session_guard(session_id):
        return await _upload_pdf_for_ethan_locked(file, session_id)


async def _upload_pdf_for_ethan_locked(
    file: UploadFile,
    session_id: str,
) -> RagUploadResponse:
    """Upload and index a PDF so Ethan can answer questions from it."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF uploads are supported.")

    safe_name = _safe_pdf_filename(file.filename)
    try:
        await asyncio.to_thread(
            conversation_store.get,
            session_id,
            current_owner_id(),
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    session_dir = _safe_session_directory(session_id)
    session_dir.mkdir(parents=True, exist_ok=True)
    target_path = session_dir / safe_name
    existing_pdfs = list(session_dir.glob("*.pdf"))
    if target_path not in existing_pdfs and len(existing_pdfs) >= MAX_PDF_FILES_PER_CONVERSATION:
        raise HTTPException(
            status_code=413,
            detail="This conversation has reached its PDF upload limit.",
        )
    staging_path = session_dir / f".upload-{uuid4().hex}.tmp"
    result: dict[str, object] | None = None

    try:
        try:
            await asyncio.to_thread(
                _write_upload_to_path,
                file.file,
                staging_path,
            )
        except _PdfTooLargeError as exc:
            raise HTTPException(
                status_code=413,
                detail=f"PDF exceeds the {MAX_PDF_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
            ) from exc

        with staging_path.open("rb") as uploaded:
            if uploaded.read(5) != b"%PDF-":
                raise HTTPException(status_code=400, detail="The uploaded file is not a valid PDF.")

        from app.rag.ingest import (
            delete_document_version,
            ingest_pdf,
            retire_document_versions,
        )

        result = await asyncio.to_thread(
            ingest_pdf,
            str(staging_path),
            session_id,
            safe_name,
            retire_previous=False,
        )
        try:
            await asyncio.to_thread(os.replace, staging_path, target_path)
        except Exception:
            await asyncio.to_thread(
                delete_document_version,
                session_id,
                safe_name,
                str(result["source_version"]),
            )
            raise
        await asyncio.to_thread(
            retire_document_versions,
            session_id,
            safe_name,
            str(result["source_version"]),
            legacy_source_path=str(target_path),
        )
        await asyncio.to_thread(ai_service.bump_document_revision, session_id)
        # The next document follow-up can be phrased naturally (for example,
        # "What skills are listed?") without repeating "in this PDF".
        await asyncio.to_thread(
            ai_service.set_session_agent,
            session_id,
            ETHAN_RAG_AGENT,
        )
    except HTTPException:
        _remove_failed_upload(staging_path)
        raise
    except ValueError as exc:
        _remove_failed_upload(staging_path)
        raise HTTPException(
            status_code=400,
            detail="The PDF could not be read or exceeds a document safety limit.",
        ) from exc
    except Exception as exc:
        _remove_failed_upload(staging_path)
        logger.exception("PDF upload/indexing failed")
        raise HTTPException(
            status_code=502,
            detail="The PDF could not be indexed. Please try again.",
        ) from exc
    finally:
        await file.close()

    return RagUploadResponse(
        status="indexed",
        file_name=safe_name,
        session_id=session_id,
        namespace=str(result["namespace"]),
        pages=int(result["pages"]),
        chunks=int(result["chunks"]),
    )


@app.post("/rag/ask", response_model=RagAskResponse, tags=["RAG"])
async def ask_ethan_pdf(request: RagAskRequest) -> RagAskResponse:
    async with ai_service.session_guard(request.session_id):
        return await _ask_ethan_pdf_locked(request)


async def _ask_ethan_pdf_locked(request: RagAskRequest) -> RagAskResponse:
    """Ask Ethan directly from PDFs indexed for one conversation."""
    try:
        await asyncio.to_thread(
            conversation_store.get,
            request.session_id,
            current_owner_id(),
        )
        if not any(_safe_session_directory(request.session_id).glob("*.pdf")):
            return RagAskResponse(
                answer="Please upload a PDF first, then ask me a question about it.",
                session_id=request.session_id,
                agent=ETHAN_RAG_AGENT,
            )
        from app.rag.inference import ask_question

        answer = await asyncio.to_thread(
            ask_question,
            request.question,
            request.session_id,
            request.k,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    except Exception as exc:
        logger.exception("Direct PDF RAG question failed")
        raise HTTPException(
            status_code=502,
            detail="The PDF knowledge base is unavailable. Please try again.",
        ) from exc

    return RagAskResponse(
        answer=answer,
        session_id=request.session_id,
        agent=ETHAN_RAG_AGENT,
    )


@app.post("/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(request: ChatRequest) -> ChatResponse:
    """Send one message and receive the complete assistant response."""
    logger.info(
        "POST /chat session_id=%s message_length=%d",
        request.session_id,
        len(request.message),
    )

    owner_id = current_owner_id()
    async with ai_service.session_guard(request.session_id):
        try:
            conversation = await asyncio.to_thread(
                conversation_store.get,
                request.session_id,
                owner_id,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="Conversation not found") from exc
        completed = await asyncio.to_thread(
            conversation_store.get_completed_turn,
            request.session_id,
            request.request_id,
            owner_id,
        )
        if completed:
            response_text, agent, assistant_message = completed
            return ChatResponse(
                response=response_text,
                session_id=request.session_id,
                agent=agent,
                message=assistant_message,
            )
        if len(conversation.messages) >= MAX_MESSAGES_PER_CONVERSATION:
            raise HTTPException(
                status_code=409,
                detail="This conversation has reached its message limit.",
            )

        context_fingerprint = await asyncio.to_thread(
            _prepare_conversation_context,
            conversation,
        )

        cached = await asyncio.to_thread(
            ai_service.get_cached_response_for_session,
            request.message,
            request.session_id,
            owner_id,
        )
        if cached:
            response_text, agent = cached
        else:
            try:
                response_text, agent = await ai_service.chat(
                    request.message,
                    request.session_id,
                    context_fingerprint=context_fingerprint,
                    owner_id=owner_id,
                )
            except Exception as exc:
                logger.exception("POST /chat failed")
                raise HTTPException(
                    status_code=502,
                    detail="The AI service is unavailable. Please try again.",
                ) from exc

        try:
            assistant_message = await asyncio.to_thread(
                _persist_chat_turn,
                conversation,
                request.message,
                response_text,
                agent,
                request.request_id,
                owner_id,
            )
        except Exception as exc:
            logger.exception("Completed chat turn could not be persisted")
            raise HTTPException(
                status_code=503,
                detail="The response could not be saved. Please retry the request.",
            ) from exc

    logger.info("POST /chat agent=%s", agent.name)
    return ChatResponse(
        response=response_text,
        session_id=request.session_id,
        agent=agent,
        message=assistant_message,
    )


@app.post("/chat/stream", tags=["Chat"])
async def chat_stream(request: ChatRequest) -> StreamingResponse:
    """Stream the assistant response as Server-Sent Events."""
    logger.info(
        "POST /chat/stream session_id=%s message_length=%d",
        request.session_id,
        len(request.message),
    )

    owner_id = current_owner_id()
    try:
        existing_conversation = await asyncio.to_thread(
            conversation_store.get,
            request.session_id,
            owner_id,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    initial_completed = await asyncio.to_thread(
        conversation_store.get_completed_turn,
        request.session_id,
        request.request_id,
        owner_id,
    )
    if (
        not initial_completed
        and len(existing_conversation.messages) >= MAX_MESSAGES_PER_CONVERSATION
    ):
        raise HTTPException(
            status_code=409,
            detail="This conversation has reached its message limit.",
        )

    async def event_generator():
        async with ai_service.session_guard(request.session_id):
            response_chunks: list[str] = []
            try:
                conversation = await asyncio.to_thread(
                    conversation_store.get,
                    request.session_id,
                    owner_id,
                )
                completed = await asyncio.to_thread(
                    conversation_store.get_completed_turn,
                    request.session_id,
                    request.request_id,
                    owner_id,
                )
                if completed:
                    response_text, completed_agent, _ = completed
                    for chunk in iter_response_chunks(response_text):
                        yield f"data: {json.dumps({'chunk': chunk, 'agent': None})}\n\n"
                    payload = json.dumps(
                        {
                            "chunk": "",
                            "agent": completed_agent.model_dump(),
                            "done": True,
                        }
                    )
                    yield f"data: {payload}\n\n"
                    return
                if len(conversation.messages) >= MAX_MESSAGES_PER_CONVERSATION:
                    raise RuntimeError("Conversation message limit reached")

                context_fingerprint = await asyncio.to_thread(
                    _prepare_conversation_context,
                    conversation,
                )
                source = ai_service.stream(
                    request.message,
                    request.session_id,
                    context_fingerprint=context_fingerprint,
                    owner_id=owner_id,
                )
                final_agent: Agent | None = None
                async for item in _stream_with_heartbeats(source):
                    if item is None:
                        yield ": keep-alive\n\n"
                        continue
                    chunk, agent = item
                    if chunk:
                        response_chunks.append(chunk)
                        payload = json.dumps({"chunk": chunk, "agent": None})
                        yield f"data: {payload}\n\n"
                    elif agent:
                        final_agent = agent

                if not final_agent or not response_chunks:
                    raise RuntimeError("The specialist returned an incomplete stream")
                response_text = "".join(response_chunks)
                await asyncio.to_thread(
                    _persist_chat_turn,
                    conversation,
                    request.message,
                    response_text,
                    final_agent,
                    request.request_id,
                    owner_id,
                )
                payload = json.dumps(
                    {
                        "chunk": "",
                        "agent": final_agent.model_dump(),
                        "done": True,
                    }
                )
                yield f"data: {payload}\n\n"
            except asyncio.CancelledError:
                logger.info(
                    "POST /chat/stream cancelled - session_id=%s",
                    request.session_id,
                )
                raise
            except Exception:
                logger.exception("POST /chat/stream failed")
                error = {
                    "error": "The AI service is unavailable. Please try again.",
                    "done": True,
                }
                yield f"data: {json.dumps(error)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/conversations", response_model=list[Conversation], tags=["Conversations"])
async def list_conversations(
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> list[Conversation]:
    conversations = await asyncio.to_thread(
        conversation_store.list,
        current_owner_id(),
        limit=limit,
        offset=offset,
    )
    await asyncio.to_thread(_prepare_conversation_list, conversations)
    return conversations


@app.post(
    "/conversations",
    response_model=Conversation,
    status_code=status.HTTP_201_CREATED,
    tags=["Conversations"],
)
async def create_conversation(body: ConversationCreate) -> Conversation:
    conversation = await asyncio.to_thread(
        conversation_store.create,
        body.title,
        current_owner_id(),
    )
    await asyncio.to_thread(_initialize_conversation_context, conversation)
    return conversation


@app.get(
    "/conversations/{conversation_id}",
    response_model=Conversation,
    tags=["Conversations"],
)
async def get_conversation(conversation_id: str) -> Conversation:
    conversation_id = _validate_session_id(conversation_id)
    try:
        conversation = await asyncio.to_thread(
            conversation_store.get,
            conversation_id,
            current_owner_id(),
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    await asyncio.to_thread(_prepare_conversation_context, conversation)
    return conversation


@app.patch(
    "/conversations/{conversation_id}",
    response_model=Conversation,
    tags=["Conversations"],
)
async def rename_conversation(
    conversation_id: str, body: ConversationRename
) -> Conversation:
    conversation_id = _validate_session_id(conversation_id)
    try:
        return await asyncio.to_thread(
            conversation_store.rename,
            conversation_id,
            body.title,
            current_owner_id(),
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc


@app.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Conversations"],
)
async def delete_conversation(conversation_id: str) -> Response:
    conversation_id = _validate_session_id(conversation_id)
    async with ai_service.session_guard(conversation_id):
        return await _delete_conversation_locked(conversation_id)


async def _delete_conversation_locked(conversation_id: str) -> Response:
    owner_id = current_owner_id()
    try:
        await asyncio.to_thread(
            conversation_store.get,
            conversation_id,
            owner_id,
            include_deleting=True,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    try:
        await _cleanup_conversation_resources(conversation_id, owner_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    except Exception as exc:
        logger.exception(
            "Conversation cleanup failed and will remain retryable - session_id=%s",
            conversation_id,
        )
        try:
            await asyncio.to_thread(
                conversation_store.restore_active,
                conversation_id,
                owner_id,
            )
        except Exception:
            logger.exception(
                "Conversation cleanup status could not be restored - session_id=%s",
                conversation_id,
            )
        raise HTTPException(
            status_code=503,
            detail="Conversation cleanup is incomplete. Please retry deletion.",
        ) from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)
