"""
services/ai_service.py — AI Team Service
=========================================

Wraps the Agno agent team for use by FastAPI.

Provides two methods:
    - chat()    → returns the full response as a string (for POST /chat)
    - stream()  → yields response text chunks (for GET /chat/stream)
"""

from typing import AsyncIterator
from agno.run.team import RunContentEvent
from logger import get_logger
from orchestrator import create_team
logger = get_logger(__name__)


class AIService:
    """Singleton wrapper around the Agno agent team."""

    def __init__(self):
        self.team = None

    async def initialize(self):
        """Build the team on first use (lazy initialization)."""
        if self.team is None:
            logger.info("Building agent team for AIService")
            self.team = await create_team()
            logger.info("Agent team ready")

    async def chat(self, message: str) -> str:
        """Run the team and return the full response text.

        Args:
            message: The user's message.

        Returns:
            The agent's full response as a plain string.
        """
        await self.initialize()

        full_response = ""
        async for event in self.team.arun(message, stream=True):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content

        logger.info("chat() delivered %d chars", len(full_response))
        return full_response or "(no response)"

    async def stream(self, message: str) -> AsyncIterator[str]:
        """Run the team and yield response text chunk by chunk.

        Args:
            message: The user's message.

        Yields:
            Text chunks as they arrive from the model.
        """
        await self.initialize()

        logger.info("stream() started — message length=%d", len(message))
        async for event in self.team.arun(message, stream=True):
            if isinstance(event, RunContentEvent) and event.content:
                yield event.content


# Global singleton — shared across all FastAPI requests
ai_service = AIService()