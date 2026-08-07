import re

from app.core.logger import get_logger
from app.tools.airtable_source import (
    get_records,
    normalize_token,
    split_aliases,
    text_value,
)

logger = get_logger(__name__)

_FEE_TABLES = ("Fees", "fees", "fee", "course_fees", "Course Fees")
_ALL_FEES_RE = re.compile(
    r"\b(all|every|available|list|show|share)\b.*\b("
    r"fee|fees|price|pricing|cost|tuition|payment|payments|plan|plans"
    r")\b|\b(fee|fees|price|pricing|cost|tuition|payment|payments|plan|plans)"
    r"\b.*\b(all|every|available|list|show|share)\b",
    re.IGNORECASE,
)


def lookup_fee(course_name: str) -> str:
    query = course_name.strip().lower()
    logger.debug("lookup_fee called - query_length=%d", len(query))

    airtable_result = _lookup_fee_from_airtable(query)
    if airtable_result:
        return airtable_result

    logger.warning("Airtable fee lookup unavailable - query_length=%d", len(query))
    return "NOT_FOUND: Official fee information is currently unavailable."


def _lookup_fee_from_airtable(query: str) -> str:
    records = get_records(
        "AIRTABLE_FEES_TABLE",
        _FEE_TABLES,
        cache_ttl_seconds=10,
    )
    if not records:
        return ""

    matched_course = None
    matched_rows = []
    all_fee_rows = []
    normalized_query = _course_key(query)
    has_fee_rows = False

    for fields in records:
        course_name_db = text_value(fields, "course_name", "course name", "course", "name")
        aliases = split_aliases(text_value(fields, "aliases", "alias", "keywords", "search terms"))
        duration = text_value(fields, "duration", "course_duration", "course duration", "plan")
        fee = text_value(fields, "fee", "fees", "price", "amount", "tuition")

        if not course_name_db or not fee:
            continue
        has_fee_rows = True
        all_fee_rows.append((course_name_db, duration or "Duration not specified", fee))

        searchable = [course_name_db, *aliases]
        normalized_names = [_course_key(value) for value in searchable]

        if any(_contains_course_name(normalized_query, name) for name in normalized_names):
            matched_course = course_name_db
            matched_rows.append((duration or "Duration not specified", fee))

    if not has_fee_rows:
        logger.warning("Airtable fee table did not contain recognizable fee rows")
        return ""

    if _is_all_fees_query(query):
        logger.info("All-course fee information requested - %d row(s)", len(all_fee_rows))
        return _format_all_fee_rows(all_fee_rows)

    if not matched_rows:
        logger.warning("No Airtable fee match found - query_length=%d", len(query))
        return "NOT_FOUND: No official fee information exists for this course name."

    logger.info("Airtable fee match found - course=%s, %d option(s)", matched_course, len(matched_rows))
    lines = [f"Official fee information for {matched_course}:"]
    for duration, fee in sorted(matched_rows, key=lambda row: _duration_sort_key(row[0])):
        lines.append(f"- {duration}: {fee}")
    return "\n".join(lines)


def _is_all_fees_query(query: str) -> bool:
    return bool(_ALL_FEES_RE.search(query))


def _format_all_fee_rows(rows: list[tuple[str, str, str]]) -> str:
    grouped: dict[str, list[tuple[str, str]]] = {}
    for course_name, duration, fee in rows:
        grouped.setdefault(course_name, []).append((duration, fee))

    lines = ["Official fee information for available courses:"]
    for course_name in sorted(grouped):
        lines.append(f"\n{course_name}:")
        for duration, fee in sorted(grouped[course_name], key=lambda row: _duration_sort_key(row[0])):
            lines.append(f"- {duration}: {fee}")
    return "\n".join(lines)


def _course_key(value: str) -> str:
    """Normalize full course names and their common abbreviations to one key."""
    normalized = normalize_token(value)
    phrase_aliases = (
        (r"\bartificial intelligence\b", "ai"),
        (r"\bdata science\b", "ds"),
        (r"\bmachine learning\b", "ml"),
        (r"\bweb development\b", "webdev"),
    )
    for pattern, abbreviation in phrase_aliases:
        normalized = re.sub(pattern, abbreviation, normalized)
    normalized = re.sub(r"[^a-z0-9]+", " ", normalized)
    return " ".join(normalized.split())


def _contains_course_name(query: str, candidate: str) -> bool:
    """Match an Airtable name/alias as a complete phrase inside the query."""
    if not query or not candidate:
        return False
    return f" {candidate} " in f" {query} "


def _duration_sort_key(duration: str) -> tuple[float, str]:
    match = re.search(r"(\d+(?:\.\d+)?)\s*(month|year)", duration.lower())
    if not match:
        return (float("inf"), duration.lower())
    quantity = float(match.group(1))
    months = quantity * 12 if match.group(2) == "year" else quantity
    return (months, duration.lower())
