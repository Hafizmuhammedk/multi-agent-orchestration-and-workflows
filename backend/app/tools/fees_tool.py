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


def lookup_fee(course_name: str) -> str:
    query = course_name.strip().lower()
    logger.debug("lookup_fee called - query=%r", query)

    airtable_result = _lookup_fee_from_airtable(query)
    if airtable_result:
        return airtable_result

    logger.warning("Airtable fee lookup unavailable for query=%r", query)
    return "NOT_FOUND: Official fee information is unavailable in Airtable."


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

        searchable = [course_name_db, *aliases]
        normalized_names = [_course_key(value) for value in searchable]

        if any(_contains_course_name(normalized_query, name) for name in normalized_names):
            matched_course = course_name_db
            matched_rows.append((duration or "Duration not specified", fee))

    if not has_fee_rows:
        logger.warning("Airtable fee table did not contain recognizable fee rows")
        return ""

    if not matched_rows:
        logger.warning("No Airtable fee match found for query=%r", query)
        return "NOT_FOUND: No official fee information exists for this course name."

    logger.info("Airtable fee match found - course=%s, %d option(s)", matched_course, len(matched_rows))
    lines = [f"Official fee information for {matched_course}:"]
    for duration, fee in sorted(matched_rows, key=lambda row: _duration_sort_key(row[0])):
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
