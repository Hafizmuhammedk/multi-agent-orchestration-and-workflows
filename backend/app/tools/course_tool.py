"""
course_tool.py - Course Knowledge Tool for Alex
=================================================

Reads Airtable course records and exposes them as callable tool functions
that Alex can invoke. This approach is reliable in both standalone
and Agno Team route mode (unlike Skills/LocalSkills which can fail
in team context injection).

Note: Each function accepts an optional `query` parameter so that
LLMs that pass null/empty arguments don't cause JSON parsing errors.
"""

import re

from app.core.logger import get_logger
from app.tools.airtable_source import (
    get_records,
    normalize_token,
    split_aliases,
    strip_frontmatter,
    text_value,
)

logger = get_logger(__name__)

_COURSE_TABLES = ("tbl4nPUxXmg2pmgLX", "courses", "course", "Course Skills")
_DETAIL_FIELDS = (
    "content",
    "body",
    "skill_md",
    "skill.md",
    "markdown",
    "details",  
    "detail",
    "syllabus",
    "curriculum",
    "description",
)
_DIRECT_COURSE_LIST_RE = re.compile(
    r"\b(what|which)\b.*\b(courses|couses|corses|programs|programmes)\b|"
    r"\b(list|show|share)\b.*\b(courses|couses|corses|programs|programmes)\b|"
    r"\b(courses|couses|corses|programs|programmes)\b.*"
    r"\b(available|offer|offered|providing|provide)\b",
    re.IGNORECASE,
)


def _read_skill(folder: str) -> str:
    """Read and return course knowledge from Airtable."""
    airtable_content = _read_airtable_skill(folder)
    if airtable_content:
        return airtable_content

    logger.warning("Airtable course information unavailable for folder=%s", folder)
    return "Information not available."


def _read_airtable_skill(folder: str) -> str:
    records = get_records("AIRTABLE_COURSES_TABLE", _COURSE_TABLES)
    if not records:
        return ""

    if folder == "courses":
        explicit_skill = _find_skill_record(records, folder)
        if explicit_skill:
            return explicit_skill
        course_list = _format_course_list(records)
        return "" if course_list == "Information not available." else course_list

    course = _find_course_record(records, folder)
    if not course:
        logger.warning("No Airtable course match found for folder=%s", folder)
        return "Information not available." if _has_course_rows(records) else ""

    detail = _record_detail(course)
    if detail:
        return detail

    course_name = text_value(course, "course_name", "course name", "course", "name", "title")
    description = text_value(course, "description", "short description", "summary")
    if course_name and description:
        return f"# {course_name}\n\n{description}"
    if course_name:
        return f"# {course_name}"
    return "Information not available."


def _find_skill_record(records: list[dict], folder: str) -> str:
    normalized_folder = normalize_token(folder)
    for fields in records:
        key = text_value(fields, "folder", "slug", "skill", "skill_name", "skill name", "name", "title")
        if normalize_token(key) == normalized_folder:
            detail = _record_detail(fields)
            if detail:
                return detail
    return ""


def _find_course_record(records: list[dict], folder: str):
    normalized_folder = _course_lookup_key(folder)
    for fields in records:
        if not _is_active_course(fields):
            continue
        names = [
            text_value(fields, "folder", "slug", "course_slug", "course slug"),
            text_value(fields, "course_name", "course name", "course", "name", "title"),
        ]
        normalized_names = [_course_lookup_key(name) for name in names if name]
        if normalized_folder in normalized_names:
            return fields

    folder_words = normalized_folder.split()
    for fields in records:
        if not _is_active_course(fields):
            continue
        course_name = text_value(fields, "course_name", "course name", "course", "name", "title")
        normalized_name = _course_lookup_key(course_name)
        if folder_words and all(word in normalized_name for word in folder_words):
            return fields
    return None


def _course_lookup_key(value: str) -> str:
    """Normalize configured slugs and Airtable course names to the same key."""
    normalized = normalize_token(value)
    normalized = re.sub(r"\bai\b", "artificial intelligence", normalized)
    normalized = re.sub(r"\bml\b", "machine learning", normalized)
    normalized = re.sub(r"\bds\b", "data science", normalized)
    return " ".join(normalized.split())


def _record_detail(fields: dict) -> str:
    for field_name in _DETAIL_FIELDS:
        value = text_value(fields, field_name)
        if value:
            return strip_frontmatter(value)
    return ""


def _format_course_list(records: list[dict]) -> str:
    lines = ["### courses"]
    seen = set()

    for fields in records:
        if not _is_active_course(fields):
            continue
        course_name = text_value(fields, "course_name", "course name", "course", "name", "title")
        description = text_value(fields, "description", "short description", "summary")
        if not course_name or normalize_token(course_name) in seen:
            continue

        seen.add(normalize_token(course_name))
        lines.append("")
        lines.append(f"### {course_name}")
        if description:
            lines.append(f"description: {description}")

    if len(lines) == 1:
        return "Information not available."
    return "\n".join(lines)


def _has_course_rows(records: list[dict]) -> bool:
    for fields in records:
        if not _is_active_course(fields):
            continue
        if text_value(fields, "course_name", "course name", "course", "name", "title"):
            return True
    return False


def _is_active_course(fields: dict) -> bool:
    status = text_value(fields, "status")
    return not status or normalize_token(status) == "active"


def get_all_courses(query: str = "") -> str:
    """Return a list of all courses offered by Mentrex Academy with descriptions.

    Call this when the user asks what courses are available,
    what Mentrex Academy offers, or any general question about courses.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("courses")


def direct_airtable_course_response(user_message: str) -> str | None:
    """Answer clear course-list requests directly from Airtable without an LLM."""
    if not _DIRECT_COURSE_LIST_RE.search(user_message):
        return None

    course_result = get_all_courses(user_message)
    if course_result == "Information not available.":
        return (
            "Alex here - the course list is temporarily unavailable. "
            "Please try again shortly or contact Mentrex Academy for assistance."
        )

    logger.info("Direct Airtable course-list response delivered")
    return f"Alex here - these are the available courses:\n\n{course_result}"


def direct_airtable_course_information_response(user_message: str) -> str:
    """Return verified course information for a mixed course-and-fee request."""

    list_response = direct_airtable_course_response(user_message)
    if list_response:
        return list_response

    records = get_records("AIRTABLE_COURSES_TABLE", _COURSE_TABLES)
    if not records:
        return (
            "Alex here - the course information is temporarily unavailable. "
            "Please try again shortly or contact Mentrex Academy for assistance."
        )

    course = _find_course_record_for_query(records, user_message)
    if not course:
        return (
            "Alex here - please confirm the exact course title so I can share "
            "the correct official course information."
        )

    detail = _record_detail(course)
    course_name = text_value(
        course,
        "course_name",
        "course name",
        "course",
        "name",
        "title",
    )
    description = text_value(course, "description", "short description", "summary")
    if not detail and course_name and description:
        detail = f"# {course_name}\n\n{description}"
    elif not detail and course_name:
        detail = f"# {course_name}"

    if not detail:
        return (
            "Alex here - official details for that course are temporarily "
            "unavailable. Please contact Mentrex Academy for assistance."
        )

    logger.info("Direct Airtable course-detail response delivered")
    return f"Alex here - here's the official course information:\n\n{detail}"


def _find_course_record_for_query(records: list[dict], query: str):
    """Match one unambiguous active course name or alias inside a request."""

    normalized_query = _course_lookup_key(query)
    matches: list[tuple[int, dict]] = []

    for fields in records:
        if not _is_active_course(fields):
            continue
        names = [
            text_value(fields, "folder", "slug", "course_slug", "course slug"),
            text_value(
                fields,
                "course_name",
                "course name",
                "course",
                "name",
                "title",
            ),
            *split_aliases(
                text_value(fields, "aliases", "alias", "keywords", "search terms")
            ),
        ]
        candidate_lengths = [
            len(candidate.split())
            for name in names
            if (candidate := _course_lookup_key(name))
            and f" {candidate} " in f" {normalized_query} "
        ]
        if candidate_lengths:
            matches.append((max(candidate_lengths), fields))

    if not matches:
        return None
    best_score = max(score for score, _ in matches)
    best_matches = [fields for score, fields in matches if score == best_score]
    return best_matches[0] if len(best_matches) == 1 else None


def get_ai_data_science_info(query: str = "") -> str:
    """Return detailed information about the AI & Data Science course.

    Call this when the user asks about the AI and Data Science course,
    its curriculum, tools, career paths, or learning roadmap.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("ai-and-data-science")


def get_ai_machine_learning_info(query: str = "") -> str:
    """Return detailed information about the AI & Machine Learning course.

    Call this when the user asks about the AI and Machine Learning course,
    its curriculum, algorithms, deep learning topics, or learning roadmap.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("ai-and-machine-learning")


def get_web_development_info(query: str = "") -> str:
    """Return detailed information about the Web Development course.

    Call this when the user asks about the Web Development course,
    frontend, backend, full stack, frameworks, or learning roadmap.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("web-development")
