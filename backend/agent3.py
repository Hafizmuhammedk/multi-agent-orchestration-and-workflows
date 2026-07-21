"""
agent3.py - Noonu Bro (AI & Web Mentor) Agent
==============================================

Creates the "Noonu Bro" mentor agent for the Mentrex Academy
multi-agent system.

Responsibilities:
    - Teaching AI, ML, Data Science, Web Development concepts
    - Code review & debugging assistance
    - Project guidance & interview preparation
    - Learning roadmaps

Noonu Bro answers from his own training knowledge — no external tools
needed. He is a professional teacher who can explain any topic in his
domain without needing to look it up.
"""

import os
from pathlib import Path

from agno.agent import Agent
from agno.models.groq import Groq
from agno.db.sqlite import SqliteDb

from dotenv import load_dotenv
from prompt3 import SYSTEM
from logger import get_logger

logger = get_logger(__name__)

load_dotenv()


def create_mentor_agent(session_id: str = "shared_chat_history") -> Agent:
    """Create and return the Noonu Bro (Mentor) agent.

    Args:
        session_id: The session identifier for conversation history.

    Returns:
        Agent: The configured Noonu Bro mentor agent.
    """
    logger.info(
        "Creating Noonu Bro (Mentor) agent - model=%s, session_id=%s",
        os.getenv("model"),
        session_id,
    )
    # Absolute path so db is always in backend/tmp/ regardless of run directory
    db_path = str(Path(__file__).parent / "tmp" / "agent.db")
    db = SqliteDb(db_file=db_path)

    mentor_agent = Agent(
        name="Noonu Bro",
        model=Groq(
            id=os.getenv("model"),
            api_key=os.getenv("GROQ_API_KEY"),
        ),
        instructions=SYSTEM,
        # No tools needed — Noonu Bro answers from his own training knowledge
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    logger.info("Noonu Bro agent created successfully")
    return mentor_agent
