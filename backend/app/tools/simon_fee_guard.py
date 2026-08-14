"""Guards financial answers so fees come only from Airtable."""

from __future__ import annotations

import re

from app.core.logger import get_logger
from app.tools.fees_tool import lookup_fee

logger = get_logger(__name__)

_FINANCIAL_DETAIL_RE = re.compile(
    r"(₹|rs\.?|inr|fee|fees|price|pricing|amount|duration|month|months|year|"
    r"years|emi|installment|payment|discount|scholarship|lakh|lakhs)",
    re.IGNORECASE,
)
_NUMBER_RE = re.compile(r"\d")
_DIRECT_FEE_REQUEST_RE = re.compile(
    r"\b(fee|fees|price|prices|pricing|cost|costs|tuition|charge|charges|"
    r"amount|how much)\b",
    re.IGNORECASE,
)
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w.-]+\.\w+")
_PHONE_RE = re.compile(r"\b(?:\+?\d[\d\s().-]{7,}\d)\b")
_CONTACT_FLOW_RE = re.compile(
    r"\b(callback|call\s*back|contact|phone|email|mail|reason|name)\b",
    re.IGNORECASE,
)


def direct_airtable_fee_response(user_message: str) -> str | None:
    """Answer clear fee requests directly from Airtable before model routing."""

    if _looks_like_contact_flow_message(user_message):
        return None

    if not _DIRECT_FEE_REQUEST_RE.search(user_message):
        return None

    fee_result = lookup_fee(user_message)
    if fee_result.startswith("NOT_FOUND:"):
        logger.warning(
            "Direct Airtable fee lookup had no match - query_length=%d",
            len(user_message),
        )
        return _unavailable_fee_response()

    logger.info(
        "Direct Airtable fee response delivered - query_length=%d",
        len(user_message),
    )
    return _format_fee_response(fee_result)


def guard_financial_response(user_message: str, response: str) -> tuple[str, bool]:
    """Replace concrete financial details with Airtable-only output.

    When any specialist returns fee/duration/payment-style details with numbers
    or currency, re-check Airtable using the latest user message. The final
    answer is either exact Airtable fee output or a safe unavailable message.
    """

    if _looks_like_contact_flow_message(user_message):
        return response, False

    if not _looks_like_financial_detail(response):
        return response, False

    fee_result = lookup_fee(user_message)
    if fee_result.startswith("NOT_FOUND:"):
        logger.warning(
            "Blocked non-Airtable financial response - query_length=%d",
            len(user_message),
        )
        return _unavailable_fee_response(), True

    logger.info("Replacing financial response with Airtable-only fee output")
    return _format_fee_response(fee_result), True


def guard_simon_fee_response(user_message: str, response: str) -> str:
    """Backward-compatible wrapper for Simon-only call sites."""

    guarded_response, _ = guard_financial_response(user_message, response)
    return guarded_response


def _looks_like_financial_detail(text: str) -> bool:
    """True only when the response contains concrete financial-style details."""

    return bool(_FINANCIAL_DETAIL_RE.search(text) and _NUMBER_RE.search(text))


def _looks_like_contact_flow_message(text: str) -> bool:
    """Detect callback/contact details so fee guards do not interrupt collection."""

    has_contact_field = bool(_EMAIL_RE.search(text) or _PHONE_RE.search(text))
    has_contact_word = bool(_CONTACT_FLOW_RE.search(text))
    return has_contact_field and has_contact_word


def _format_fee_response(fee_result: str) -> str:
    return f"Simon here - here's the official fee information:\n\n{fee_result}"


def _unavailable_fee_response() -> str:
    return (
        "Simon here - please confirm the exact course title so I can share "
        "the correct official fee details, or I can arrange a callback so "
        "the Mentrex Academy team can help you."
    )
