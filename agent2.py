

import os
from dotenv import load_dotenv
from agno.agent import Agent
from agno.models.groq import Groq
from prompt2 import SYSTEM as SIMON_SYSTEM
from notion_contact_tool import submit_contact_request
from fees_tool import lookup_fee

_= load_dotenv()

GROQ_API_KEY = os.environ['GROQ_API_KEY']
MODEL = os.environ['model']


def create_simon_agent(notion_tools):

    async def submit_contact_request_tool(name: str, phone: str, email: str, reason: str):
        """Submit a collected contact request (name, phone, email, reason) for follow-up."""
        try:
            result = await submit_contact_request(notion_tools, name, phone, email, reason)
            return "FAILED" if '"object":"error"' in str(result) else "SUCCESS"
        except Exception as e:
            print(f"[internal] submission error: {e}")
            return "FAILED"

    def lookup_fee_tool(course_name: str) -> str:
        """Look up the official fee and duration for a Mentrex Academy course.
        Always call this before answering any fee/duration question.
        Pass the course name as mentioned by the user (e.g. 'AI and ML', 'web development')."""
        return lookup_fee(course_name)

    simon = Agent(
        name="Simon",
        role="Financial Manager — handles fees, EMI, payment plans, discounts, refund policy",
        model=Groq(id=MODEL, temperature=0.8, api_key=GROQ_API_KEY),
        instructions=SIMON_SYSTEM,
        tools=[lookup_fee_tool, submit_contact_request_tool],
    )
    return simon