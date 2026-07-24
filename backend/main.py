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
import sys

# Ensure imports resolve when uvicorn is run from the project root.
sys.path.insert(0, os.path.dirname(__file__))

from fastapi import FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

from ai_service import ai_service
from chat_schemas import (
    ChatRequest,
    ChatResponse,
    Conversation,
    ConversationCreate,
    ConversationRename,
)
from conversation_store import conversation_store
from logger import get_logger
from routes.upload import UPLOAD_ROOT, router as upload_router

logger = get_logger(__name__)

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
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_ROOT.mkdir(parents=True, exist_ok=True)
app.mount("/uploads/files", StaticFiles(directory=UPLOAD_ROOT), name="uploads")
app.include_router(upload_router)


@app.on_event("startup")
async def startup() -> None:
    """Build the agent team once when the API starts."""
    logger.info("Starting FastAPI app and initializing AI service")
    await ai_service.initialize()
    logger.info("FastAPI app ready")


@app.get("/", tags=["Health"])
async def health() -> dict:
    """Simple health check."""
    return {"status": "ok", "service": "Mentrex Academy API"}


@app.post("/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(request: ChatRequest) -> ChatResponse:
    """Send one message and receive the complete assistant response."""
    logger.info(
        "POST /chat session_id=%s message_length=%d",
        request.session_id,
        len(request.message),
    )

    try:
        conversation_store.get(request.session_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    conversation_store.add_message(request.session_id, "user", request.message)
    try:
        response_text, agent = await ai_service.chat(
            request.message, request.session_id
        )
        assistant_message = conversation_store.add_message(
            request.session_id, "assistant", response_text, agent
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

    async def event_generator():
        try:
            async for chunk, agent in ai_service.stream(
                request.message, request.session_id
            ):
                if chunk:
                    payload = json.dumps({"chunk": chunk, "agent": None})
                    yield f"data: {payload}\n\n"
                    await asyncio.sleep(0)
                else:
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
    return conversation_store.list()


@app.post(
    "/conversations",
    response_model=Conversation,
    status_code=status.HTTP_201_CREATED,
    tags=["Conversations"],
)
async def create_conversation(body: ConversationCreate) -> Conversation:
    return conversation_store.create(body.title)


@app.get(
    "/conversations/{conversation_id}",
    response_model=Conversation,
    tags=["Conversations"],
)
async def get_conversation(conversation_id: str) -> Conversation:
    try:
        return conversation_store.get(conversation_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc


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
