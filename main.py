"""
main.py — Mentrex Academy FastAPI Backend
==========================================

Exposes the multi-agent team as an HTTP API.

Endpoints:
    GET  /              → Health check
    POST /chat          → Send a message, get the full response back
    GET  /chat/stream   → Send a message, get real-time streaming response (SSE)

CORS is enabled for all origins so any frontend (React, Next.js, etc.)
can call this API during development.

Usage:
    uvicorn main:app --reload --port 8000

Interactive docs:
    http://localhost:8000/docs
"""

import asyncio
import json

from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from logger import get_logger
from schemas.chat import ChatRequest, ChatResponse
from services.ai_service import ai_service

logger = get_logger(__name__)

# ── App setup ────────────────────────────────────────────────────────────────

app = FastAPI(
    title="Mentrex Academy API",
    description="Multi-agent AI assistant for Mentrex Academy",
    version="1.0.0",
)

# Allow requests from any origin (update in production to your frontend URL)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Startup ──────────────────────────────────────────────────────────────────

@app.on_event("startup")
async def on_startup():
    """Pre-warm the agent team when the server starts."""
    logger.info("FastAPI starting up — pre-warming agent team...")
    await ai_service.initialize()
    logger.info("Agent team ready — server is live.")


# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/", tags=["Health"])
async def health():
    """Health check — confirms the server is running."""
    return {"status": "ok", "service": "Mentrex Academy API"}


@app.post("/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(req: ChatRequest):
    """Send a message and receive the full response.

    The team processes the message, routes it to the correct specialist,
    and returns the complete reply once it is finished.

    Use this endpoint for simple integrations where you don't need
    real-time streaming.

    Example request:
        POST /chat
        {
            "message": "What is the AI course fee?",
            "session_id": "user-123"
        }

    Example response:
        {
            "response": "The AI and ML course fee is...",
            "session_id": "user-123"
        }
    """
    logger.info("POST /chat — session=%s, msg_len=%d", req.session_id, len(req.message))
    try:
        response_text = await ai_service.chat(req.message)
        return ChatResponse(response=response_text, session_id=req.session_id)
    except Exception as e:
        logger.error("POST /chat error: %s", e, exc_info=True)
        return ChatResponse(
            response="Sorry, something went wrong. Please try again.",
            session_id=req.session_id,
        )


@app.get("/chat/stream", tags=["Chat"])
async def chat_stream(
    message: str = Query(..., description="The user's message"),
    session_id: str = Query("default", description="Session ID for conversation history"),
):
    """Send a message and receive a real-time streaming response (Server-Sent Events).

    The response is streamed token-by-token as the model generates it.
    Use this for a live typing effect in your frontend.

    How to consume from JavaScript:
        const source = new EventSource(
            `/chat/stream?message=hello&session_id=user-123`
        );
        source.onmessage = (e) => {
            const data = JSON.parse(e.data);
            if (data.done) { source.close(); return; }
            console.log(data.chunk);   // append this to the UI
        };

    Each SSE event contains:
        data: {"chunk": "<text>"}        — a piece of the response
        data: {"done": true}             — signals the stream is finished
        data: {"error": "<message>"}     — if something goes wrong
    """
    logger.info("GET /chat/stream — session=%s, msg_len=%d", session_id, len(message))

    async def event_generator():
        try:
            async for chunk in ai_service.stream(message):
                payload = json.dumps({"chunk": chunk})
                yield f"data: {payload}\n\n"
                # tiny sleep so the client receives chunks incrementally
                await asyncio.sleep(0)
        except Exception as e:
            logger.error("Streaming error: %s", e, exc_info=True)
            yield f"data: {json.dumps({'error': str(e)})}\n\n"
        finally:
            yield f"data: {json.dumps({'done': True})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",   # important for nginx proxies
        },
    )
