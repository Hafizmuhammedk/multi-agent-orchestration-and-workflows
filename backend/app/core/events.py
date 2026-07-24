"""Helpers for extracting selected member names from Agno events."""


def get_agent_from_event(event) -> str:
    """Extract an agent name from Agno run events when available."""

    etype = type(event).__name__
    emod = getattr(type(event), "__module__", "")

    if etype == "RunCompletedEvent" and "agent" in emod:
        for attr in ("agent_name", "step_name", "agent_id"):
            name = getattr(event, attr, None)
            if name:
                return name

    for member_response in getattr(event, "member_responses", []) or []:
        name = getattr(member_response, "agent_name", None) or getattr(
            member_response, "team_name", None
        )
        if name:
            return name

    return ""
