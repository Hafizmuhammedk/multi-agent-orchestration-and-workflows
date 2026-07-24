"""
agent3.py - Ethan (AI & Web Mentor) Agent
==============================================

Creates the "Ethan" mentor agent for the Mentrex Academy
multi-agent system.

Responsibilities:
    - Teaching AI, ML, Data Science, Web Development concepts
    - Code review & debugging assistance
    - Project guidance & interview preparation
    - Learning roadmaps

Ethan answers from his own training knowledge — no external tools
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
    """Create and return the Ethan (Mentor) agent.

    Args:
        session_id: The session identifier for conversation history.

    Returns:
        Agent: The configured Ethan mentor agent.
    """
    logger.info(
        "Creating Ethan (Mentor) agent - model=%s, session_id=%s",
        os.getenv("model"),
        session_id,
    )
    # Absolute path so db is always in backend/tmp/ regardless of run directory
    db_path = str(Path(__file__).parent / "tmp" / "agent.db")
    db = SqliteDb(db_file=db_path)

    mentor_agent = Agent(
        name="Ethan",
        model=Groq(
            id=os.getenv("model"),
            api_key=os.getenv("GROQ_API_KEY"),
        ),
        instructions=SYSTEM,
        # No tools needed — Ethan answers from his own training knowledge
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    logger.info("Ethan agent created successfully")
    return mentor_agent
