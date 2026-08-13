"""
agent3.py - Ethan (PDF RAG Agent)
=================================

Creates the "Ethan" PDF RAG agent for the Mentrex Academy
multi-agent system.
"""

import os

from agno.agent import Agent
from agno.models.groq import Groq
from dotenv import load_dotenv

from app.core.database import get_agent_database
from app.core.logger import get_logger
from app.core.model_settings import get_groq_request_params, get_model_name
from app.prompts.ethan import SYSTEM

logger = get_logger(__name__)

load_dotenv()

MODEL = get_model_name("ethan")
try:
    MODEL_TIMEOUT_SECONDS = max(5, int(os.getenv("MODEL_TIMEOUT_SECONDS", "60")))
except ValueError:
    MODEL_TIMEOUT_SECONDS = 60


def create_mentor_agent(session_id: str = "shared_chat_history") -> Agent:
    """Create and return the Ethan PDF RAG agent."""

    def search_document(question: str) -> str:
        """Search the current conversation's uploaded PDF for one question."""
        logger.info(
            "Ethan PDF RAG lookup requested - session_id=%s, question_length=%d",
            session_id,
            len(question),
        )
        try:
            from app.rag.inference import ask_question

            return ask_question(question, namespace=session_id)
        except Exception:
            logger.exception("Ethan PDF RAG lookup failed")
            return (
                "I don't know from the uploaded document. Please make sure a PDF "
                "has been uploaded for this conversation and try again."
            )

    logger.info(
        "Creating Ethan (PDF RAG Agent) - model=%s, session_id=%s",
        MODEL,
        session_id,
    )
    db = get_agent_database()

    mentor_agent = Agent(
        name="Ethan",
        role="PDF RAG Agent - answers questions only from uploaded PDFs",
        model=Groq(
            id=MODEL,
            api_key=os.getenv("GROQ_API_KEY"),
            timeout=MODEL_TIMEOUT_SECONDS,
            max_retries=2,
            request_params=get_groq_request_params(MODEL),
        ),
        instructions=SYSTEM,
        tools=[search_document],
        tool_call_limit=1,
        retries=2,
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    logger.info("Ethan PDF RAG agent created successfully")
    return mentor_agent
