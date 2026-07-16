# import asyncio
# import os
# from dotenv import load_dotenv
# from agno.team import Team
# from agno.models.groq import Groq
# from agno.db.sqlite import SqliteDb

# from agent2 import create_simon_agent
# from agent1 import create_alex_agent
# from mcp_notion import get_notion_mcp
# from agent3 import create_mentor_agent
# from team import SYSTEM as TEAM_SYSTEM

# _ = load_dotenv()

# GROQ_API_KEY = os.environ['GROQ_API_KEY']
# MODEL = os.environ['model']

# db = SqliteDb(db_file="tmp/agent.db")
# SESSION_ID = "shared_chat_history"


# async def main():
#     async with get_notion_mcp() as notion_tools:

#         simon = create_simon_agent(notion_tools)   
#         alex = create_alex_agent()
#         mentor = create_mentor_agent()

#         team = Team(
#             model=Groq(id=MODEL, temperature=0.7, api_key=GROQ_API_KEY),
#             members=[
#                         simon,
#                         alex,
#                         mentor,
#                     ],
#             mode="route",
#             db=db,
#             session_id=SESSION_ID,
#             instructions= TEAM_SYSTEM,
#             add_history_to_context=True,
#             show_members_responses=True,
#         )

#         # print("Chat ready. Type 'quit' or 'exit' to stop.\n")

#         while True:
#             user_prompt = input("You: ")
#             if user_prompt.lower() in ["quit", "exit"]:
#                 print("\nThank you for reaching out to Mentrex Academy. Have a great day! Goodbye.")
#                 break
#             if not user_prompt.strip():
#                 continue

#             try:
#                 await team.aprint_response(user_prompt)
#             except Exception as e:
#                 if "503" in str(e).upper():
#                     print(team.instructions)
#             print()


# if __name__ == "__main__":
#     asyncio.run(main())





import os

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


async def create_team() -> Team:
    """
    Creates and returns the Mentrex Academy multi-agent team.

    Members:
    - Simon (Financial Manager)
    - Alex (Course Advisor)
    - Noonu Bro (AI & Web Mentor)
    """

    async with get_notion_mcp() as notion_tools:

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