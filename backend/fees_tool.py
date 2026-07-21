import sqlite3
from pathlib import Path
from logger import get_logger

logger = get_logger(__name__)

# Absolute path — works regardless of which directory the server is run from
DB_PATH = str(Path(__file__).parent / "fees.db")


def lookup_fee(course_name: str) -> str:
    query = course_name.strip().lower()
    logger.debug("lookup_fee called - query=%r", query)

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
