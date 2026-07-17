import os
import asyncio

from dotenv import load_dotenv

from agno.team import Team
from agno.models.groq import Groq
from agno.db.sqlite import SqliteDb

from agent1 import create_alex_agent
from agent2 import create_simon_agent
from agent3 import create_mentor_agent

from mcp_notion import get_notion_mcp
from team import SYSTEM as TEAM_SYSTEM

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
MODEL = os.getenv("model")

DB = SqliteDb(db_file="tmp/agent.db")
SESSION_ID = "shared_chat_history"


async def create_team(notion_tools) -> Team:
    """
    Creates and returns the Mentrex Academy multi-agent team.

    Members:
    - Simon (Financial Manager)
    - Alex (Course Advisor)
    - Noonu Bro (AI & Web Mentor)
    """

    simon = create_simon_agent(notion_tools)
    alex = create_alex_agent()
    mentor = create_mentor_agent()

    team = Team(
        model=Groq(
            id=MODEL,
            api_key=GROQ_API_KEY,
            temperature=0.7,
        ),
        members=[
            simon,
            alex,
            mentor,
        ],
        mode="route",
        instructions=TEAM_SYSTEM,
        db=DB,
        session_id=SESSION_ID,
        add_history_to_context=True,
        show_members_responses=True,
    )

    return team


async def main():
    """Terminal-based chat loop for the Mentrex Academy orchestrator."""

    print("\n" + "=" * 60)
    print("  Mentrex Academy — Multi-Agent Assistant")
    print("=" * 60)
    print("  Type your message and press Enter to chat.")
    print("  Type 'exit' or 'quit' to end the session.")
    print("=" * 60 + "\n")

    async with get_notion_mcp() as notion_tools:
        team = await create_team(notion_tools)

        while True:
            try:
                user_input = input("You: ").strip()
            except (EOFError, KeyboardInterrupt):
                print("\n\nGoodbye!")
                break

            if not user_input:
                continue

            if user_input.lower() in ("exit", "quit"):
                print("\nGoodbye! 👋")
                break

            try:
                response = await team.arun(user_input)

                if response and response.content:
                    print(f"\nAssistant: {response.content}\n")
                else:
                    print("\nAssistant: (no response)\n")

            except Exception as e:
                print(f"\n[Error] {e}\n")


if __name__ == "__main__":
    asyncio.run(main())