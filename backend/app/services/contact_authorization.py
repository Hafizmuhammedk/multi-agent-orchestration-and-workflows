"""Deterministic authorization for model-requested contact submissions."""

from __future__ import annotations

import hashlib
import re
import threading

from app.services.conversation_store import conversation_store

_EMAIL_RE = re.compile(r"^[\w.+-]+@[\w.-]+\.\w+$")
_CONFIRM_RE = re.compile(
    r"^\s*(?:yes(?:\s*,?\s*(?:i\s+)?confirm)?|confirm(?:ed)?|conform|proceed|"
    r"submit(?: it)?|send(?: it)?)\s*[.!]?\s*$",
    re.IGNORECASE,
)
_NAME_RE = re.compile(r"^[A-Za-z][A-Za-z .'-]{1,99}$")


def _normalized(value: str) -> str:
    return " ".join(value.casefold().split())


def _digits(value: str) -> str:
    return "".join(character for character in value if character.isdigit())


class ContactAuthorizationService:
    """Require explicit confirmation, a prior recap, and idempotent submission."""

    def __init__(self) -> None:
        self._current_messages: dict[str, str] = {}
        self._lock = threading.RLock()

    def set_current_message(self, session_id: str, message: str) -> None:
        with self._lock:
            self._current_messages[session_id] = message

    def clear_current_message(self, session_id: str) -> None:
        with self._lock:
            self._current_messages.pop(session_id, None)

    def authorize(
        self,
        session_id: str,
        *,
        full_name: str,
        phone_number: str,
        email_address: str,
        reason_for_contact: str,
    ) -> tuple[bool, str | None]:
        fields = (full_name, phone_number, email_address, reason_for_contact)
        if any(not isinstance(item, str) or not item.strip() for item in fields):
            return False, None
        if not _NAME_RE.fullmatch(full_name.strip()):
            return False, None
        phone_digits = _digits(phone_number)
        if not 8 <= len(phone_digits) <= 15:
            return False, None
        if not _EMAIL_RE.fullmatch(email_address.strip()) or len(email_address) > 254:
            return False, None
        if not 3 <= len(reason_for_contact.strip()) <= 500:
            return False, None

        with self._lock:
            current_message = self._current_messages.get(session_id, "")
        if not _CONFIRM_RE.fullmatch(current_message):
            return False, None

        try:
            conversation = conversation_store.get_internal(session_id)
        except KeyError:
            return False, None
        recap = next(
            (
                message.content
                for message in reversed(conversation.messages)
                if message.role == "assistant"
            ),
            "",
        )
        normalized_recap = _normalized(recap)
        if not recap or not all(
            value in normalized_recap
            for value in (
                _normalized(full_name),
                _normalized(email_address),
                _normalized(reason_for_contact),
            )
        ):
            return False, None
        if phone_digits not in _digits(recap):
            return False, None

        fingerprint = hashlib.sha256(
            "\x1f".join(
                (
                    session_id,
                    _normalized(full_name),
                    phone_digits,
                    _normalized(email_address),
                    _normalized(reason_for_contact),
                )
            ).encode("utf-8")
        ).hexdigest()
        if not conversation_store.claim_contact_submission(session_id, fingerprint):
            return False, fingerprint
        return True, fingerprint


contact_authorization_service = ContactAuthorizationService()
