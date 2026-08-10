"""Load backend environment files before application modules read settings."""

from __future__ import annotations

from pathlib import Path

from dotenv import load_dotenv


def load_application_environment(backend_dir: Path | None = None) -> None:
    """Load backend-local settings first, then repository-root fallbacks."""
    resolved_backend_dir = backend_dir or Path(__file__).resolve().parents[2]
    load_dotenv(resolved_backend_dir / ".env", override=False)
    load_dotenv(resolved_backend_dir.parent / ".env", override=False)
