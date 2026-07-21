"""
FastAPI backend for the Mentrex Academy multi-agent assistant.

Run locally:
    uvicorn main:app --reload --port 8000

Docs:
    http://localhost:8000/docs
"""

import asyncio
import json

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from ai_service import ai_service
from chat_schemas import ChatRequest, ChatResponse
from logger import get_logger

logger = get_logger(__name__)

app = FastAPI(
    title="Mentrex Academy API",
    description="HTTP API for the Mentrex Academy AI assistant.",
    version="1.0.0",
)

# Development CORS. In production, replace "*" with your frontend URL.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup() -> None:
    """Build the agent team once when the API starts."""
    logger.info("Starting FastAPI app and initializing AI service")
    await ai_service.initialize()
    logger.info("FastAPI app ready")


@app.get("/", tags=["Health"])
async def health() -> dict[str, str]:
    """Simple health check for browsers, curl, and load balancers."""
    return {
        "status": "ok",
        "service": "Mentrex Academy API",
    }


@app.post("/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(request: ChatRequest) -> ChatResponse:
    """Send one message and receive the complete assistant response."""
    logger.info(
        "POST /chat session_id=%s message_length=%d",
        request.session_id,
        len(request.message),
    )

    try:
        response_text = await ai_service.chat(request.message)
    except Exception:
        logger.exception("POST /chat failed")
        response_text = "Sorry, something went wrong. Please try again."

    return ChatResponse(
        response=response_text,
        session_id=request.session_id,
    )


@app.post("/chat/stream", tags=["Chat"])
async def chat_stream(request: ChatRequest) -> StreamingResponse:
    """Stream the assistant response using JSON request body input."""
    logger.info(
        "POST /chat/stream session_id=%s message_length=%d",
        request.session_id,
        len(request.message),
    )

    async def event_generator():
        try:
            async for chunk in ai_service.stream(request.message):
                yield f"data: {json.dumps({'chunk': chunk})}\n\n"
                await asyncio.sleep(0)
        except Exception as exc:
            logger.exception("POST /chat/stream failed")
            yield f"data: {json.dumps({'error': str(exc)})}\n\n"
        finally:
            yield f"data: {json.dumps({'done': True})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
