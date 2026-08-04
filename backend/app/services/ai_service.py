"""Route FastAPI chat requests to one Agno specialist agent."""

import asyncio
import hashlib
import json
import os
from typing import AsyncIterator

from agno.run.agent import RunContentEvent

from app.agents.alex import create_alex_agent
from app.agents.ethan import create_mentor_agent
from app.agents.simon import create_simon_agent
from app.core.logger import get_logger
from app.schemas.chat import Agent
from app.services.agent_router import route_agent
from app.services.redis_service import redis_service
from app.tools.course_tool import direct_airtable_course_response
from app.tools.simon_fee_guard import (
    direct_airtable_fee_response,
    guard_financial_response,
)

logger = get_logger(__name__)

AGENTS_BY_NAME = {
    "Alex": Agent(id="course-advisor", name="Alex", role="Course Advisor"),
    "Simon": Agent(id="financial-manager", name="Simon", role="Financial Manager"),
    "Ethan": Agent(id="web-mentor", name="Ethan", role="PDF RAG Agent"),
}
LLM_CACHE_ENABLED = os.getenv("LLM_CACHE_ENABLED", "true").strip().lower() not in {
    "0",
    "false",
    "no",
    "off",
}
try:
    LLM_CACHE_TTL_SECONDS = int(os.getenv("LLM_CACHE_TTL_SECONDS", "3600"))
except ValueError:
    logger.warning("Invalid LLM_CACHE_TTL_SECONDS; using 3600")
    LLM_CACHE_TTL_SECONDS = 3600
CACHE_VERSION = "llm-response-v4"
try:
    STREAM_CHUNK_SIZE = max(1, int(os.getenv("STREAM_CHUNK_SIZE", "32")))
except ValueError:
    logger.warning("Invalid STREAM_CHUNK_SIZE; using 32")
    STREAM_CHUNK_SIZE = 32
CUSTOMER_SPECIFIC_TERMS = {
    "account",
    "address",
    "application",
    "balance",
    "billing",
    "card",
    "customer id",
    "email",
    "enrollment",
    "invoice",
    "my",
    "order",
    "payment",
    "phone",
    "profile",
    "receipt",
    "refund",
    "status",
    "transaction",
}


def make_context_fingerprint(messages: list[dict[str, str]]) -> str:
    """Hash prior conversation state so cached answers cannot leak across turns."""
    normalized = [
        {"role": item.get("role", ""), "content": " ".join(item.get("content", "").split())}
        for item in messages
    ]
    payload = json.dumps(normalized, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def iter_response_chunks(response: str):
    """Split completed responses into exact, SSE-friendly text chunks."""
    for start in range(0, len(response), STREAM_CHUNK_SIZE):
        yield response[start : start + STREAM_CHUNK_SIZE]


EMPTY_CONTEXT_FINGERPRINT = make_context_fingerprint([])


def _cache_key(message: str, session_id: str, context_fingerprint: str | None) -> str:
    payload = {
        "version": CACHE_VERSION,
        "model": os.getenv("model", ""),
        "message": " ".join(message.split()),
        "context": context_fingerprint or "",
    }
    digest = hashlib.sha256(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    ).hexdigest()
    return redis_service.key("llm_cache", digest)


def _session_context_key(session_id: str) -> str:
    return redis_service.key("session_context", session_id)


def _session_agent_key(session_id: str) -> str:
    return redis_service.key("session_agent", session_id)


def _is_cacheable_customer_request(message: str) -> bool:
    """Avoid caching likely customer-specific or sensitive requests by default."""
    normalized = f" {message.lower()} "
    return not any(f" {term} " in normalized for term in CUSTOMER_SPECIFIC_TERMS)


def _guard_response_for_agent(message: str, response: str, agent: Agent) -> str:
    """Apply Airtable financial validation only to Simon's own responses."""
    if agent.name != "Simon":
        return response
    guarded_response, _ = guard_financial_response(message, response)
    return guarded_response


class AIService:
    """Session-scoped specialist execution with deterministic routing."""

    def __init__(self):
        self.specialists: dict[str, dict[str, object]] = {}
        self.last_agents: dict[str, str] = {}

    async def initialize(self, session_id: str = "default"):
        """Build session-scoped specialists on first use (lazy initialization)."""
        if session_id not in self.specialists:
            logger.info("Building specialists - session_id=%s", session_id)
            self.specialists[session_id] = {
                "Alex": create_alex_agent(session_id=session_id),
                "Simon": create_simon_agent(session_id=session_id),
                "Ethan": create_mentor_agent(session_id=session_id),
            }
            logger.info("Specialists ready - session_id=%s", session_id)

    async def _get_specialist(self, session_id: str, agent_name: str):
        await self.initialize(session_id=session_id)
        return self.specialists[session_id][agent_name]

    def get_session_agent(self, session_id: str) -> str | None:
        """Return the last specialist, using Redis when it is available."""
        cached = redis_service.get_json(_session_agent_key(session_id))
        if isinstance(cached, dict) and cached.get("name") in AGENTS_BY_NAME:
            name = str(cached["name"])
            self.last_agents[session_id] = name
            return name
        return self.last_agents.get(session_id)

    def set_session_agent(self, session_id: str, agent: Agent | str) -> None:
        """Remember the specialist so short follow-ups keep their context."""
        name = agent.name if isinstance(agent, Agent) else agent
        if name not in AGENTS_BY_NAME:
            return
        self.last_agents[session_id] = name
        redis_service.set_json(
            _session_agent_key(session_id),
            {"name": name},
            ttl_seconds=LLM_CACHE_TTL_SECONDS,
        )

    def select_agent(self, message: str, session_id: str) -> Agent:
        """Select one specialist according to responsibility and session context."""
        previous_agent = self.get_session_agent(session_id)
        selected_name = route_agent(message, previous_agent=previous_agent)
        logger.info(
            "Responsibility router selected agent=%s session_id=%s previous_agent=%s",
            selected_name,
            session_id,
            previous_agent,
        )
        return AGENTS_BY_NAME[selected_name]

    def get_session_context_fingerprint(self, session_id: str) -> str | None:
        """Return Redis-tracked context for cache-first request handling."""
        cached = redis_service.get_json(_session_context_key(session_id))
        if not isinstance(cached, dict):
            return None
        fingerprint = cached.get("fingerprint")
        return str(fingerprint) if fingerprint else None

    def set_session_context_fingerprint(
        self,
        session_id: str,
        context_fingerprint: str,
    ) -> None:
        """Persist the current conversation context fingerprint in Redis."""
        redis_service.set_json(
            _session_context_key(session_id),
            {"fingerprint": context_fingerprint},
            ttl_seconds=LLM_CACHE_TTL_SECONDS,
        )

    def get_cached_response(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None,
    ) -> tuple[str, Agent] | None:
        if not LLM_CACHE_ENABLED:
            return None
        if not _is_cacheable_customer_request(message):
            logger.info("LLM cache skipped for customer-specific request")
            return None

        cached = redis_service.get_json(_cache_key(message, session_id, context_fingerprint))
        if not cached:
            return None

        try:
            response = str(cached["response"])
            agent = Agent.model_validate(cached["agent"])
        except (KeyError, TypeError, ValueError) as exc:
            logger.warning("Ignoring invalid cached LLM response: %s", exc)
            return None

        logger.info(
            "LLM cache hit - session_id=%s response_chars=%d agent=%s",
            session_id,
            len(response),
            agent.name,
        )
        self.set_session_agent(session_id, agent)
        return response, agent

    def get_cached_response_for_session(
        self,
        message: str,
        session_id: str,
    ) -> tuple[str, Agent] | None:
        """Check Redis before database/agent work when session state is available."""
        context_fingerprint = self.get_session_context_fingerprint(session_id)
        if context_fingerprint is None:
            return None
        return self.get_cached_response(message, session_id, context_fingerprint)

    def set_cached_response(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None,
        response: str,
        agent: Agent,
    ) -> None:
        if not LLM_CACHE_ENABLED or not response:
            return
        if not _is_cacheable_customer_request(message):
            return

        redis_service.set_json(
            _cache_key(message, session_id, context_fingerprint),
            {
                "response": response,
                "agent": agent.model_dump(),
            },
            ttl_seconds=LLM_CACHE_TTL_SECONDS,
        )

    async def chat(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None = None,
    ) -> tuple[str, Agent]:
        """Run one selected specialist and return its response and identity."""
        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            return cached

        direct_fee_response = await asyncio.to_thread(
            direct_airtable_fee_response,
            message,
        )
        if direct_fee_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            self.set_session_agent(session_id, selected_agent)
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                direct_fee_response,
                selected_agent,
            )
            logger.info(
                "chat() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            return direct_fee_response, selected_agent

        direct_course_response = await asyncio.to_thread(
            direct_airtable_course_response,
            message,
        )
        if direct_course_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            self.set_session_agent(session_id, selected_agent)
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                direct_course_response,
                selected_agent,
            )
            logger.info(
                "chat() delivered direct Airtable course response - %d chars",
                len(direct_course_response),
            )
            return direct_course_response, selected_agent

        selected_agent = self.select_agent(message, session_id)
        specialist = await self._get_specialist(session_id, selected_agent.name)

        full_response = ""

        async for event in specialist.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content

        full_response = _guard_response_for_agent(
            message,
            full_response,
            selected_agent,
        )
        self.set_session_agent(session_id, selected_agent)
        logger.info(
            "chat() delivered %d chars from agent=%s",
            len(full_response),
            selected_agent.name,
        )
        self.set_cached_response(
            message,
            session_id,
            context_fingerprint,
            full_response,
            selected_agent,
        )
        return full_response or "(no response)", selected_agent

    async def stream(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None = None,
    ) -> AsyncIterator[tuple[str, Agent | None]]:
        """Run one selected specialist and yield its content and identity."""
        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            response, agent = cached
            for chunk in iter_response_chunks(response):
                yield chunk, None
            yield "", agent
            return

        direct_fee_response = await asyncio.to_thread(
            direct_airtable_fee_response,
            message,
        )
        if direct_fee_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            self.set_session_agent(session_id, selected_agent)
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                direct_fee_response,
                selected_agent,
            )
            logger.info(
                "stream() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            for chunk in iter_response_chunks(direct_fee_response):
                yield chunk, None
            yield "", selected_agent
            return

        direct_course_response = await asyncio.to_thread(
            direct_airtable_course_response,
            message,
        )
        if direct_course_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            self.set_session_agent(session_id, selected_agent)
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                direct_course_response,
                selected_agent,
            )
            logger.info(
                "stream() delivered direct Airtable course response - %d chars",
                len(direct_course_response),
            )
            for chunk in iter_response_chunks(direct_course_response):
                yield chunk, None
            yield "", selected_agent
            return

        selected_agent = self.select_agent(message, session_id)
        specialist = await self._get_specialist(session_id, selected_agent.name)

        logger.info("stream() started - message length=%d", len(message))

        full_response = ""

        if selected_agent.name != "Simon":
            async for event in specialist.arun(
                message, stream=True, session_id=session_id
            ):
                if isinstance(event, RunContentEvent) and event.content:
                    full_response += event.content
                    yield event.content, None

            self.set_session_agent(session_id, selected_agent)
            if full_response:
                self.set_cached_response(
                    message,
                    session_id,
                    context_fingerprint,
                    full_response,
                    selected_agent,
                )
            yield "", selected_agent
            return

        async for event in specialist.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content

        full_response = _guard_response_for_agent(
            message,
            full_response,
            selected_agent,
        )
        self.set_session_agent(session_id, selected_agent)

        if full_response:
            for chunk in iter_response_chunks(full_response):
                yield chunk, None
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                full_response,
                selected_agent,
            )
        yield "", selected_agent


# Global singleton shared across all FastAPI requests.
ai_service = AIService()
