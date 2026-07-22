from typing import AsyncIterator
from agno.run.team import RunContentEvent
from chat_schemas import Agent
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

    async def chat(self, message: str, session_id: str) -> tuple[str, Agent]:
        """Run the team and return the full response text.

        Args:
            message: The user's message.

        Returns:
            The agent's full response as a plain string.
        """
        await self.initialize()

        full_response = ""
        selected_name = None
        async for event in self.team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content

            # Route-mode completion events carry the selected member response.
            for member_response in getattr(event, "member_responses", []) or []:
                selected_name = (
                    getattr(member_response, "agent_name", None)
                    or getattr(member_response, "team_name", None)
                    or selected_name
                )

        logger.info("chat() delivered %d chars", len(full_response))
        agents = {
            "Alex": Agent(id="course-advisor", name="Alex", role="Course Advisor"),
            "Simon": Agent(id="financial-manager", name="Simon", role="Financial Manager"),
            "Noonu Bro": Agent(id="web-mentor", name="Noonu Bro", role="AI & Web Mentor"),
        }
        selected_agent = agents.get(selected_name, agents["Noonu Bro"])
        return full_response or "(no response)", selected_agent

    async def stream(self, message: str, session_id: str) -> AsyncIterator[str]:
        """Run the team and yield response text chunk by chunk.

        Args:
            message: The user's message.

        Yields:
            Text chunks as they arrive from the model.
        """
        await self.initialize()

        logger.info("stream() started - message length=%d", len(message))
        async for event in self.team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                yield event.content


# Global singleton shared across all FastAPI requests.
ai_service = AIService()
