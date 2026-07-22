"""
chat_schemas.py - Pydantic Models for the Chat API
====================================================
"""

from pydantic import BaseModel


class ChatRequest(BaseModel):
    """Body for POST /chat and POST /chat/stream."""
    message: str
    session_id: str = "default"


class ChatResponse(BaseModel):
    """Response from POST /chat."""
    response: str
    session_id: str
    agent: str = "unknown"  # Name of the agent that responded (Alex, Simon, Noonu Bro)