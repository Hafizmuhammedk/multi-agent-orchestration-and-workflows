"""
agent2.py - Simon (Financial Manager) Agent
============================================

Creates the "Simon" agent for the Mentrex Academy multi-agent system.

Responsibilities:
    - Course fees and pricing lookups (via ``lookup_fee_tool``)
    - EMI / installment calculations
    - Discount and scholarship info
    - Refund policy guidance

Dependencies:
    - ``fees_tool.lookup_fee`` - SQLite-backed fee lookup.
    - ``prompt2.SYSTEM`` - Simon's full system prompt.
"""

import os
from pathlib import Path

from agno.agent import Agent
from agno.db.sqlite import SqliteDb
from agno.models.groq import Groq
from dotenv import load_dotenv

from agno.tools.google.gmail import GmailTools
from fees_tool import lookup_fee
from logger import get_logger
from prompt2 import SYSTEM as SIMON_SYSTEM

logger = get_logger(__name__)

_ = load_dotenv()

GROQ_API_KEY = os.environ["GROQ_API_KEY"]
MODEL = os.environ["model"]


def create_simon_agent(session_id: str = "shared_chat_history") -> Agent:
    """Create and return the Simon (Financial Manager) agent.

    Args:
        session_id: Session ID for conversation history.

    Returns:
        Agent: The configured Simon agent with fee-lookup tool attached.
    """

    def lookup_fee_tool(course_name: str) -> str:
        """Look up the official fee and duration for a Mentrex Academy course.

        Always call this before answering any fee/duration question.
        Pass the course name as mentioned by the user
        (e.g. 'AI and ML', 'web development').
        """
        logger.info("Fee lookup requested - course_name=%r", course_name)
        result = lookup_fee(course_name)
        logger.debug("Fee lookup result - %s", result)
        return result

    logger.info(
        "Creating Simon (Financial Manager) agent - model=%s, session_id=%s",
        MODEL,
        session_id,
    )
    # Absolute path so db is always in backend/tmp/ regardless of run directory
    db_path = str(Path(__file__).parent / "tmp" / "agent.db")
    db = SqliteDb(db_file=db_path)

    gmail_tool = GmailTools(
        credentials_path= 'credentials.json',
        token_path='token.json',
        send_email=True,
    )

    simon = Agent(
        name="Simon",
        role="Financial Manager - handles fees, EMI, payment plans, discounts, refund policy",
        model=Groq(id=MODEL, temperature=0.8, api_key=GROQ_API_KEY),
        instructions=SIMON_SYSTEM,
        tools=[lookup_fee_tool,gmail_tool],
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    logger.info("Simon agent created successfully")
    return simon
