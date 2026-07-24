import sqlite3
from pathlib import Path

from airtable_source import get_records, normalize_token, split_aliases, text_value
from logger import get_logger

logger = get_logger(__name__)

# Absolute path - works regardless of which directory the server is run from.
DB_PATH = str(Path(__file__).parent / "fees.db")
_FEE_TABLES = ("Fees", "fees", "fee", "course_fees", "Course Fees")


def lookup_fee(course_name: str) -> str:
    query = course_name.strip().lower()
    logger.debug("lookup_fee called - query=%r", query)

    airtable_result = _lookup_fee_from_airtable(query)
    if airtable_result:
        return airtable_result

    logger.info("Falling back to local fees DB for query=%r", query)
    return _lookup_fee_from_sqlite(query)


def _lookup_fee_from_airtable(query: str) -> str:
    records = get_records("AIRTABLE_FEES_TABLE", _FEE_TABLES)
    if not records:
        return ""

    matched_course = None
    matched_rows = []
    normalized_query = normalize_token(query)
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
        normalized_names = [normalize_token(value) for value in searchable]

        if (
            normalized_query in normalized_names
            or normalize_token(course_name_db) in normalized_query
            or any(alias and alias in normalized_query for alias in normalized_names[1:])
        ):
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
    for duration, fee in matched_rows:
        lines.append(f"- {duration}: {fee}")
    return "\n".join(lines)


def _lookup_fee_from_sqlite(query: str) -> str:
    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT course_name, aliases, duration, fee FROM courses")
        rows = cursor.fetchall()
        conn.close()
        logger.debug("Fetched %d rows from fees DB", len(rows))
    except Exception as e:
        logger.error("DB error in lookup_fee: %s", e, exc_info=True)
        return "NOT_FOUND: Database error occurred."

    matched_course = None
    matched_rows = []

    for course_name_db, aliases, duration, fee in rows:
        alias_list = [a.strip().lower() for a in aliases.split(",")] if aliases else []
        if query == course_name_db.lower() or query in alias_list or course_name_db.lower() in query:
            matched_course = course_name_db
            matched_rows.append((duration, fee))

    if not matched_rows:
        logger.warning("No fee match found for query=%r", query)
        return "NOT_FOUND: No official fee information exists for this course name."

    logger.info("Fee match found - course=%s, %d option(s)", matched_course, len(matched_rows))
    lines = [f"Official fee information for {matched_course}:"]
    for duration, fee in matched_rows:
        lines.append(f"- {duration}: {fee}")
    return "\n".join(lines)
