"""
agent1.py - Alex (Course Advisor) Agent
========================================

Creates the "Alex" agent for the Mentrex Academy multi-agent system.

Responsibilities:
    - Available courses & syllabus
    - Admissions & batch schedules
    - Certifications & learning paths
    - Career guidance & student services

Alex uses course_tool functions to retrieve course knowledge.
These tools work reliably in both standalone and Agno Team route mode.
"""

import os
from dotenv import load_dotenv
from agno.agent import Agent
from agno.db.sqlite import SqliteDb
from agno.models.groq import Groq
from app.core.logger import get_logger
from app.core.paths import AGENT_DB_PATH
from app.prompts.alex import SYSTEM as ALEX_SYSTEM
from app.tools.course_tool import (
    get_all_courses,
    get_ai_data_science_info,
    get_ai_machine_learning_info,
    get_web_development_info,
)

logger = get_logger(__name__)

_ = load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
MODEL = os.getenv("model", "llama-3.3-70b-versatile")


def create_alex_agent(session_id: str = "shared_chat_history") -> Agent:
    """Create and return the Alex (Course Advisor) agent.

    Returns:
        Agent: The configured Alex agent with course knowledge tools attached.
    """
    logger.info("Creating Alex (Course Advisor) agent - model=%s", MODEL)
    AGENT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db = SqliteDb(db_file=str(AGENT_DB_PATH))

    alex = Agent(
        name="Alex",
        role="Course Advisor - handles courses, admissions, syllabus, schedules, career guidance",
        model=Groq(id=MODEL, temperature=0.8, api_key=GROQ_API_KEY),
        instructions=ALEX_SYSTEM,
        tools=[
            get_all_courses,
            get_ai_data_science_info,
            get_ai_machine_learning_info,
            get_web_development_info,
        ],
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    logger.info("Alex agent created successfully")
    return alex
