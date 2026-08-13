"""Deterministic responsibility routing for the three specialist agents."""

from __future__ import annotations

import re
from typing import Literal, cast

AgentName = Literal["Alex", "Simon", "Ethan"]

_PDF_RE = re.compile(
    r"\b(pdf|document|attachment|attached|uploaded|upload|report|brochure|resume|"
    r"cv|transcript|manual|handbook|file content|"
    r"from (?:the|my|this) file|in (?:the|my|this) file)\b",
    re.IGNORECASE,
)
_FINANCIAL_RE = re.compile(
    r"\b(fee|fees|price|pricing|cost|tuition|duration|emi|installment|"
    r"instalment|discount|scholarship|payment|pay|afford|affordable|budget|"
    r"financing|charge|charges|refund|invoice|receipt|how much|total amount|"
    r"callback|call back|call me|contact me|contact request|talk to (?:a )?human|"
    r"speak to (?:a )?(?:person|human|counselor|counsellor|team)|"
    r"someone (?:to )?call me)\b",
    re.IGNORECASE,
)
_CONTACT_REQUEST_RE = re.compile(
    r"\b(book|arrange|schedule|request|need|want|please)\b.*\b(consultation|"
    r"counselling|counseling|counsellor|counselor|advisor|call|phone call)\b|"
    r"\b(reach out|get in touch|ring me|phone me)\b",
    re.IGNORECASE,
)
_COURSE_RE = re.compile(
    r"\b(course|courses|program|programme|syllabus|curriculum|admissions?|"
    r"enrollment|enrolment|batch|schedule|certification|certificate|career|"
    r"learning path|student service|placement|trainer|academy|learn|study|"
    r"what to choose|which one should i choose|recommend|teach|subjects?|"
    r"topics?|eligibility|eligible|apply|join|classes|start date|job)\b",
    re.IGNORECASE,
)
_FEE_REQUEST_RE = re.compile(
    r"\b(fee|fees|price|pricing|cost|tuition)\b",
    re.IGNORECASE,
)
_COURSE_INFORMATION_RE = re.compile(
    r"\b(tell me about|describe|explain|overview|details?|information|"
    r"curriculum|syllabus|subjects?|topics?|what (?:will|do) i learn)\b",
    re.IGNORECASE,
)
_COURSE_LIST_RE = re.compile(
    r"\b(list|show|share|available|offer|offered|providing|provide)\b.*"
    r"\b(courses|programs|programmes)\b|"
    r"\b(courses|programs|programmes)\b.*"
    r"\b(list|show|share|available|offer|offered|providing|provide)\b",
    re.IGNORECASE,
)
_STUDENT_RECORD_RE = re.compile(
    r"\b(students?|learners?)\b.*\b(details?|records?|profile|profiles?|info|"
    r"information|data|id|ids?)\b|"
    r"\b(details?|records?|profile|profiles?|info|information|data)\b.*\b"
    r"(students?|learners?)\b",
    re.IGNORECASE,
)
_EMAIL_RE = re.compile(r"[\w.+-]+@[\w.-]+\.\w+")
_PHONE_RE = re.compile(r"(?:^|\s)\+?\d[\d\s().-]{7,}\d(?:\s|$)")


def is_mixed_course_fee_request(message: str) -> bool:
    """Return whether one request explicitly asks for course and fee details.

    A plain phrase such as ``AI course fee`` remains a Simon-only fee lookup.
    The combined path is reserved for messages that also ask for course
    information, curriculum, an overview, or the available course list.
    Document questions remain exclusively owned by Ethan.
    """

    normalized = " ".join(message.split())
    if _PDF_RE.search(normalized) or not _FEE_REQUEST_RE.search(normalized):
        return False
    if not _COURSE_RE.search(normalized):
        return False
    return bool(
        _COURSE_INFORMATION_RE.search(normalized)
        or _COURSE_LIST_RE.search(normalized)
    )


def route_agent(message: str, previous_agent: str | None = None) -> AgentName:
    """Choose exactly one specialist from explicit intent and conversation state.

    Explicit document intent wins because document answers must remain grounded in
    the uploaded PDF. Financial intent then routes to Simon, while academy/course
    requests route to Alex. Short follow-ups stay with the previous specialist.
    """

    normalized = " ".join(message.split())

    if _PDF_RE.search(normalized):
        return "Ethan"
    if _FINANCIAL_RE.search(normalized) or _CONTACT_REQUEST_RE.search(normalized):
        return "Simon"
    if _STUDENT_RECORD_RE.search(normalized):
        return "Alex"
    if _COURSE_RE.search(normalized):
        return "Alex"

    if previous_agent in {"Alex", "Simon", "Ethan"}:
        if previous_agent == "Simon" and (
            _EMAIL_RE.search(normalized) or _PHONE_RE.search(normalized)
        ):
            return "Simon"
        return cast(AgentName, previous_agent)

    # Alex owns greetings, general academy questions, and safe out-of-scope replies.
    return "Alex"
