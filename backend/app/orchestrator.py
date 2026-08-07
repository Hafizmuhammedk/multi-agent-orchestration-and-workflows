"""Deterministic terminal client backed by the same service as FastAPI."""

from __future__ import annotations

import asyncio

from dotenv import load_dotenv

from app.core.database import close_agent_database
from app.core.logger import get_logger
from app.schemas.chat import Agent, Conversation
from app.services.ai_service import ai_service, make_context_fingerprint
from app.services.conversation_store import conversation_store
from app.services.valkey_service import valkey_service

logger = get_logger(__name__)
load_dotenv()


def _fingerprint(conversation: Conversation) -> str:
    return make_context_fingerprint(
        [
            {"role": message.role, "content": message.content}
            for message in conversation.messages
        ]
    )


def _restore_specialist(conversation: Conversation) -> None:
    for message in reversed(conversation.messages):
        if message.role == "assistant" and message.agent:
            ai_service.set_session_agent(conversation.id, message.agent)
            return


async def main() -> None:
    """Run a local terminal conversation through deterministic AIService routing."""
    await asyncio.to_thread(conversation_store.initialize)
    valkey_service.connect()
    conversation = await asyncio.to_thread(
        conversation_store.create,
        "Terminal conversation",
    )
    print("\nMentrex Academy Assistant")
    print("Type 'exit' or 'quit' to end the session.\n")

    try:
        while True:
            try:
                user_input = (await asyncio.to_thread(input, "You: ")).strip()
            except (EOFError, KeyboardInterrupt):
                print("\nGoodbye!")
                break
            if not user_input:
                continue
            if user_input.casefold() in {"exit", "quit"}:
                print("Goodbye!")
                break

            async with ai_service.session_guard(conversation.id):
                conversation = await asyncio.to_thread(
                    conversation_store.get,
                    conversation.id,
                )
                _restore_specialist(conversation)
                context_fingerprint = _fingerprint(conversation)
                print("\nAssistant: ", end="", flush=True)
                response_chunks: list[str] = []
                final_agent: Agent | None = None
                try:
                    async for chunk, agent in ai_service.stream(
                        user_input,
                        conversation.id,
                        context_fingerprint=context_fingerprint,
                    ):
                        if chunk:
                            response_chunks.append(chunk)
                            print(chunk, end="", flush=True)
                        if agent:
                            final_agent = agent
                    if not response_chunks or final_agent is None:
                        raise RuntimeError("Incomplete specialist response")
                    await asyncio.to_thread(
                        conversation_store.add_turn,
                        conversation.id,
                        user_input,
                        "".join(response_chunks),
                        final_agent,
                    )
                    print("\n")
                except Exception:
                    logger.exception("Terminal request failed")
                    print("\nThe assistant is unavailable. Please try again.\n")
    finally:
        valkey_service.close()
        conversation_store.close()
        close_agent_database()


if __name__ == "__main__":
    asyncio.run(main())
