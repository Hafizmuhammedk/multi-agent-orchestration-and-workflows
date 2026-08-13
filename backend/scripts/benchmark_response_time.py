"""Measure real /chat/stream time-to-first-text and total response latency."""

from __future__ import annotations

import argparse
import json
import os
import statistics
import sys
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

import httpx


BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.environment import load_application_environment
from app.core.security import identity_signature


@dataclass(frozen=True)
class Timing:
    response_headers: float
    first_text: float
    total: float
    response_chars: int
    agent_name: str


def _headers() -> dict[str, str]:
    """Build authentication headers without displaying credential values."""
    load_application_environment(BACKEND_DIR)
    headers = {"Accept": "text/event-stream"}

    api_key = os.getenv("BENCHMARK_API_KEY", "").strip() or os.getenv(
        "API_AUTH_TOKEN", ""
    ).strip()
    if api_key:
        headers["X-API-Key"] = api_key

    owner_id = os.getenv("BENCHMARK_USER_ID", "response-benchmark").strip()
    signing_secret = os.getenv("IDENTITY_SIGNING_SECRET", "").strip()
    if owner_id:
        headers["X-User-ID"] = owner_id
        if signing_secret:
            headers["X-User-Signature"] = identity_signature(
                owner_id,
                signing_secret,
            )
    return headers


def _measure_once(
    client: httpx.Client,
    *,
    base_url: str,
    message: str,
    run_number: int,
) -> Timing:
    conversation_id = ""
    try:
        created = client.post(
            f"{base_url}/conversations",
            json={"title": f"Response benchmark {run_number}"},
        )
        created.raise_for_status()
        conversation_id = str(created.json()["id"])

        started = time.perf_counter()
        first_text: float | None = None
        response_chars = 0
        agent_name = "unknown"

        with client.stream(
            "POST",
            f"{base_url}/chat/stream",
            json={
                "message": message,
                "session_id": conversation_id,
                "request_id": str(uuid.uuid4()),
            },
        ) as response:
            response.raise_for_status()
            response_headers = time.perf_counter() - started

            for line in response.iter_lines():
                if not line.startswith("data: "):
                    continue
                payload = json.loads(line[6:])
                if payload.get("error"):
                    raise RuntimeError(str(payload["error"]))

                chunk = str(payload.get("chunk") or "")
                if chunk:
                    if first_text is None:
                        first_text = time.perf_counter() - started
                    response_chars += len(chunk)

                agent = payload.get("agent")
                if isinstance(agent, dict) and agent.get("name"):
                    agent_name = str(agent["name"])

        total = time.perf_counter() - started
        if first_text is None:
            raise RuntimeError("The stream completed without response text")
        return Timing(
            response_headers=response_headers,
            first_text=first_text,
            total=total,
            response_chars=response_chars,
            agent_name=agent_name,
        )
    finally:
        if conversation_id:
            deleted = client.delete(f"{base_url}/conversations/{conversation_id}")
            if deleted.status_code != 204:
                print(
                    f"warning: cleanup returned HTTP {deleted.status_code} "
                    f"for run {run_number}",
                    file=sys.stderr,
                )


def _format_summary(label: str, values: list[float]) -> str:
    return (
        f"{label}: mean={statistics.fmean(values):.3f}s "
        f"median={statistics.median(values):.3f}s "
        f"min={min(values):.3f}s max={max(values):.3f}s"
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description=(
            "Benchmark the complete chat SSE path. Each run creates and deletes "
            "its own conversation."
        )
    )
    parser.add_argument(
        "--base-url",
        default="http://127.0.0.1:8000",
        help="Backend URL (default: http://127.0.0.1:8000)",
    )
    parser.add_argument("--message", default="Hello", help="Synthetic test message")
    parser.add_argument("--runs", type=int, default=3, help="Number of runs")
    parser.add_argument("--timeout", type=float, default=120.0, help="Seconds per request")
    args = parser.parse_args()

    if args.runs < 1:
        parser.error("--runs must be at least 1")
    if args.timeout <= 0:
        parser.error("--timeout must be positive")

    base_url = args.base_url.rstrip("/")
    timings: list[Timing] = []
    print(f"Target: {base_url}")
    print(f"Runs: {args.runs}")

    try:
        with httpx.Client(headers=_headers(), timeout=args.timeout) as client:
            for run_number in range(1, args.runs + 1):
                timing = _measure_once(
                    client,
                    base_url=base_url,
                    message=args.message,
                    run_number=run_number,
                )
                timings.append(timing)
                print(
                    f"run {run_number}: headers={timing.response_headers:.3f}s "
                    f"first_text={timing.first_text:.3f}s "
                    f"total={timing.total:.3f}s agent={timing.agent_name} "
                    f"chars={timing.response_chars}"
                )
    except (httpx.HTTPError, KeyError, ValueError, RuntimeError) as exc:
        print(f"benchmark failed: {exc}", file=sys.stderr)
        return 1

    print(_format_summary("first_text", [item.first_text for item in timings]))
    print(_format_summary("total", [item.total for item in timings]))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
