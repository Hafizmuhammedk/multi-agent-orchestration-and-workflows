"""
orchestrator.py - Mentrex Academy Multi-Agent Orchestrator
==========================================================

Entry point for the terminal-based multi-agent chat system.

Architecture:
    Team Leader (router) -> Simon   (Financial Manager - fees)
                           -> Alex    (Course Advisor - courses, admissions)
                           -> Ethan   (PDF RAG Agent - uploaded PDFs)

The orchestrator:
    1. Builds the three specialist agents.
    2. Assembles them into an Agno ``Team`` with "route" mode.
    3. Runs an interactive chat loop with streaming responses.

Usage:
    python orchestrator.py
"""

import os
import asyncio

from dotenv import load_dotenv

from agno.team import Team
from agno.models.groq import Groq
from agno.db.sqlite import SqliteDb
from agno.run.team import RunContentEvent

from app.agents.alex import create_alex_agent
from app.agents.ethan import create_mentor_agent
from app.agents.simon import create_simon_agent
from app.core.events import get_agent_from_event
from app.core.logger import get_logger
from app.core.paths import AGENT_DB_PATH
from app.prompts.team import SYSTEM as TEAM_SYSTEM
from app.tools.simon_fee_guard import (
    direct_airtable_fee_response,
    guard_financial_response,
)

logger = get_logger(__name__)

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
MODEL = os.getenv("model", "llama-3.3-70b-versatile")

AGENT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
DB = SqliteDb(db_file=str(AGENT_DB_PATH))
SESSION_ID = "shared_chat_history"


async def create_team(session_id: str = SESSION_ID) -> Team:
    """Build the Mentrex Academy agent team.

    Returns:
        Team: The assembled team with route-based delegation.
    """
    logger.info("Building agent team - mode=route, model=%s", MODEL)
    simon = create_simon_agent(session_id=session_id)
    alex = create_alex_agent(session_id=session_id)
    mentor = create_mentor_agent(session_id=session_id)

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
        session_id=session_id,
        add_history_to_context=True,
        show_members_responses=True,
        # Let the router see what each member said; critical for multi-turn flows.
        share_member_interactions=True,
        # Give members the team conversation history so they remember collected data
        add_team_history_to_members=True,
        # Retry on transient model errors (parsing failures, rate limits)
        retries=3,
        delay_between_retries=2,
        exponential_backoff=True,
    )

    logger.info("Agent team assembled - members: Simon, Alex, Ethan")
    return team


async def main():
    """Terminal-based chat loop for the Mentrex Academy orchestrator.

    Builds the agent team and enters an interactive loop that streams
    each response character-by-character.
    """
    logger.info("=" * 60)
    logger.info("  Mentrex Academy Orchestrator starting up")
    logger.info("=" * 60)

    print("\n" + "=" * 60)
    print("  Mentrex Academy - Multi-Agent Assistant")
    print("=" * 60)
    print("  Type your message and press Enter to chat.")
    print("  Type 'exit' or 'quit' to end the session.")
    print("=" * 60 + "\n")

    team = await create_team()
    logger.info("Chat loop started - waiting for user input")

    while True:
        try:
            user_input = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            logger.info("Session ended by user (EOF/KeyboardInterrupt)")
            print("\n\nGoodbye!")
            break

        if not user_input:
            continue

        if user_input.lower() in ("exit", "quit"):
            logger.info("Session ended by user (typed '%s')", user_input)
            print("\nGoodbye!")
            break

        logger.info("User message received - length=%d chars", len(user_input))
        logger.debug("User message: %s", user_input)

        direct_fee_response = direct_airtable_fee_response(user_input)
        if direct_fee_response:
            print("\nAssistant: ", end="", flush=True)
            for char in direct_fee_response:
                print(char, end="", flush=True)
                await asyncio.sleep(0.03)
            print("\n")
            logger.info(
                "Direct Airtable fee response delivered - length=%d chars",
                len(direct_fee_response),
            )
            await asyncio.sleep(1)
            continue

        # Retry with backoff for rate-limit errors
        MAX_RETRIES = 4
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                response_chunks = []
                selected_name = None
                async for event in team.arun(user_input, stream=True):
                    if isinstance(event, RunContentEvent) and event.content:
                        response_chunks.append(event.content)
                    else:
                        found = get_agent_from_event(event)
                        if found:
                            selected_name = found
                response_text = "".join(response_chunks)
                if selected_name == "Simon":
                    response_text, _ = guard_financial_response(
                        user_input,
                        response_text,
                    )

                print("\nAssistant: ", end="", flush=True)
                for char in response_text:
                    print(char, end="", flush=True)
                    await asyncio.sleep(0.03)
                print("\n")
                logger.info("Response delivered - length=%d chars", len(response_text))
                # Small cooldown to avoid hitting TPM window on rapid messages.
                await asyncio.sleep(1)
                break  # success — exit retry loop

            except Exception as e:
                err_str = str(e)
                if "rate_limit" in err_str or "429" in err_str:
                    wait = 4 * attempt  # 4s, 8s, 12s, 16s
                    logger.warning(
                        "Rate limit hit (attempt %d/%d) - retrying in %ds",
                        attempt, MAX_RETRIES, wait,
                    )
                    if attempt < MAX_RETRIES:
                        print(f"\r[rate limited - retrying in {wait}s...]", end="", flush=True)
                        await asyncio.sleep(wait)
                    else:
                        logger.error("Rate limit: all retries exhausted")
                        print(f"\n[Error] Rate limit reached. Please wait a moment and try again.\n")
                else:
                    logger.error("Error processing user message: %s", e, exc_info=True)
                    print(f"\n[Error] {e}\n")
                    break

    logger.info("Orchestrator stopped")


if __name__ == "__main__":
    asyncio.run(main())
