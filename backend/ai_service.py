"""
ai_service.py - AI Team Service
=================================

Wraps the Agno agent team for use by FastAPI.
"""

from typing import AsyncIterator

from agno.run.team import RunContentEvent

from chat_schemas import Agent
from logger import get_logger
from orchestrator import create_team

logger = get_logger(__name__)

AGENTS_BY_NAME = {
    "Alex": Agent(id="course-advisor", name="Alex", role="Course Advisor"),
    "Simon": Agent(id="financial-manager", name="Simon", role="Financial Manager"),
    "Noonu Bro": Agent(id="web-mentor", name="Noonu Bro", role="AI & Web Mentor"),
}
DEFAULT_AGENT = AGENTS_BY_NAME["Noonu Bro"]


def _get_agent_from_event(event) -> str:
    """Extract an agent name from Agno run events when available."""
    etype = type(event).__name__
    emod = getattr(type(event), "__module__", "")

    if etype == "RunCompletedEvent" and "agent" in emod:
        for attr in ("agent_name", "step_name", "agent_id"):
            name = getattr(event, attr, None)
            if name:
                return name

    for member_response in getattr(event, "member_responses", []) or []:
        name = getattr(member_response, "agent_name", None) or getattr(
            member_response, "team_name", None
        )
        if name:
            return name

    return ""


def _agent_for_name(name: str | None) -> Agent:
    return AGENTS_BY_NAME.get(name or "", DEFAULT_AGENT)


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

    async def chat(self, message: str, session_id: str) -> tuple[str, Agent]:
        """Run the team and return the full response text plus selected agent."""
        await self.initialize()

        full_response = ""
        selected_name = None

        async for event in self.team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content
            else:
                found = _get_agent_from_event(event)
                if found:
                    selected_name = found

        selected_agent = _agent_for_name(selected_name)
        logger.info(
            "chat() delivered %d chars from agent=%s",
            len(full_response),
            selected_agent.name,
        )
        return full_response or "(no response)", selected_agent

    async def stream(
        self, message: str, session_id: str
    ) -> AsyncIterator[tuple[str, Agent | None]]:
        """Run the team and yield content chunks, then a final selected agent."""
        await self.initialize()

        logger.info("stream() started - message length=%d", len(message))
        selected_name = None

        async for event in self.team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                yield event.content, None
            else:
                found = _get_agent_from_event(event)
                if found:
                    selected_name = found

        yield "", _agent_for_name(selected_name)


# Global singleton shared across all FastAPI requests.
ai_service = AIService()
