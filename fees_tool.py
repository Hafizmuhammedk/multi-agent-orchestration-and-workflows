import sqlite3

DB_PATH = r"C:\customer-content-sales-agents\fees.db"


def lookup_fee(course_name: str) -> str:
    query = course_name.strip().lower()

    try:
        conn = sqlite3.connect(DB_PATH)
        cursor = conn.cursor()
        cursor.execute("SELECT course_name, aliases, duration, fee FROM courses")
        rows = cursor.fetchall()
        conn.close()
    except Exception as e:
        print(f"[internal] DB error in lookup_fee: {e}")
        return "NOT_FOUND: Database error occurred."

    matched_course = None
    matched_rows = []

    for course_name_db, aliases, duration, fee in rows:
        alias_list = [a.strip().lower() for a in aliases.split(",")] if aliases else []
        if query == course_name_db.lower() or query in alias_list or course_name_db.lower() in query:
            matched_course = course_name_db
            matched_rows.append((duration, fee))

    if not matched_rows:
        return "NOT_FOUND: No official fee information exists for this course name."

    lines = [f"Official fee information for {matched_course}:"]
    for duration, fee in matched_rows:
        lines.append(f"- {duration}: {fee}")
    return "\n".join(lines)