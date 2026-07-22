"""
ai_service.py - AI Team Service
=================================

Wraps the Agno agent team for use by FastAPI.

Provides two methods:
    - chat()   -> returns (full response text, agent name)
    - stream() -> yields (chunk, agent_name) tuples for real-time streaming
"""

from typing import AsyncIterator, Tuple

from agno.run.team import RunContentEvent

from logger import get_logger
from orchestrator import create_team

logger = get_logger(__name__)


def _get_agent_from_event(event) -> str:
    """Extract the agent name from any Agno run event.

    Agno fires `RunCompletedEvent` from `agno.run.agent` (not .team) for
    each member agent that responds. We check event type by name to avoid
    import-path mismatches, then pull the agent name from available fields.
    """
    etype = type(event).__name__
    emod = getattr(type(event), "__module__", "")

    # The agent-level RunCompletedEvent carries agent_id and step_name
    if etype == "RunCompletedEvent" and "agent" in emod:
        # Try agent_name first (newer Agno versions)
        name = getattr(event, "agent_name", None)
        if name:
            return name
        # Fall back to step_name which Agno sets to the agent's name
        name = getattr(event, "step_name", None)
        if name:
            return name
        # Fall back to agent_id
        aid = getattr(event, "agent_id", None)
        if aid:
            return aid

    return ""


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

    async def chat(self, message: str) -> Tuple[str, str]:
        """Run the team and return (response_text, agent_name).

        Returns:
            Tuple of (full response text, agent name that responded).
        """
        await self.initialize()

        full_response = ""
        agent_name = "unknown"

        async for event in self.team.arun(message, stream=True):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content
            else:
                found = _get_agent_from_event(event)
                if found:
                    agent_name = found

        logger.info(
            "chat() delivered %d chars from agent=%s",
            len(full_response),
            agent_name,
        )
        return full_response or "(no response)", agent_name

    async def stream(self, message: str) -> AsyncIterator[Tuple[str, str]]:
        """Run the team and yield (chunk, agent_name) tuples.

        Content chunks are yielded with agent_name="" (not known mid-stream).
        The final sentinel tuple carries the agent name after the run completes.

        Yields:
            (text_chunk, agent_name) pairs.
        """
        await self.initialize()

        logger.info("stream() started - message length=%d", len(message))
        agent_name = "unknown"

        async for event in self.team.arun(message, stream=True):
            if isinstance(event, RunContentEvent) and event.content:
                yield event.content, ""        # agent not known yet mid-stream
            else:
                found = _get_agent_from_event(event)
                if found:
                    agent_name = found

        # Final sentinel — carries the resolved agent name
        yield "", agent_name


# Global singleton shared across all FastAPI requests.
ai_service = AIService()
