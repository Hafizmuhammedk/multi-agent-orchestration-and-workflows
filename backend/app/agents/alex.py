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
from agno.models.groq import Groq
from app.core.database import get_agent_database
from app.core.logger import get_logger
from app.core.model_settings import get_groq_request_params, get_model_name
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
MODEL = get_model_name("alex")
try:
    MODEL_TIMEOUT_SECONDS = max(5, int(os.getenv("MODEL_TIMEOUT_SECONDS", "60")))
except ValueError:
    MODEL_TIMEOUT_SECONDS = 60


def create_alex_agent(session_id: str = "shared_chat_history") -> Agent:
    """Create and return the Alex (Course Advisor) agent.

    Returns:
        Agent: The configured Alex agent with course knowledge tools attached.
    """
    logger.info("Creating Alex (Course Advisor) agent - model=%s", MODEL)
    db = get_agent_database()

    alex = Agent(
        name="Alex",
        role="Course Advisor - handles courses, admissions, syllabus, schedules, career guidance",
        model=Groq(
            id=MODEL,
            temperature=0.8,
            api_key=GROQ_API_KEY,
            timeout=MODEL_TIMEOUT_SECONDS,
            max_retries=2,
            request_params=get_groq_request_params(MODEL),
        ),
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
