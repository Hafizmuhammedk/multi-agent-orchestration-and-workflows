"""Shared model settings for low-latency specialist responses."""

from __future__ import annotations

import os


DEFAULT_MODEL = "openai/gpt-oss-20b"
_GPT_OSS_REASONING_MODELS = {
    "openai/gpt-oss-20b",
    "openai/gpt-oss-120b",
}
_GPT_OSS_REASONING_EFFORTS = {"low", "medium", "high"}


def get_model_name(specialist: str | None = None) -> str:
    """Return a role override, the shared model, or the production default."""
    if specialist:
        role_model = os.getenv(f"{specialist.upper()}_MODEL", "").strip()
        if role_model:
            return role_model

    return (
        os.getenv("model", "").strip()
        or os.getenv("MODEL", "").strip()
        or DEFAULT_MODEL
    )


def get_groq_request_params(model_name: str) -> dict[str, object]:
    """Use bounded reasoning for GPT-OSS so simple chat does not overthink."""
    if model_name not in _GPT_OSS_REASONING_MODELS:
        return {}

    reasoning_effort = os.getenv("MODEL_REASONING_EFFORT", "low").strip().lower()
    if reasoning_effort not in _GPT_OSS_REASONING_EFFORTS:
        reasoning_effort = "low"
    return {
        "reasoning_effort": reasoning_effort,
        "reasoning_format": "hidden",
    }


def model_cache_signature() -> str:
    """Describe every response-affecting model choice for cache isolation."""
    models = [
        get_model_name("alex"),
        get_model_name("simon"),
        get_model_name("ethan"),
    ]
    effort = os.getenv("MODEL_REASONING_EFFORT", "low").strip().lower()
    return "|".join([*models, effort])
