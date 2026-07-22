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
import sys
import os

# Ensure imports resolve when uvicorn is run from the project root
sys.path.insert(0, os.path.dirname(__file__))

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

# Development CORS — replace "*" with your frontend URL in production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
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
async def health() -> dict:
    """Simple health check."""
    return {"status": "ok", "service": "Mentrex Academy API"}


@app.post("/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(request: ChatRequest) -> ChatResponse:
    """Send one message and receive the complete assistant response.

    Response includes:
    - `response`   — the full assistant reply
    - `agent`      — which specialist responded (Alex, Simon, Noonu Bro)
    - `session_id` — echoed back from the request
    """
    logger.info(
        "POST /chat session_id=%s message_length=%d",
        request.session_id,
        len(request.message),
    )

    try:
        response_text, agent_name = await ai_service.chat(request.message)
    except Exception:
        logger.exception("POST /chat failed")
        response_text, agent_name = "Sorry, something went wrong. Please try again.", "unknown"

    logger.info("POST /chat agent=%s", agent_name)

    return ChatResponse(
        response=response_text,
        session_id=request.session_id,
        agent=agent_name,
    )


@app.post("/chat/stream", tags=["Chat"])
async def chat_stream(request: ChatRequest) -> StreamingResponse:
    """Stream the assistant response as Server-Sent Events.

    Each SSE event is a JSON object:
    - Content chunk:  `{"chunk": "...", "agent": ""}`
    - Final event:    `{"chunk": "", "agent": "Alex", "done": true}`
    - Error event:    `{"error": "...", "done": true}`

    The `agent` field is set on the final event — use it to display
    which specialist is responding.

    Example JS usage:
        const res = await fetch('/chat/stream', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({message: 'hi', session_id: 'u1'})
        });
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        while (true) {
            const {done, value} = await reader.read();
            if (done) break;
            const lines = decoder.decode(value).split('\\n');
            for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const data = JSON.parse(line.slice(6));
                if (data.done) console.log('Agent:', data.agent);
                else process.stdout.write(data.chunk);
            }
        }
    """
    logger.info(
        "POST /chat/stream session_id=%s message_length=%d",
        request.session_id,
        len(request.message),
    )

    async def event_generator():
        try:
            async for chunk, agent_name in ai_service.stream(request.message):
                if chunk:
                    # Mid-stream content chunk
                    payload = json.dumps({"chunk": chunk, "agent": agent_name})
                    yield f"data: {payload}\n\n"
                    await asyncio.sleep(0)
                else:
                    # Final sentinel — carries the agent name
                    payload = json.dumps({"chunk": "", "agent": agent_name, "done": True})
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
