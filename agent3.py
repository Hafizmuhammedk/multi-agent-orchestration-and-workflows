import os

from agno.agent import Agent
# from agno.models.google import Gemini
from agno.models.groq import Groq
from agno.skills import Skills, LocalSkills
from agno.db.sqlite import SqliteDb

from dotenv import load_dotenv
from prompt3 import SYSTEM

load_dotenv()

db = SqliteDb(db_file="tmp/agent.db")


mentor_agent = Agent(
    name = "Mentor Agent",
    model=Groq(
        id=os.getenv('MODEL_GROQ'),
        api_key=os.getenv('GROQ_API_KEY')),
    instructions=SYSTEM,
    skills=Skills(loaders=[LocalSkills('/Users/fahimp/Desktop/Python_Frameworks/multi-agent-orchestration-and-workflows/agent3sk/skills')]),
    db=db,
    session_id="chat_history",
    add_history_to_context=True,
)

while True:
    user_prompt = input("You: ")
    
    
    if user_prompt.lower() in ["quit", "exit"]:
        print("\nAlex: Thank you for reaching out to Mentrex Academy. Have a great day! Goodbye.")
        break
    

    if not user_prompt.strip():
        continue
    

    cleaning_input = user_prompt.lower().strip().replace(".", "").replace("!", "")
    
    


    print("Alex: ", end="")
    try:
        mentor_agent.print_response(user_prompt)
    except Exception as e:

        if "503" in str(e).upper():
            print(mentor_agent.instructions)

    print()  
