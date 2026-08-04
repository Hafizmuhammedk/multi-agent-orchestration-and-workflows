"""Shared filesystem paths for the backend package."""

from pathlib import Path
import re

APP_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = APP_DIR.parent
PROJECT_DIR = BACKEND_DIR.parent

RUNTIME_DIR = BACKEND_DIR / "tmp"
LOG_DIR = BACKEND_DIR / "logs"
RAG_UPLOAD_DIR = RUNTIME_DIR / "rag_uploads"

AGENT_DB_PATH = RUNTIME_DIR / "agent.db"
CONVERSATION_DB_PATH = RUNTIME_DIR / "conversations.db"


def rag_session_dir(session_id: str) -> Path:
    """Return the sanitized local upload directory for one conversation."""
    safe = re.sub(r"[^A-Za-z0-9._-]+", "_", session_id).strip("._") or "default"
    return RAG_UPLOAD_DIR / safe
