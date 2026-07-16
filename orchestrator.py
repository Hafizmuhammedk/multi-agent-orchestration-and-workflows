import asyncio
import os
from dotenv import load_dotenv
from agno.team import Team
from agno.models.groq import Groq
from agno.db.sqlite import SqliteDb

from agent2 import create_simon_agent
from agent1 import create_alex_agent
from mcp_notion import get_notion_mcp
from team import SYSTEM as TEAM_SYSTEM

_ = load_dotenv()

GROQ_API_KEY = os.environ['GROQ_API_KEY']
MODEL = os.environ['model']

db = SqliteDb(db_file="tmp/agent.db")
SESSION_ID = "shared_chat_history"


async def main():
    async with get_notion_mcp() as notion_tools:

        simon = create_simon_agent(notion_tools)   
        alex = create_alex_agent()

        team = Team(
        model=Groq(id=MODEL, temperature=0.7, api_key=GROQ_API_KEY),
        members=[simon, alex],
        mode="route",
        db=db,
        session_id=SESSION_ID,
        instructions=TEAM_SYSTEM,
        add_history_to_context=True,
        add_team_history_to_members=True,   # <-- NEW: gives Simon/Alex real memory of prior turns
        num_team_history_runs=6,            # <-- how many past turns members can see
        share_member_interactions=True,     # <-- lets Alex/Simon see each other's replies during handoff
        show_members_responses=True,
    )

        # print("Chat ready. Type 'quit' or 'exit' to stop.\n")

        while True:
            user_prompt = input("You: ")
            if user_prompt.lower() in ["quit", "exit"]:
                print("\nThank you for reaching out to Mentrex Academy. Have a great day! Goodbye.")
                break
            if not user_prompt.strip():
                continue

            try:
                await team.aprint_response(user_prompt)
            except Exception as e:
                if "503" in str(e).upper():
                    print(team.instructions)
            print()


if __name__ == "__main__":
    asyncio.run(main())