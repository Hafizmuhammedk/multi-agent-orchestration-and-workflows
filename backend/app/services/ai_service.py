"""
ai_service.py - AI Team Service
=================================

Wraps the Agno agent team for use by FastAPI.
"""

from typing import AsyncIterator

from agno.run.team import RunContentEvent

from app.core.events import get_agent_from_event
from app.core.logger import get_logger
from app.orchestrator import create_team
from app.schemas.chat import Agent
from app.tools.simon_fee_guard import (
    direct_airtable_fee_response,
    guard_financial_response,
)

logger = get_logger(__name__)

AGENTS_BY_NAME = {
    "Alex": Agent(id="course-advisor", name="Alex", role="Course Advisor"),
    "Simon": Agent(id="financial-manager", name="Simon", role="Financial Manager"),
    "Ethan": Agent(id="web-mentor", name="Ethan", role="PDF RAG Agent"),
}
DEFAULT_AGENT = AGENTS_BY_NAME["Ethan"]


def _agent_for_name(name: str | None) -> Agent:
    return AGENTS_BY_NAME.get(name or "", DEFAULT_AGENT)


class AIService:
    """Singleton wrapper around the Agno agent team."""

    def __init__(self):
        self.teams = {}

    async def initialize(self, session_id: str = "default"):
        """Build a session-scoped team on first use (lazy initialization)."""
        if session_id not in self.teams:
            logger.info("Building agent team for AIService - session_id=%s", session_id)
            self.teams[session_id] = await create_team(session_id=session_id)
            logger.info("Agent team ready - session_id=%s", session_id)

    async def _get_team(self, session_id: str):
        await self.initialize(session_id=session_id)
        return self.teams[session_id]

    async def chat(self, message: str, session_id: str) -> tuple[str, Agent]:
        """Run the team and return the full response text plus selected agent."""
        direct_fee_response = direct_airtable_fee_response(message)
        if direct_fee_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            logger.info(
                "chat() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            return direct_fee_response, selected_agent

        team = await self._get_team(session_id)

        full_response = ""
        selected_name = None

        async for event in team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content
            else:
                found = get_agent_from_event(event)
                if found:
                    selected_name = found

        selected_agent = _agent_for_name(selected_name)
        full_response, guarded = guard_financial_response(message, full_response)
        if guarded:
            selected_agent = AGENTS_BY_NAME["Simon"]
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
        direct_fee_response = direct_airtable_fee_response(message)
        if direct_fee_response:
            logger.info(
                "stream() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            yield direct_fee_response, None
            yield "", AGENTS_BY_NAME["Simon"]
            return

        team = await self._get_team(session_id)

        logger.info("stream() started - message length=%d", len(message))
        selected_name = None

        full_response = ""

        async for event in team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content
            else:
                found = get_agent_from_event(event)
                if found:
                    selected_name = found

        selected_agent = _agent_for_name(selected_name)
        full_response, guarded = guard_financial_response(message, full_response)
        if guarded:
            selected_agent = AGENTS_BY_NAME["Simon"]

        if full_response:
            yield full_response, None
        yield "", selected_agent


# Global singleton shared across all FastAPI requests.
ai_service = AIService()
