"""Optional, privacy-aware Langfuse tracing helpers."""

import os
import re
from contextlib import contextmanager
from functools import lru_cache
from typing import Any, Iterator

from app.core.logger import get_logger

logger = get_logger(__name__)
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w.-]+\.\w+")
_PHONE_RE = re.compile(r"(?<!\w)\+?\d[\d\s().-]{7,}\d(?!\w)")
_IDENTIFIER_RE = re.compile(
    r"(?i)\b(?:api[_ -]?key|token|password|secret|account(?: number)?|"
    r"student id|customer id|transaction id)\s*[:=#-]?\s*\S+"
)
_LABELED_PII_RE = re.compile(
    r"(?i)\b(?:full name|date of birth|dob|passport(?: number)?|government id|"
    r"card number|bank account|upi id|home address|mailing address|postal address|"
    r"street address)\s*(?::|=|#|-|\bis\b)\s*[^\n,;]+"
)
_ADDRESS_RE = re.compile(
    r"(?i)\b\d{1,6}\s+[A-Za-z0-9 .'-]{2,60}\s(?:street|st|road|rd|avenue|ave|"
    r"lane|ln|drive|dr|boulevard|blvd)\b"
)


def _env_flag(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() not in {"0", "false", "no", "off"}


def langfuse_enabled() -> bool:
    """Enable tracing only when explicitly allowed and both keys are present."""
    return (
        _env_flag("LANGFUSE_ENABLED", True)
        and bool(os.getenv("LANGFUSE_PUBLIC_KEY", "").strip())
        and bool(os.getenv("LANGFUSE_SECRET_KEY", "").strip())
    )


def capture_content_enabled() -> bool:
    """Return whether prompts, document context, and outputs may be exported."""
    return langfuse_enabled() and _env_flag("LANGFUSE_CAPTURE_CONTENT", False)


def document_capture_enabled() -> bool:
    """Require a separate explicit opt-in before exporting PDF context."""
    return capture_content_enabled() and _env_flag(
        "LANGFUSE_CAPTURE_DOCUMENT_CONTENT",
        False,
    )


def redact_sensitive_content(value: str) -> str:
    redacted = _EMAIL_RE.sub("[REDACTED_EMAIL]", value)
    redacted = _PHONE_RE.sub("[REDACTED_PHONE]", redacted)
    redacted = _IDENTIFIER_RE.sub("[REDACTED_IDENTIFIER]", redacted)
    redacted = _LABELED_PII_RE.sub("[REDACTED_PII]", redacted)
    return _ADDRESS_RE.sub("[REDACTED_ADDRESS]", redacted)


@lru_cache(maxsize=1)
def get_langfuse_client():
    """Create the SDK client lazily so an unconfigured app remains quiet."""
    if not langfuse_enabled():
        return None
    try:
        from langfuse import get_client

        return get_client()
    except Exception:
        logger.exception("Langfuse initialization failed; tracing is disabled")
        return None


class _NoOpObservation:
    def update(self, **_kwargs: Any) -> None:
        return None


def trace_input(message: str) -> dict[str, Any]:
    if capture_content_enabled():
        return {"message": redact_sensitive_content(message)}
    return {"message_chars": len(message)}


def trace_output(response: str) -> dict[str, Any]:
    if capture_content_enabled():
        return {"response": redact_sensitive_content(response)}
    return {"response_chars": len(response)}


@contextmanager
def observe_chat(
    *,
    message: str,
    session_id: str,
    streaming: bool,
) -> Iterator[Any]:
    """Create one root trace for a chat request without requiring Langfuse."""
    client = get_langfuse_client()
    if client is None:
        yield _NoOpObservation()
        return

    try:
        from langfuse import propagate_attributes

        observation_context = client.start_as_current_observation(
            name="mentrex-chat",
            as_type="agent",
            input=trace_input(message),
            metadata={"streaming": streaming},
        )
        propagation_context = propagate_attributes(
            trace_name="mentrex-chat",
            session_id=session_id,
            tags=["backend", "chat"],
            metadata={"streaming": streaming},
            environment=os.getenv("APP_ENV", "development"),
        )
    except Exception:
        logger.exception("Langfuse tracing failed; chat execution will continue")
        yield _NoOpObservation()
        return

    with observation_context as observation:
        with propagation_context:
            yield observation


@contextmanager
def observe_generation(*, message: str, agent_name: str) -> Iterator[Any]:
    """Create a nested generation for an Agno specialist model call."""
    client = get_langfuse_client()
    if client is None:
        yield _NoOpObservation()
        return

    try:
        observation_context = client.start_as_current_observation(
            name=f"{agent_name.lower()}-generation",
            as_type="generation",
            input=trace_input(message),
            model=os.getenv("model") or None,
            metadata={"agent": agent_name, "framework": "agno"},
        )
    except Exception:
        logger.exception("Langfuse generation tracing failed; execution will continue")
        yield _NoOpObservation()
        return

    with observation_context as observation:
        yield observation


def langchain_callbacks() -> list[Any]:
    """Attach RAG callbacks only when exporting document content is allowed."""
    if not document_capture_enabled():
        return []
    try:
        from langfuse.langchain import CallbackHandler

        return [CallbackHandler()]
    except Exception:
        logger.exception("Langfuse LangChain callback initialization failed")
        return []


def flush_langfuse() -> None:
    """Flush queued observations during application shutdown."""
    client = get_langfuse_client()
    if client is None:
        return
    try:
        client.flush()
    except Exception:
        logger.exception("Langfuse flush failed during shutdown")
