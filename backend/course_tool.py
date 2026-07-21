"""
course_tool.py - Course Knowledge Tool for Alex
=================================================

Reads course skill files and exposes them as callable tool functions
that Alex can invoke. This approach is reliable in both standalone
and Agno Team route mode (unlike Skills/LocalSkills which can fail
in team context injection).

Note: Each function accepts an optional `query` parameter so that
LLMs that pass null/empty arguments don't cause JSON parsing errors.
"""

from pathlib import Path

# Base directory of the skill files (absolute, relative to this file)
_SKILLS_DIR = Path(__file__).parent / "agent1sk" / "SKILLS"


def _read_skill(folder: str) -> str:
    """Read and return the body content of a SKILL.md file."""
    skill_file = _SKILLS_DIR / folder / "SKILL.md"
    if skill_file.exists():
        content = skill_file.read_text(encoding="utf-8")
        lines = content.split("\n")
        if lines[0].strip() == "---":
            end = next((i for i, l in enumerate(lines[1:], 1) if l.strip() == "---"), None)
            if end:
                return "\n".join(lines[end + 1:]).strip()
        return content.strip()
    return "Information not available."


def get_all_courses(query: str = "") -> str:
    """Return a list of all courses offered by Mentrex Academy with descriptions.

    Call this when the user asks what courses are available,
    what Mentrex Academy offers, or any general question about courses.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("courses")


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
