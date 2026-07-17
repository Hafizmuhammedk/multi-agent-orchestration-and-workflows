import os

from agno.agent import Agent
# from agno.models.google import Gemini
from agno.models.groq import Groq
from agno.skills import Skills, LocalSkills
from agno.db.sqlite import SqliteDb

from dotenv import load_dotenv
from prompt3 import SYSTEM

load_dotenv()


def create_mentor_agent(session_id: str = "shared_chat_history"):
    db = SqliteDb(db_file="tmp/agent.db")

    mentor_agent = Agent(
        name="Noonu Bro",
        model=Groq(
            id=os.getenv("model"),
            api_key=os.getenv("GROQ_API_KEY"),
        ),
        instructions=SYSTEM,
        skills=Skills(loaders=[LocalSkills("agent3sk/skills")]),
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    return mentor_agent
