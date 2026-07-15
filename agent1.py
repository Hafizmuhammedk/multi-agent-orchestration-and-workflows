from agno.agent import Agent
from agno.models.groq import Groq
# from agno.models.google import Gemini
from dotenv import load_dotenv
from agno.db.sqlite import SqliteDb
from agno.skills import Skills, LocalSkills
import os
from prompt1 import SYSTEM


_=load_dotenv()
db = SqliteDb(db_file="tmp/agent.db")


# GOOGLE_API_KEY = os.environ['GOOGLE_API_KEY']
GROQ_API_KEY = os.environ['GROQ_API_KEY']

agent = Agent(
    model=Groq(id="meta-llama/llama-4-scout-17b-16e-instruct",temperature=0.8 , api_key=GROQ_API_KEY),
    markdown=True,
    db=db,
    session_id="chat_history",
    instructions = SYSTEM,
    skills=Skills(loaders=[LocalSkills("C:\customer-content-sales-agents\skills")]),
    add_history_to_context=True,
    )


# user_prompt = input("hi how i can help you??.. ")
# agent.print_response(user_prompt)

# print("Chat initialized! Type 'quit' or 'exit' to stop.\n")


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
        agent.print_response(user_prompt)
    except Exception as e:

        if "503" in str(e).upper():
            print(agent.instructions)

    print()  

