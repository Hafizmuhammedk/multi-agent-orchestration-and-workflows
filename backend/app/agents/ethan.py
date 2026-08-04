"""
agent3.py - Ethan (PDF RAG Agent)
=================================

Creates the "Ethan" PDF RAG agent for the Mentrex Academy
multi-agent system.
"""

import os

from agno.agent import Agent
from agno.db.sqlite import SqliteDb
from agno.models.groq import Groq
from dotenv import load_dotenv

from app.core.logger import get_logger
from app.core.paths import AGENT_DB_PATH
from app.prompts.ethan import SYSTEM

logger = get_logger(__name__)

load_dotenv()

MODEL = os.getenv("model", "llama-3.3-70b-versatile")


def create_mentor_agent(session_id: str = "shared_chat_history") -> Agent:
    """Create and return the Ethan PDF RAG agent."""

    def answer_uploaded_pdf_question(question: str) -> str:
        """Answer a question using only PDFs uploaded to this conversation.

        Always call this before answering questions about a PDF, document,
        attachment, uploaded file, curriculum, policy, or other file content.
        If the answer is not present in the uploaded PDF context, return
        "I don't know."
        """
        logger.info(
            "Ethan PDF RAG lookup requested - session_id=%s, question_length=%d",
            session_id,
            len(question),
        )
        try:
            from app.rag.inference import ask_question

            return ask_question(question, namespace=session_id)
        except Exception as exc:
            logger.exception("Ethan PDF RAG lookup failed")
            return (
                "I don't know. I could not access the uploaded PDF knowledge base "
                f"for this conversation: {exc}"
            )

    logger.info(
        "Creating Ethan (PDF RAG Agent) - model=%s, session_id=%s",
        MODEL,
        session_id,
    )
    AGENT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = SqliteDb(db_file=str(AGENT_DB_PATH))

    mentor_agent = Agent(
        name="Ethan",
        role="PDF RAG Agent - answers questions only from uploaded PDFs",
        model=Groq(
            id=MODEL,
            api_key=os.getenv("GROQ_API_KEY"),
        ),
        instructions=SYSTEM,
        tools=[answer_uploaded_pdf_question],
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    logger.info("Ethan PDF RAG agent created successfully")
    return mentor_agent
