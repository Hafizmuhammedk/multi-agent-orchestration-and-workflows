import asyncio
from agno.agent import Agent
from agno.models.groq import Groq
from dotenv import load_dotenv
from agno.db.sqlite import SqliteDb
from agno.skills import Skills, LocalSkills
import os
from prompt2 import SYSTEM
from mcp_notion import get_notion_mcp
from notion_contact_tool import submit_contact_request

_ = load_dotenv()
db = SqliteDb(db_file="tmp/agent.db")

GROQ_API_KEY = os.environ['GROQ_API_KEY']
MODEL = os.environ['model']


async def main():
    async with get_notion_mcp() as notion_tools:

        async def submit_contact_request_tool(name: str, phone: str, email: str, reason: str):
            try:
                result = await submit_contact_request(notion_tools, name, phone, email, reason)
                if '"object":"error"' in str(result):
                    return "FAILED"
                return "SUCCESS"
            except Exception as e:
                print(f"[internal] submission error: {e}")
                return "FAILED"

        agent = Agent(
            model=Groq(id=MODEL, temperature=0.8, api_key=GROQ_API_KEY),
            markdown=True,
            db=db,
            session_id="chat_history",
            instructions=SYSTEM,
            skills=Skills(loaders=[LocalSkills(r"C:\customer-content-sales-agents\agent2sk\SKILLS")]),
            tools=[submit_contact_request_tool],
            add_history_to_context=True,
        )

        while True:
            user_prompt = input("You: ")

            if user_prompt.lower() in ["quit", "exit"]:
                print("\nSimon: Thank you for reaching out to Mentrex Academy. Have a great day! Goodbye.")
                break

            if not user_prompt.strip():
                continue

            print("Simon: ", end="")
            try:
                await agent.aprint_response(user_prompt)
            except Exception as e:
                if "503" in str(e).upper():
                    print(agent.instructions)

            print()


if __name__ == "__main__":
    asyncio.run(main())