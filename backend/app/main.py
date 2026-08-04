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
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app.core.logger import get_logger
from app.core.paths import RAG_UPLOAD_DIR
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
UPLOAD_DIR = RAG_UPLOAD_DIR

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

@app.on_event("startup")
async def startup() -> None:
    """Connect shared services and build the default session specialists."""
    logger.info("Starting FastAPI app and initializing AI service")
    redis_service.connect()
    await ai_service.initialize()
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
    safe_session = re.sub(r"[^A-Za-z0-9._-]+", "_", session_id).strip("._") or "default"
    session_dir = UPLOAD_DIR / safe_session
    session_dir.mkdir(parents=True, exist_ok=True)
    target_path = session_dir / safe_name

    try:
        with target_path.open("wb") as target:
            while chunk := await file.read(1024 * 1024):
                target.write(chunk)

        from app.rag.ingest import ingest_pdf

        result = ingest_pdf(str(target_path), namespace=session_id)
    except Exception as exc:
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
        from app.rag.inference import ask_question

        answer = ask_question(
            request.question,
            namespace=request.session_id,
            k=request.k,
        )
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
        assistant_message = Message(
            id=str(uuid4()),
            role="assistant",
            content=response_text,
            timestamp=datetime.now(timezone.utc).isoformat(),
            agent=agent,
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

    context_fingerprint = make_context_fingerprint(
        [
            {"role": message.role, "content": message.content}
            for message in conversation.messages
        ]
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

    context_fingerprint = make_context_fingerprint(
        [
            {"role": message.role, "content": message.content}
            for message in conversation.messages
        ]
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
            yield f"data: {json.dumps({'error': str(exc), 'done': True})}\n\n"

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
        make_context_fingerprint([]),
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
        make_context_fingerprint(
            [
                {"role": message.role, "content": message.content}
                for message in conversation.messages
            ]
        ),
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
    return Response(status_code=status.HTTP_204_NO_CONTENT)
