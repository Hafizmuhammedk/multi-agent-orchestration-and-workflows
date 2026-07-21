"""
mentor_tool.py - Teaching Knowledge Tool for Noonu Bro
=======================================================

Reads mentor skill files and exposes them as callable tool functions.
This approach works reliably in Agno Team route mode.

Note: Each function accepts an optional `query` parameter so that
LLMs that pass null/empty arguments don't cause JSON parsing errors.
"""

from pathlib import Path

_SKILLS_DIR = Path(__file__).parent / "agent3sk" / "skills"


def _read_skill(folder: str) -> str:
    """Read a skill.md and return its body content."""
    for name in ("SKILL.md", "skill.md"):
        skill_file = _SKILLS_DIR / folder / name
        if skill_file.exists():
            content = skill_file.read_text(encoding="utf-8")
            lines = content.split("\n")
            if lines[0].strip() == "---":
                end = next(
                    (i for i, l in enumerate(lines[1:], 1) if l.strip() == "---"),
                    None,
                )
                if end:
                    return "\n".join(lines[end + 1:]).strip()
            return content.strip()
    return "Information not available."


def get_ai_data_science_topics(query: str = "") -> str:
    """Return the list of AI, Data Science, Machine Learning, and Deep Learning
    topics that Noonu Bro can teach.

    Call this when asked what AI or Data Science topics you can help with,
    or when you need to check if a topic is in your knowledge area.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("ai-data-science-mentor")


def get_ai_machine_learning_topics(query: str = "") -> str:
    """Return the list of AI and Machine Learning topics Noonu Bro can teach.

    Call this when asked about ML algorithms, deep learning, neural networks,
    or any machine learning topic.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("ai-machine-learning-mentor")


def get_web_development_topics(query: str = "") -> str:
    """Return the list of Web Development topics Noonu Bro can teach.

    Call this when asked about frontend, backend, React, Next.js, FastAPI,
    databases, APIs, or any web development topic.

    Args:
        query: Optional search query (can be left empty).
    """
    return _read_skill("web-development-mentor")
