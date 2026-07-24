"""Compatibility entry point for ``python orchestrator.py`` from backend/."""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.orchestrator import create_team, main


if __name__ == "__main__":
    asyncio.run(main())
