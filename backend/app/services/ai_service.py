"""
ai_service.py - AI Team Service
=================================

Wraps the Agno agent team for use by FastAPI.
"""

import hashlib
import json
import os
from typing import AsyncIterator

from agno.run.team import RunContentEvent

from app.core.events import get_agent_from_event
from app.core.logger import get_logger
from app.orchestrator import create_team
from app.schemas.chat import Agent
from app.services.redis_service import redis_service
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
DEFAULT_AGENT = AGENTS_BY_NAME["Ethan"]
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
CACHE_VERSION = "llm-response-v1"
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


def _agent_for_name(name: str | None) -> Agent:
    return AGENTS_BY_NAME.get(name or "", DEFAULT_AGENT)


def make_context_fingerprint(messages: list[dict[str, str]]) -> str:
    """Hash prior conversation state so cached answers cannot leak across turns."""
    normalized = [
        {"role": item.get("role", ""), "content": " ".join(item.get("content", "").split())}
        for item in messages
    ]
    payload = json.dumps(normalized, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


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


def _is_cacheable_customer_request(message: str) -> bool:
    """Avoid caching likely customer-specific or sensitive requests by default."""
    normalized = f" {message.lower()} "
    return not any(f" {term} " in normalized for term in CUSTOMER_SPECIFIC_TERMS)


class AIService:
    """Singleton wrapper around the Agno agent team."""

    def __init__(self):
        self.teams = {}

    async def initialize(self, session_id: str = "default"):
        """Build a session-scoped team on first use (lazy initialization)."""
        if session_id not in self.teams:
            logger.info("Building agent team for AIService - session_id=%s", session_id)
            self.teams[session_id] = await create_team(session_id=session_id)
            logger.info("Agent team ready - session_id=%s", session_id)

    async def _get_team(self, session_id: str):
        await self.initialize(session_id=session_id)
        return self.teams[session_id]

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
        """Run the team and return the full response text plus selected agent."""
        direct_fee_response = direct_airtable_fee_response(message)
        if direct_fee_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            logger.info(
                "chat() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            return direct_fee_response, selected_agent

        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            return cached

        team = await self._get_team(session_id)

        full_response = ""
        selected_name = None

        async for event in team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content
            else:
                found = get_agent_from_event(event)
                if found:
                    selected_name = found

        selected_agent = _agent_for_name(selected_name)
        full_response, guarded = guard_financial_response(message, full_response)
        if guarded:
            selected_agent = AGENTS_BY_NAME["Simon"]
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
        """Run the team and yield content chunks, then a final selected agent."""
        direct_fee_response = direct_airtable_fee_response(message)
        if direct_fee_response:
            logger.info(
                "stream() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            yield direct_fee_response, None
            yield "", AGENTS_BY_NAME["Simon"]
            return

        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            response, agent = cached
            yield response, None
            yield "", agent
            return

        team = await self._get_team(session_id)

        logger.info("stream() started - message length=%d", len(message))
        selected_name = None

        full_response = ""

        async for event in team.arun(
            message, stream=True, session_id=session_id
        ):
            if isinstance(event, RunContentEvent) and event.content:
                full_response += event.content
            else:
                found = get_agent_from_event(event)
                if found:
                    selected_name = found

        selected_agent = _agent_for_name(selected_name)
        full_response, guarded = guard_financial_response(message, full_response)
        if guarded:
            selected_agent = AGENTS_BY_NAME["Simon"]

        if full_response:
            yield full_response, None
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
