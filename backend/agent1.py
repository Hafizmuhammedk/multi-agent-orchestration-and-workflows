"""
agent1.py - Alex (Course Advisor) Agent
========================================

Creates the "Alex" agent for the Mentrex Academy multi-agent system.

Responsibilities:
    - Available courses & syllabus
    - Admissions & batch schedules
    - Certifications & learning paths
    - Career guidance & student services

Alex uses local skill files for course knowledge (agent1sk/SKILLS).

"""

import os
from dotenv import load_dotenv
from agno.agent import Agent
from agno.models.groq import Groq
from agno.skills import Skills, LocalSkills
from prompt1 import SYSTEM as ALEX_SYSTEM
from logger import get_logger

logger = get_logger(__name__)

_ = load_dotenv()

GROQ_API_KEY = os.environ['GROQ_API_KEY']
MODEL = os.environ['model']


def create_alex_agent() -> Agent:
    """Create and return the Alex (Course Advisor) agent.

    Returns:
        Agent: The configured Alex agent with course-related
               skills loaded from local skill files.
    """
    logger.info("Creating Alex (Course Advisor) agent - model=%s", MODEL)
    alex = Agent(
        name="Alex",
        role="Course Advisor - handles courses, admissions, syllabus, schedules, career guidance",
        model=Groq(id=MODEL, temperature=0.8, api_key=GROQ_API_KEY),
        instructions=ALEX_SYSTEM,
        skills=Skills(loaders=[LocalSkills("backend\agent1sk\SKILLS")]),
    )
    logger.info("Alex agent created successfully")
    return alex
