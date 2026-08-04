"""Route FastAPI chat requests to one Agno specialist agent."""

import asyncio
import hashlib
import json
import os
import re
from typing import AsyncIterator

from agno.run.agent import RunContentEvent
<<<<<<< HEAD
=======
from agno.db.sqlite import SqliteDb
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04

from app.agents.alex import create_alex_agent
from app.agents.ethan import create_mentor_agent
from app.agents.simon import create_simon_agent
from app.core.logger import get_logger
<<<<<<< HEAD
=======
from app.core.paths import AGENT_DB_PATH, rag_session_dir
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
<<<<<<< HEAD
CACHE_VERSION = "llm-response-v4"
=======
try:
    CONVERSATION_CACHE_TTL_SECONDS = int(
        os.getenv("CONVERSATION_CACHE_TTL_SECONDS", "86400")
    )
except ValueError:
    CONVERSATION_CACHE_TTL_SECONDS = 86400
CACHE_VERSION = "llm-response-v6"
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
try:
    STREAM_CHUNK_SIZE = max(1, int(os.getenv("STREAM_CHUNK_SIZE", "32")))
except ValueError:
    logger.warning("Invalid STREAM_CHUNK_SIZE; using 32")
    STREAM_CHUNK_SIZE = 32
<<<<<<< HEAD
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
=======
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w.-]+\.\w+")
_PHONE_RE = re.compile(r"(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)")
_SENSITIVE_TERM_RE = re.compile(
    r"\b(account|address|application|balance|billing|card|customer\s*id|email|"
    r"enrollment|invoice|my|order|payment|phone|profile|receipt|refund|status|"
    r"transaction|full name|date of birth|student\s*id|learner\s*id|callback|"
    r"call me|contact request|reach out|get in touch|counselling call|counseling call)\b",
    re.IGNORECASE,
)
STUDENT_RECORD_RE = re.compile(
    r"\b(students?|learners?)\b.*\b(details?|records?|profile|profiles?|info|"
    r"information|data|id|ids?)\b|"
    r"\b(details?|records?|profile|profiles?|info|information|data)\b.*\b"
    r"(students?|learners?)\b",
    re.IGNORECASE,
)
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04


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


<<<<<<< HEAD
def _cache_key(message: str, session_id: str, context_fingerprint: str | None) -> str:
=======
def _session_cache_scope(session_id: str) -> str:
    return hashlib.sha256(session_id.encode("utf-8")).hexdigest()[:24]


def _cache_key(
    message: str,
    session_id: str,
    context_fingerprint: str | None,
    document_revision: int = 0,
) -> str:
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
    payload = {
        "version": CACHE_VERSION,
        "model": os.getenv("model", ""),
        "message": " ".join(message.split()),
        "context": context_fingerprint or "",
        "session": session_id,
        "document_revision": document_revision,
    }
    digest = hashlib.sha256(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    ).hexdigest()
    return redis_service.key("llm_cache", _session_cache_scope(session_id), digest)


def _session_context_key(session_id: str) -> str:
    return redis_service.key("session_context", session_id)


def _session_agent_key(session_id: str) -> str:
    return redis_service.key("session_agent", session_id)


def _document_revision_key(session_id: str) -> str:
    return redis_service.key("document_revision", session_id)


def _is_cacheable_customer_request(message: str) -> bool:
    """Avoid caching likely customer-specific or sensitive requests by default."""
    if STUDENT_RECORD_RE.search(message):
        return False
    return not (
        _SENSITIVE_TERM_RE.search(message)
        or _EMAIL_RE.search(message)
        or _PHONE_RE.search(message)
    )


def _is_cacheable_response(response: str) -> bool:
    return not (
        STUDENT_RECORD_RE.search(response)
        or _SENSITIVE_TERM_RE.search(response)
        or _EMAIL_RE.search(response)
        or _PHONE_RE.search(response)
    )


def _guard_response_for_agent(message: str, response: str, agent: Agent) -> str:
    """Apply Airtable financial validation only to Simon's own responses."""
    if agent.name != "Simon":
        return response
    guarded_response, _ = guard_financial_response(message, response)
    return guarded_response


def _direct_student_record_response(message: str) -> str | None:
    """Handle student-record requests without sending them to the PDF agent."""
    if not STUDENT_RECORD_RE.search(message):
        return None
    return (
        "Alex here, our Course Advisor - I can't access or disclose individual "
        "student records from the current backend. Please use an authorized "
        "student-data source or contact the Mentrex Academy admin team for "
        "student-specific details."
    )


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
<<<<<<< HEAD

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

=======
        self.document_revisions: dict[str, int] = {}
        self._specialist_lock = asyncio.Lock()

    async def initialize(
        self,
        session_id: str = "default",
        agent_name: str | None = None,
    ):
        """Build only the requested session specialist, with race protection."""
        if agent_name is None:
            return
        if agent_name not in AGENTS_BY_NAME:
            raise ValueError(f"Unknown specialist: {agent_name}")
        if agent_name in self.specialists.get(session_id, {}):
            return

        async with self._specialist_lock:
            bucket = self.specialists.setdefault(session_id, {})
            if agent_name in bucket:
                return
            logger.info(
                "Building specialist=%s session_id=%s",
                agent_name,
                session_id,
            )
            factories = {
                "Alex": create_alex_agent,
                "Simon": create_simon_agent,
                "Ethan": create_mentor_agent,
            }
            bucket[agent_name] = factories[agent_name](session_id=session_id)
            logger.info("Specialist ready=%s session_id=%s", agent_name, session_id)

    async def _get_specialist(self, session_id: str, agent_name: str):
        await self.initialize(session_id=session_id, agent_name=agent_name)
        return self.specialists[session_id][agent_name]

    def clear_session(self, session_id: str) -> None:
        """Release in-process and Redis state for a deleted conversation."""
        self.specialists.pop(session_id, None)
        self.last_agents.pop(session_id, None)
        self.document_revisions.pop(session_id, None)
        redis_service.delete(
            _session_agent_key(session_id),
            _session_context_key(session_id),
            _document_revision_key(session_id),
        )
        redis_service.delete_pattern(
            redis_service.key("llm_cache", _session_cache_scope(session_id), "*")
        )
        try:
            SqliteDb(db_file=str(AGENT_DB_PATH)).delete_session(session_id)
        except Exception:
            logger.exception("Could not delete agent history - session_id=%s", session_id)

    def get_document_revision(self, session_id: str) -> int:
        cached = redis_service.get_json(_document_revision_key(session_id))
        if isinstance(cached, dict):
            try:
                revision = max(0, int(cached.get("revision", 0)))
                self.document_revisions[session_id] = revision
                return revision
            except (TypeError, ValueError):
                pass
        return self.document_revisions.get(session_id, 0)

    def bump_document_revision(self, session_id: str) -> int:
        revision = self.get_document_revision(session_id) + 1
        self.document_revisions[session_id] = revision
        redis_service.set_json(
            _document_revision_key(session_id),
            {"revision": revision},
            ttl_seconds=CONVERSATION_CACHE_TTL_SECONDS,
        )
        redis_service.delete_pattern(
            redis_service.key("llm_cache", _session_cache_scope(session_id), "*")
        )
        return revision

>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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

<<<<<<< HEAD
=======
    async def _answer_document(self, message: str, session_id: str) -> str:
        """Run Ethan's guarded RAG path without a second tool-calling model hop."""
        if not any(rag_session_dir(session_id).glob("*.pdf")):
            return "Please upload a PDF first, then ask me a question about it."
        try:
            from app.rag.inference import ask_question

            return await asyncio.to_thread(
                ask_question,
                message,
                session_id,
            )
        except Exception:
            logger.exception("Ethan document lookup failed - session_id=%s", session_id)
            return (
                "I couldn't read the uploaded document right now. Please verify that "
                "a PDF has been uploaded and try again."
            )

    async def _stream_document(
        self,
        message: str,
        session_id: str,
    ) -> AsyncIterator[str]:
        """Stream guarded Ethan output after document and relevance checks."""
        if not any(rag_session_dir(session_id).glob("*.pdf")):
            yield "Please upload a PDF first, then ask me a question about it."
            return
        try:
            from app.rag.inference import stream_question

            async for chunk in stream_question(message, session_id):
                if chunk:
                    yield chunk
        except Exception:
            logger.exception("Ethan document stream failed - session_id=%s", session_id)
            yield (
                "I couldn't read the uploaded document right now. Please verify that "
                "a PDF has been uploaded and try again."
            )

>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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

        cached = redis_service.get_json(
            _cache_key(
                message,
                session_id,
                context_fingerprint,
                self.get_document_revision(session_id),
            )
        )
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
<<<<<<< HEAD
        if not _is_cacheable_customer_request(message):
=======
        if not _is_cacheable_customer_request(message) or not _is_cacheable_response(
            response
        ):
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
            return

        redis_service.set_json(
            _cache_key(
                message,
                session_id,
                context_fingerprint,
                self.get_document_revision(session_id),
            ),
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
<<<<<<< HEAD
=======
        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            return cached

        direct_student_response = _direct_student_record_response(message)
        if direct_student_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            self.set_session_agent(session_id, selected_agent)
            logger.info(
                "chat() delivered direct student-record response - %d chars",
                len(direct_student_response),
            )
            return direct_student_response, selected_agent

>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
        direct_fee_response = await asyncio.to_thread(
            direct_airtable_fee_response,
            message,
        )
        if direct_fee_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            self.set_session_agent(session_id, selected_agent)
<<<<<<< HEAD
=======
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                direct_fee_response,
                selected_agent,
            )
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
<<<<<<< HEAD

        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            return cached

        selected_agent = self.select_agent(message, session_id)
=======

        selected_agent = self.select_agent(message, session_id)
        if selected_agent.name == "Ethan":
            full_response = await self._answer_document(message, session_id)
            self.set_session_agent(session_id, selected_agent)
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                full_response,
                selected_agent,
            )
            return full_response, selected_agent

>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
        if not full_response:
            full_response = (
                f"{selected_agent.name} couldn't complete that response. "
                "Please try again."
            )
        return full_response, selected_agent

    async def stream(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None = None,
    ) -> AsyncIterator[tuple[str, Agent | None]]:
        """Run one selected specialist and yield its content and identity."""
<<<<<<< HEAD
=======
        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            response, agent = cached
            for chunk in iter_response_chunks(response):
                yield chunk, None
            yield "", agent
            return

        direct_student_response = _direct_student_record_response(message)
        if direct_student_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            self.set_session_agent(session_id, selected_agent)
            logger.info(
                "stream() delivered direct student-record response - %d chars",
                len(direct_student_response),
            )
            for chunk in iter_response_chunks(direct_student_response):
                yield chunk, None
            yield "", selected_agent
            return

>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
<<<<<<< HEAD
            self.set_session_agent(session_id, AGENTS_BY_NAME["Simon"])
            yield "", AGENTS_BY_NAME["Simon"]
=======
            yield "", selected_agent
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
<<<<<<< HEAD
            return

        cached = self.get_cached_response(message, session_id, context_fingerprint)
        if cached:
            response, agent = cached
            for chunk in iter_response_chunks(response):
                yield chunk, None
            yield "", agent
            return

        selected_agent = self.select_agent(message, session_id)
=======
            return

        selected_agent = self.select_agent(message, session_id)
        if selected_agent.name == "Ethan":
            response_chunks = []
            self.set_session_agent(session_id, selected_agent)
            async for chunk in self._stream_document(message, session_id):
                response_chunks.append(chunk)
                yield chunk, None
            full_response = "".join(response_chunks)
            self.set_cached_response(
                message,
                session_id,
                context_fingerprint,
                full_response,
                selected_agent,
            )
            yield "", selected_agent
            return

>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
<<<<<<< HEAD
=======
            else:
                fallback = (
                    f"{selected_agent.name} couldn't complete that response. "
                    "Please try again."
                )
                for chunk in iter_response_chunks(fallback):
                    yield chunk, None
>>>>>>> d1273729262c870f9c7c37034f30aba4d925fa04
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
