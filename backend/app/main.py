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
<<<<<<< HEAD
from datetime import datetime, timezone
=======
import shutil
import secrets
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, Request, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app.core.logger import get_logger
from app.core.paths import rag_session_dir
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
from app.services.ai_service import (
    ai_service,
    iter_response_chunks,
    make_context_fingerprint,
)
from app.services.conversation_store import conversation_store
from app.services.redis_service import redis_service

logger = get_logger(__name__)
ETHAN_RAG_AGENT = Agent(id="web-mentor", name="Ethan", role="PDF RAG Agent")
API_AUTH_TOKEN = os.getenv("API_AUTH_TOKEN", "").strip()
APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
try:
    MAX_PDF_UPLOAD_BYTES = max(
        1024,
        int(os.getenv("MAX_PDF_UPLOAD_BYTES", str(10 * 1024 * 1024))),
    )
except ValueError:
    MAX_PDF_UPLOAD_BYTES = 10 * 1024 * 1024

app = FastAPI(
    title="Mentrex Academy API",
    description="HTTP API for the Mentrex Academy AI assistant.",
    version="1.0.0",
)

# Local frontend origin. Configure this explicitly for each deployed environment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def require_api_auth(request: Request, call_next):
    """Require a shared API token when configured, without breaking local setup."""
    if API_AUTH_TOKEN and request.url.path not in {"/", "/docs", "/openapi.json"}:
        bearer = request.headers.get("Authorization", "")
        supplied = request.headers.get("X-API-Key", "")
        if bearer.lower().startswith("bearer "):
            supplied = bearer[7:].strip()
        if not supplied or not secrets.compare_digest(supplied, API_AUTH_TOKEN):
            return Response(status_code=status.HTTP_401_UNAUTHORIZED)
    return await call_next(request)

@app.on_event("startup")
async def startup() -> None:
    """Connect shared services and build the default session specialists."""
    logger.info("Starting FastAPI app and initializing AI service")
    if APP_ENV in {"production", "prod"} and not API_AUTH_TOKEN:
        raise RuntimeError("API_AUTH_TOKEN is required when APP_ENV=production")
    redis_service.connect()
    logger.info("FastAPI app ready")


@app.on_event("shutdown")
async def shutdown() -> None:
    """Close shared backend resources."""
    redis_service.close()


@app.get("/", tags=["Health"])
async def health() -> dict:
    """Simple health check."""
    return {"status": "ok", "service": "Mentrex Academy API"}


def _safe_pdf_filename(filename: str | None) -> str:
    name = Path(filename or "document.pdf").name
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("._")
    if not safe.lower().endswith(".pdf"):
        safe = f"{safe or 'document'}.pdf"
    return safe


<<<<<<< HEAD
=======
def _safe_session_directory(session_id: str) -> Path:
    return rag_session_dir(session_id)


def _remove_failed_upload(target_path: Path) -> None:
    target_path.unlink(missing_ok=True)
    try:
        target_path.parent.rmdir()
    except OSError:
        pass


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
) -> Message:
    conversation_store.add_message(conversation.id, "user", user_message)
    assistant_message = conversation_store.add_message(
        conversation.id,
        "assistant",
        response_text,
        agent,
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


>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
def _remember_last_specialist(conversation: Conversation) -> None:
    """Seed follow-up routing from persisted history after a restart/cache miss."""
    for message in reversed(conversation.messages):
        if message.role == "assistant" and message.agent:
            ai_service.set_session_agent(conversation.id, message.agent)
            return


@app.post("/rag/upload", response_model=RagUploadResponse, tags=["RAG"])
async def upload_pdf_for_ethan(
    file: UploadFile = File(...),
    session_id: str = Form("default"),
) -> RagUploadResponse:
    """Upload and index a PDF so Ethan can answer questions from it."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF uploads are supported.")

    safe_name = _safe_pdf_filename(file.filename)
    try:
        conversation_store.get(session_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    session_dir = _safe_session_directory(session_id)
    session_dir.mkdir(parents=True, exist_ok=True)
    target_path = session_dir / safe_name

    try:
        total_bytes = 0
        with target_path.open("wb") as target:
            while chunk := await file.read(1024 * 1024):
                total_bytes += len(chunk)
                if total_bytes > MAX_PDF_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail=f"PDF exceeds the {MAX_PDF_UPLOAD_BYTES // (1024 * 1024)} MB limit.",
                    )
                target.write(chunk)

        with target_path.open("rb") as uploaded:
            if uploaded.read(5) != b"%PDF-":
                raise HTTPException(status_code=400, detail="The uploaded file is not a valid PDF.")

        from app.rag.ingest import ingest_pdf

        result = await asyncio.to_thread(
            ingest_pdf,
            str(target_path),
            session_id,
        )
        ai_service.bump_document_revision(session_id)
    except HTTPException:
        _remove_failed_upload(target_path)
        raise
    except Exception as exc:
        _remove_failed_upload(target_path)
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
    """Ask Ethan directly from PDFs indexed for one conversation."""
    try:
        conversation_store.get(request.session_id)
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

    cached = ai_service.get_cached_response_for_session(
        request.message,
        request.session_id,
    )
    if cached:
        response_text, agent = cached
<<<<<<< HEAD
        assistant_message = Message(
            id=str(uuid4()),
            role="assistant",
            content=response_text,
            timestamp=datetime.now(timezone.utc).isoformat(),
            agent=agent,
=======
        try:
            conversation = conversation_store.get(request.session_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="Conversation not found") from exc
        _remember_last_specialist(conversation)
        assistant_message = _persist_chat_turn(
            conversation,
            request.message,
            response_text,
            agent,
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
        )
        return ChatResponse(
            response=response_text,
            session_id=request.session_id,
            agent=agent,
            message=assistant_message,
        )

    try:
        conversation = conversation_store.get(request.session_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    _remember_last_specialist(conversation)

<<<<<<< HEAD
    context_fingerprint = make_context_fingerprint(
        [
            {"role": message.role, "content": message.content}
            for message in conversation.messages
        ]
=======
    context_fingerprint = _conversation_fingerprint(conversation)
    ai_service.set_session_context_fingerprint(
        request.session_id,
        context_fingerprint,
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
    )
    ai_service.set_session_context_fingerprint(
        request.session_id,
        context_fingerprint,
    )
    conversation_store.add_message(request.session_id, "user", request.message)
    try:
        response_text, agent = await ai_service.chat(
            request.message,
            request.session_id,
            context_fingerprint=context_fingerprint,
        )
        assistant_message = conversation_store.add_message(
            request.session_id, "assistant", response_text, agent
        )
        ai_service.set_session_context_fingerprint(
            request.session_id,
            make_context_fingerprint(
                [
                    {"role": message.role, "content": message.content}
                    for message in conversation.messages
                ]
                + [
                    {"role": "user", "content": request.message},
                    {"role": "assistant", "content": response_text},
                ]
            ),
        )
    except Exception as exc:
        logger.exception("POST /chat failed")
        raise HTTPException(
            status_code=502,
            detail="The AI service is unavailable. Please try again.",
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

    cached = ai_service.get_cached_response_for_session(
        request.message,
        request.session_id,
    )
    if cached:
        response_text, agent = cached
<<<<<<< HEAD
=======
        try:
            conversation = conversation_store.get(request.session_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="Conversation not found") from exc
        _remember_last_specialist(conversation)
        _persist_chat_turn(
            conversation,
            request.message,
            response_text,
            agent,
        )
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04

        async def cached_event_generator():
            for chunk in iter_response_chunks(response_text):
                yield f"data: {json.dumps({'chunk': chunk, 'agent': None})}\n\n"
                await asyncio.sleep(0)
            payload = json.dumps(
                {
                    "chunk": "",
                    "agent": agent.model_dump(),
                    "done": True,
                }
            )
            yield f"data: {payload}\n\n"

        return StreamingResponse(
            cached_event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )

    try:
        conversation = conversation_store.get(request.session_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    _remember_last_specialist(conversation)

<<<<<<< HEAD
    context_fingerprint = make_context_fingerprint(
        [
            {"role": message.role, "content": message.content}
            for message in conversation.messages
        ]
=======
    context_fingerprint = _conversation_fingerprint(conversation)
    ai_service.set_session_context_fingerprint(
        request.session_id,
        context_fingerprint,
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
    )
    ai_service.set_session_context_fingerprint(
        request.session_id,
        context_fingerprint,
    )
    conversation_store.add_message(request.session_id, "user", request.message)

    async def event_generator():
        response_chunks: list[str] = []
        try:
            async for chunk, agent in ai_service.stream(
                request.message,
                request.session_id,
                context_fingerprint=context_fingerprint,
            ):
                if chunk:
                    response_chunks.append(chunk)
                    payload = json.dumps({"chunk": chunk, "agent": None})
                    yield f"data: {payload}\n\n"
                    await asyncio.sleep(0)
                else:
                    if agent and response_chunks:
                        response_text = "".join(response_chunks)
                        conversation_store.add_message(
                            request.session_id,
                            "assistant",
                            response_text,
                            agent,
                        )
                        ai_service.set_session_context_fingerprint(
                            request.session_id,
                            make_context_fingerprint(
                                [
                                    {"role": message.role, "content": message.content}
                                    for message in conversation.messages
                                ]
                                + [
                                    {"role": "user", "content": request.message},
                                    {"role": "assistant", "content": response_text},
                                ]
                            ),
                        )
                    payload = json.dumps(
                        {
                            "chunk": "",
                            "agent": agent.model_dump() if agent else None,
                            "done": True,
                        }
                    )
                    yield f"data: {payload}\n\n"
        except Exception as exc:
            logger.exception("POST /chat/stream failed")
            yield f"data: {json.dumps({'error': 'The AI service is unavailable. Please try again.', 'done': True})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/conversations", response_model=list[Conversation], tags=["Conversations"])
async def list_conversations() -> list[Conversation]:
    conversations = conversation_store.list()
    for conversation in conversations:
        _remember_last_specialist(conversation)
        ai_service.set_session_context_fingerprint(
            conversation.id,
            make_context_fingerprint(
                [
                    {"role": message.role, "content": message.content}
                    for message in conversation.messages
                ]
            ),
        )
    return conversations


@app.post(
    "/conversations",
    response_model=Conversation,
    status_code=status.HTTP_201_CREATED,
    tags=["Conversations"],
)
async def create_conversation(body: ConversationCreate) -> Conversation:
    conversation = conversation_store.create(body.title)
    ai_service.set_session_agent(conversation.id, conversation.specialist)
    ai_service.set_session_context_fingerprint(
        conversation.id,
<<<<<<< HEAD
        make_context_fingerprint([]),
=======
        _conversation_fingerprint(conversation),
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
    )
    return conversation


@app.get(
    "/conversations/{conversation_id}",
    response_model=Conversation,
    tags=["Conversations"],
)
async def get_conversation(conversation_id: str) -> Conversation:
    try:
        conversation = conversation_store.get(conversation_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    _remember_last_specialist(conversation)
    ai_service.set_session_context_fingerprint(
        conversation.id,
<<<<<<< HEAD
        make_context_fingerprint(
            [
                {"role": message.role, "content": message.content}
                for message in conversation.messages
            ]
        ),
=======
        _conversation_fingerprint(conversation),
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
    )
    return conversation


@app.patch(
    "/conversations/{conversation_id}",
    response_model=Conversation,
    tags=["Conversations"],
)
async def rename_conversation(
    conversation_id: str, body: ConversationRename
) -> Conversation:
    try:
        return conversation_store.rename(conversation_id, body.title)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc


@app.delete(
    "/conversations/{conversation_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["Conversations"],
)
async def delete_conversation(conversation_id: str) -> Response:
    try:
        conversation_store.delete(conversation_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc
    ai_service.clear_session(conversation_id)
    session_dir = _safe_session_directory(conversation_id)
    if session_dir.exists():
        shutil.rmtree(session_dir)
    try:
        from app.rag.ingest import delete_namespace

        await asyncio.to_thread(delete_namespace, conversation_id)
    except Exception:
        logger.exception(
            "Conversation deleted but Pinecone namespace cleanup failed - session_id=%s",
            conversation_id,
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
