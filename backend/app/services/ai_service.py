"""Route FastAPI chat requests to one Agno specialist agent."""

import asyncio
import hashlib
import json
import os
import re
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

from agno.run.agent import RunContentEvent

from app.agents.alex import create_alex_agent
from app.agents.ethan import create_mentor_agent
from app.agents.simon import create_simon_agent
from app.core.database import get_agent_database
from app.core.logger import get_logger
from app.core.model_settings import model_cache_signature
from app.core.observability import observe_chat, observe_generation, trace_output
from app.core.paths import rag_session_dir
from app.core.security import DEFAULT_OWNER_ID
from app.schemas.chat import Agent
from app.services.agent_router import is_mixed_course_fee_request, route_agent
from app.services.contact_authorization import contact_authorization_service
from app.services.redis_service import redis_service
from app.tools.course_tool import (
    direct_airtable_course_information_response,
    direct_airtable_course_response,
)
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
try:
    CONVERSATION_CACHE_TTL_SECONDS = int(
        os.getenv("CONVERSATION_CACHE_TTL_SECONDS", "86400")
    )
except ValueError:
    CONVERSATION_CACHE_TTL_SECONDS = 86400
DOCUMENT_REVISION_TTL_SECONDS = max(
    CONVERSATION_CACHE_TTL_SECONDS,
    LLM_CACHE_TTL_SECONDS + 60,
)
CACHE_VERSION = "llm-response-v9-flexible-mixed-advisor"
try:
    STREAM_WORDS_PER_CHUNK = max(
        1,
        int(os.getenv("STREAM_WORDS_PER_CHUNK", "3")),
    )
except ValueError:
    logger.warning("Invalid STREAM_WORDS_PER_CHUNK; using 3")
    STREAM_WORDS_PER_CHUNK = 3
try:
    SPECIALIST_IDLE_TTL_SECONDS = max(
        60,
        int(os.getenv("SPECIALIST_IDLE_TTL_SECONDS", "1800")),
    )
except ValueError:
    SPECIALIST_IDLE_TTL_SECONDS = 1800
try:
    MAX_SPECIALIST_SESSIONS = max(
        10,
        int(os.getenv("MAX_SPECIALIST_SESSIONS", "500")),
    )
except ValueError:
    MAX_SPECIALIST_SESSIONS = 500
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w.-]+\.\w+")
_PHONE_RE = re.compile(r"(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)")
_GREETING_RE = re.compile(
    r"^\s*(?:hi|hello|hey|good\s+(?:morning|afternoon|evening))[\s!,.?]*$",
    re.IGNORECASE,
)
_TRANSIENT_FAILURE_RE = re.compile(
    r"\b(temporarily unavailable|currently unavailable|couldn't read|"
    r"could not be (?:read|completed)|service is unavailable|try again shortly)\b",
    re.IGNORECASE,
)
_SENSITIVE_TERM_RE = re.compile(
    r"\b(account|address|application|balance|billing|card|customer\s*id|email|"
    r"enrollment|invoice|my|order|payment|phone|profile|receipt|refund|status|"
    r"transaction|full name|date of birth|student\s*id|learner\s*id|callback|"
    r"customer\s*id|government\s*id|passport|social security|ssn|upi\s*id|"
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


def make_context_fingerprint(messages: list[dict[str, str]]) -> str:
    """Hash prior conversation state so cached answers cannot leak across turns."""
    normalized = [
        {"role": item.get("role", ""), "content": " ".join(item.get("content", "").split())}
        for item in messages
    ]
    payload = json.dumps(normalized, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


_COMPLETE_WORD_RE = re.compile(r"\s*\S+\s+")
_FINAL_WORD_RE = re.compile(r"\s*\S+(?:\s+|$)")


class _WordChunkBuffer:
    """Convert arbitrary provider fragments into exact word-level chunks."""

    def __init__(self, words_per_chunk: int = STREAM_WORDS_PER_CHUNK) -> None:
        self.words_per_chunk = max(1, words_per_chunk)
        self.pending_text = ""
        self.pending_chunk = ""
        self.pending_words = 0

    def feed(self, content: str = "", *, final: bool = False) -> list[str]:
        self.pending_text += content
        pattern = _FINAL_WORD_RE if final else _COMPLETE_WORD_RE
        matches = list(pattern.finditer(self.pending_text))
        consumed = 0
        chunks: list[str] = []

        for match in matches:
            token = match.group(0)
            self.pending_chunk += token
            self.pending_words += 1
            consumed = match.end()
            if self.pending_words >= self.words_per_chunk:
                chunks.append(self.pending_chunk)
                self.pending_chunk = ""
                self.pending_words = 0

        self.pending_text = self.pending_text[consumed:]
        if final:
            if self.pending_text:
                self.pending_chunk += self.pending_text
                self.pending_text = ""
            if self.pending_chunk:
                chunks.append(self.pending_chunk)
                self.pending_chunk = ""
                self.pending_words = 0
        return chunks


def iter_response_chunks(response: str):
    """Split a completed response into exact chunks containing whole words."""
    yield from _WordChunkBuffer().feed(response, final=True)


def _dedupe_repeated_opening(response: str) -> str:
    """Remove an identical opening line repeated by a tool-assisted agent run."""
    first_line, separator, remainder = response.partition("\n")
    opening = first_line.rstrip()
    if not separator or not opening:
        return response

    following = remainder.lstrip()
    if following.startswith(opening):
        after_duplicate = following[len(opening) :]
        if not after_duplicate or after_duplicate[0].isspace():
            return f"{opening}\n{after_duplicate.lstrip()}"

    if opening.lower().startswith("alex here"):
        repeated_identity = re.match(
            r"alex here,\s+(?:our|your)\s+course advisor\s*(?:—|-)\s*",
            following,
            re.IGNORECASE,
        )
        if repeated_identity:
            return f"{opening}\n{following[repeated_identity.end():].lstrip()}"
    return response


def _resolve_stream_opening(buffer: str, *, final: bool = False) -> tuple[str, bool]:
    """Hold a short opening until a possible repeated first line is resolved."""
    first_line, separator, remainder = buffer.partition("\n")
    if not separator:
        stripped = buffer.lstrip()
        if len(buffer) >= 96:
            return buffer, True
        if stripped and not (
            "Alex".startswith(stripped) or stripped.startswith("Alex")
        ):
            return buffer, True
        return (_dedupe_repeated_opening(buffer), True) if final else ("", False)

    opening = first_line.rstrip()
    following = remainder.lstrip()
    if not following:
        return (_dedupe_repeated_opening(buffer), True) if final else ("", False)
    if not final and opening.startswith(following.rstrip()):
        return "", False
    return _dedupe_repeated_opening(buffer), True


EMPTY_CONTEXT_FINGERPRINT = make_context_fingerprint([])


def _session_cache_scope(session_id: str) -> str:
    return hashlib.sha256(session_id.encode("utf-8")).hexdigest()[:24]


def _owner_cache_scope(owner_id: str) -> str:
    return hashlib.sha256(owner_id.encode("utf-8")).hexdigest()[:20]


def _cache_key(
    message: str,
    session_id: str,
    context_fingerprint: str | None,
    document_revision: int = 0,
    owner_id: str = DEFAULT_OWNER_ID,
) -> str:
    payload = {
        "version": CACHE_VERSION,
        "model": model_cache_signature(),
        "message": " ".join(message.split()),
        "context": context_fingerprint or "",
        "owner": owner_id,
        "session": session_id,
        "document_revision": document_revision,
    }
    digest = hashlib.sha256(
        json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    ).hexdigest()
    return redis_service.key(
        "llm_cache",
        _owner_cache_scope(owner_id),
        _session_cache_scope(session_id),
        digest,
    )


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
        or _TRANSIENT_FAILURE_RE.search(response)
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


def _direct_greeting_response(message: str) -> str | None:
    """Answer a plain greeting immediately without an unnecessary model call."""
    if not _GREETING_RE.fullmatch(message):
        return None
    return (
        "Hi, Alex here, Mentrex Academy's Course Advisor. I can help with "
        "courses, admissions, schedules, certifications, and learning paths. "
        "How can I help?"
    )


class AIService:
    """Session-scoped specialist execution with deterministic routing."""

    def __init__(self):
        self.specialists: dict[str, dict[str, object]] = {}
        self.specialist_last_used: dict[str, float] = {}
        self.session_last_used: dict[str, float] = {}
        self.last_agents: dict[str, str] = {}
        self.document_revisions: dict[str, int] = {}
        self._session_locks: dict[str, asyncio.Lock] = {}
        self._specialist_lock = asyncio.Lock()

    @asynccontextmanager
    async def session_guard(self, session_id: str):
        """Serialize a conversation's load/generate/persist request lifecycle."""
        self._prune_specialists()
        lock = self._session_locks.setdefault(session_id, asyncio.Lock())
        await lock.acquire()
        self.session_last_used[session_id] = time.monotonic()
        try:
            yield
        finally:
            self.session_last_used[session_id] = time.monotonic()
            lock.release()

    def _prune_specialists(self) -> None:
        now = time.monotonic()
        stale = [
            session_id
            for session_id, last_used in self.session_last_used.items()
            if now - last_used > SPECIALIST_IDLE_TTL_SECONDS
        ]
        if len(self.session_last_used) > MAX_SPECIALIST_SESSIONS:
            overflow = len(self.session_last_used) - MAX_SPECIALIST_SESSIONS
            oldest = sorted(
                self.session_last_used,
                key=self.session_last_used.get,
            )[:overflow]
            stale.extend(oldest)
        for session_id in set(stale):
            lock = self._session_locks.get(session_id)
            if lock is not None and lock.locked():
                continue
            self.specialists.pop(session_id, None)
            self.specialist_last_used.pop(session_id, None)
            self.session_last_used.pop(session_id, None)
            self._session_locks.pop(session_id, None)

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
            self.specialist_last_used[session_id] = time.monotonic()
            return

        async with self._specialist_lock:
            self._prune_specialists()
            bucket = self.specialists.setdefault(session_id, {})
            if agent_name in bucket:
                self.specialist_last_used[session_id] = time.monotonic()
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
            self.specialist_last_used[session_id] = time.monotonic()
            logger.info("Specialist ready=%s session_id=%s", agent_name, session_id)

    async def _get_specialist(self, session_id: str, agent_name: str):
        await self.initialize(session_id=session_id, agent_name=agent_name)
        return self.specialists[session_id][agent_name]

    def clear_session(self, session_id: str) -> None:
        """Release in-process and Redis state for a deleted conversation."""
        self.specialists.pop(session_id, None)
        self.specialist_last_used.pop(session_id, None)
        self.session_last_used.pop(session_id, None)
        self.last_agents.pop(session_id, None)
        self.document_revisions.pop(session_id, None)
        redis_service.delete_required(
            _session_agent_key(session_id),
            _session_context_key(session_id),
            _document_revision_key(session_id),
        )
        redis_service.delete_pattern_required(
            redis_service.key("llm_cache", "*", _session_cache_scope(session_id), "*")
        )
        redis_service.delete_pattern_required(
            redis_service.key("llm_cache", _session_cache_scope(session_id), "*")
        )
        try:
            get_agent_database().delete_session(session_id)
        except Exception as exc:
            logger.exception("Could not delete agent history - session_id=%s", session_id)
            raise RuntimeError("Agent history cleanup failed") from exc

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
            ttl_seconds=DOCUMENT_REVISION_TTL_SECONDS,
        )
        redis_service.delete_pattern(
            redis_service.key("llm_cache", "*", _session_cache_scope(session_id), "*")
        )
        redis_service.delete_pattern(
            redis_service.key("llm_cache", _session_cache_scope(session_id), "*")
        )
        return revision

    def get_session_agent(self, session_id: str) -> str | None:
        """Return the last specialist, using Redis when available."""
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

    async def _direct_mixed_advisor_response(self, message: str) -> str | None:
        """Fetch Alex and Simon's authoritative sections concurrently."""

        if not is_mixed_course_fee_request(message):
            return None

        course_response, fee_response = await asyncio.gather(
            asyncio.to_thread(
                direct_airtable_course_information_response,
                message,
            ),
            asyncio.to_thread(
                direct_airtable_fee_response,
                message,
            ),
        )
        if not fee_response:
            return None

        return (
            "### Alex — Course Advisor\n\n"
            f"{course_response}\n\n"
            "---\n\n"
            "### Simon — Financial Manager\n\n"
            f"{fee_response}"
        )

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

    def get_session_context_fingerprint(self, session_id: str) -> str | None:
        """Return Redis context for cache-first request handling."""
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
        """Persist the conversation context fingerprint in Redis."""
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
        owner_id: str = DEFAULT_OWNER_ID,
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
                owner_id,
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
        owner_id: str = DEFAULT_OWNER_ID,
    ) -> tuple[str, Agent] | None:
        """Check Redis before downstream work when session state is available."""
        context_fingerprint = self.get_session_context_fingerprint(session_id)
        if context_fingerprint is None:
            return None
        return self.get_cached_response(
            message,
            session_id,
            context_fingerprint,
            owner_id,
        )

    def set_cached_response(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None,
        response: str,
        agent: Agent,
        owner_id: str = DEFAULT_OWNER_ID,
    ) -> None:
        if not LLM_CACHE_ENABLED or not response:
            return
        if not _is_cacheable_customer_request(message) or not _is_cacheable_response(
            response
        ):
            return

        redis_service.set_json(
            _cache_key(
                message,
                session_id,
                context_fingerprint,
                self.get_document_revision(session_id),
                owner_id,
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
        owner_id: str = DEFAULT_OWNER_ID,
    ) -> tuple[str, Agent]:
        """Trace and run one selected specialist."""
        with observe_chat(
            message=message,
            session_id=session_id,
            streaming=False,
        ) as observation:
            response, agent = await self._chat(
                message,
                session_id,
                context_fingerprint,
                owner_id,
            )
            observation.update(
                output=trace_output(response),
                metadata={"agent": agent.name, "streaming": False},
            )
            return response, agent

    async def _chat(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None = None,
        owner_id: str = DEFAULT_OWNER_ID,
    ) -> tuple[str, Agent]:
        """Run one selected specialist and return its response and identity."""
        cached = await asyncio.to_thread(
            self.get_cached_response,
            message,
            session_id,
            context_fingerprint,
            owner_id,
        )
        if cached:
            return cached

        mixed_response = await self._direct_mixed_advisor_response(message)
        if mixed_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                mixed_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "chat() delivered combined Alex and Simon response - %d chars",
                len(mixed_response),
            )
            return mixed_response, selected_agent

        selected_agent = await asyncio.to_thread(
            self.select_agent,
            message,
            session_id,
        )

        direct_alex_response = (
            _direct_student_record_response(message)
            or _direct_greeting_response(message)
            if selected_agent.name == "Alex"
            else None
        )
        if direct_alex_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                direct_alex_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "chat() delivered direct Alex response - %d chars",
                len(direct_alex_response),
            )
            return direct_alex_response, selected_agent

        direct_fee_response = None
        if selected_agent.name == "Simon":
            direct_fee_response = await asyncio.to_thread(
                direct_airtable_fee_response,
                message,
            )
        if direct_fee_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                direct_fee_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "chat() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            return direct_fee_response, selected_agent

        direct_course_response = None
        if selected_agent.name == "Alex":
            direct_course_response = await asyncio.to_thread(
                direct_airtable_course_response,
                message,
            )
        if direct_course_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                direct_course_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "chat() delivered direct Airtable course response - %d chars",
                len(direct_course_response),
            )
            return direct_course_response, selected_agent

        if selected_agent.name == "Ethan":
            full_response = await self._answer_document(message, session_id)
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                full_response,
                selected_agent,
                owner_id,
            )
            return full_response, selected_agent

        specialist = await self._get_specialist(session_id, selected_agent.name)

        full_response = ""

        with observe_generation(
            message=message,
            agent_name=selected_agent.name,
        ) as generation:
            contact_authorization_service.set_current_message(session_id, message)
            try:
                async for event in specialist.arun(
                    message, stream=True, session_id=session_id
                ):
                    if isinstance(event, RunContentEvent) and event.content:
                        full_response += event.content
            finally:
                contact_authorization_service.clear_current_message(session_id)

            full_response = _dedupe_repeated_opening(full_response)
            full_response = _guard_response_for_agent(
                message,
                full_response,
                selected_agent,
            )
            generation.update(output=trace_output(full_response))

        await asyncio.to_thread(
            self.set_session_agent,
            session_id,
            selected_agent,
        )
        logger.info(
            "chat() delivered %d chars from agent=%s",
            len(full_response),
            selected_agent.name,
        )
        await asyncio.to_thread(
            self.set_cached_response,
            message,
            session_id,
            context_fingerprint,
            full_response,
            selected_agent,
            owner_id,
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
        owner_id: str = DEFAULT_OWNER_ID,
    ) -> AsyncIterator[tuple[str, Agent | None]]:
        """Trace one specialist and normalize all output to whole-word chunks."""
        response_chunks: list[str] = []
        final_agent: Agent | None = None
        word_buffer = _WordChunkBuffer()
        with observe_chat(
            message=message,
            session_id=session_id,
            streaming=True,
        ) as observation:
            async for chunk, agent in self._stream(
                message,
                session_id,
                context_fingerprint,
                owner_id,
            ):
                if chunk:
                    response_chunks.append(chunk)
                    for word_chunk in word_buffer.feed(chunk):
                        yield word_chunk, None
                if agent is not None:
                    final_agent = agent
                    for word_chunk in word_buffer.feed(final=True):
                        yield word_chunk, None
                    yield "", agent
            response = "".join(response_chunks)
            observation.update(
                output=trace_output(response),
                metadata={
                    "agent": final_agent.name if final_agent else "unknown",
                    "streaming": True,
                },
            )

    async def _stream(
        self,
        message: str,
        session_id: str,
        context_fingerprint: str | None = None,
        owner_id: str = DEFAULT_OWNER_ID,
    ) -> AsyncIterator[tuple[str, Agent | None]]:
        """Run one selected specialist and yield its content and identity."""
        cached = await asyncio.to_thread(
            self.get_cached_response,
            message,
            session_id,
            context_fingerprint,
            owner_id,
        )
        if cached:
            response, agent = cached
            for chunk in iter_response_chunks(response):
                yield chunk, None
            yield "", agent
            return

        mixed_response = await self._direct_mixed_advisor_response(message)
        if mixed_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                mixed_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "stream() delivered combined Alex and Simon response - %d chars",
                len(mixed_response),
            )
            for chunk in iter_response_chunks(mixed_response):
                yield chunk, None
            yield "", selected_agent
            return

        selected_agent = await asyncio.to_thread(
            self.select_agent,
            message,
            session_id,
        )

        direct_alex_response = (
            _direct_student_record_response(message)
            or _direct_greeting_response(message)
            if selected_agent.name == "Alex"
            else None
        )
        if direct_alex_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                direct_alex_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "stream() delivered direct Alex response - %d chars",
                len(direct_alex_response),
            )
            for chunk in iter_response_chunks(direct_alex_response):
                yield chunk, None
            yield "", selected_agent
            return

        direct_fee_response = None
        if selected_agent.name == "Simon":
            direct_fee_response = await asyncio.to_thread(
                direct_airtable_fee_response,
                message,
            )
        if direct_fee_response:
            selected_agent = AGENTS_BY_NAME["Simon"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                direct_fee_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "stream() delivered direct Airtable fee response - %d chars",
                len(direct_fee_response),
            )
            for chunk in iter_response_chunks(direct_fee_response):
                yield chunk, None
            yield "", selected_agent
            return

        direct_course_response = None
        if selected_agent.name == "Alex":
            direct_course_response = await asyncio.to_thread(
                direct_airtable_course_response,
                message,
            )
        if direct_course_response:
            selected_agent = AGENTS_BY_NAME["Alex"]
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                direct_course_response,
                selected_agent,
                owner_id,
            )
            logger.info(
                "stream() delivered direct Airtable course response - %d chars",
                len(direct_course_response),
            )
            for chunk in iter_response_chunks(direct_course_response):
                yield chunk, None
            yield "", selected_agent
            return

        if selected_agent.name == "Ethan":
            response_chunks = []
            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            async for chunk in self._stream_document(message, session_id):
                response_chunks.append(chunk)
                yield chunk, None
            full_response = "".join(response_chunks)
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                full_response,
                selected_agent,
                owner_id,
            )
            yield "", selected_agent
            return

        specialist = await self._get_specialist(session_id, selected_agent.name)

        logger.info("stream() started - message length=%d", len(message))

        full_response = ""

        if selected_agent.name != "Simon":
            opening_buffer = ""
            opening_resolved = False
            with observe_generation(
                message=message,
                agent_name=selected_agent.name,
            ) as generation:
                contact_authorization_service.set_current_message(session_id, message)
                try:
                    async for event in specialist.arun(
                        message, stream=True, session_id=session_id
                    ):
                        if isinstance(event, RunContentEvent) and event.content:
                            if opening_resolved:
                                full_response += event.content
                                yield event.content, None
                                continue

                            opening_buffer += event.content
                            opening, opening_resolved = _resolve_stream_opening(opening_buffer)
                            if opening_resolved and opening:
                                full_response += opening
                                yield opening, None
                finally:
                    contact_authorization_service.clear_current_message(session_id)

                if not opening_resolved and opening_buffer:
                    opening, _ = _resolve_stream_opening(opening_buffer, final=True)
                    full_response += opening
                    yield opening, None
                generation.update(output=trace_output(full_response))

            await asyncio.to_thread(
                self.set_session_agent,
                session_id,
                selected_agent,
            )
            if full_response:
                await asyncio.to_thread(
                    self.set_cached_response,
                    message,
                    session_id,
                    context_fingerprint,
                    full_response,
                    selected_agent,
                    owner_id,
                )
            else:
                fallback = (
                    f"{selected_agent.name} couldn't complete that response. "
                    "Please try again."
                )
                for chunk in iter_response_chunks(fallback):
                    yield chunk, None
            yield "", selected_agent
            return

        with observe_generation(
            message=message,
            agent_name=selected_agent.name,
        ) as generation:
            contact_authorization_service.set_current_message(session_id, message)
            try:
                async for event in specialist.arun(
                    message, stream=True, session_id=session_id
                ):
                    if isinstance(event, RunContentEvent) and event.content:
                        full_response += event.content
            finally:
                contact_authorization_service.clear_current_message(session_id)
            full_response = _guard_response_for_agent(
                message,
                full_response,
                selected_agent,
            )
            generation.update(output=trace_output(full_response))

        await asyncio.to_thread(
            self.set_session_agent,
            session_id,
            selected_agent,
        )

        if full_response:
            for chunk in iter_response_chunks(full_response):
                yield chunk, None
            await asyncio.to_thread(
                self.set_cached_response,
                message,
                session_id,
                context_fingerprint,
                full_response,
                selected_agent,
                owner_id,
            )
        else:
            fallback = (
                f"{selected_agent.name} couldn't complete that response. "
                "Please try again."
            )
            for chunk in iter_response_chunks(fallback):
                yield chunk, None
        yield "", selected_agent


# Global singleton shared across all FastAPI requests.
ai_service = AIService()
