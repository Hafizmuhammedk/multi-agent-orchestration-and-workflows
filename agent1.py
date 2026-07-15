import os
from dotenv import load_dotenv
from agno.agent import Agent
from agno.models.groq import Groq
from agno.skills import Skills, LocalSkills
from prompt1 import SYSTEM as ALEX_SYSTEM

_ = load_dotenv()

GROQ_API_KEY = os.environ['GROQ_API_KEY']
MODEL = os.environ['model']


def create_alex_agent():
    alex = Agent(
        name="Alex",
        role="Course Advisor — handles courses, admissions, syllabus, schedules, career guidance",
        model=Groq(id=MODEL, temperature=0.8, api_key=GROQ_API_KEY),
        instructions=ALEX_SYSTEM,
        skills=Skills(loaders=[LocalSkills(r"C:\customer-content-sales-agents\agent1sk\SKILLS")]),
    )
    return alex