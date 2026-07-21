"""
schemas/chat.py — Pydantic Models for the Chat API
====================================================

Request/response models used by FastAPI endpoints.
"""

from pydantic import BaseModel


class ChatRequest(BaseModel):
    """Body for POST /chat."""
    message: str
    session_id: str = "default"  # optional: pass a custom session per user


class ChatResponse(BaseModel):
    """Response from POST /chat."""
    response: str
    session_id: str