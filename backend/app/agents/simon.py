"""
agent2.py - Simon (Financial Manager) Agent
============================================

Creates the "Simon" agent for the Mentrex Academy multi-agent system.

Responsibilities:
    - Course fees and pricing lookups from Airtable (via ``lookup_fee_tool``)
    - EMI / installment calculations
    - Discount and scholarship info
    - Refund policy guidance

Dependencies:
    - ``fees_tool.lookup_fee`` - Airtable-backed official fee lookup.
    - ``prompt2.SYSTEM`` - Simon's full system prompt.
"""

import os

from agno.agent import Agent
from agno.models.groq import Groq
from dotenv import load_dotenv

from agno.tools.google.gmail import GmailTools
from app.core.database import get_agent_database
from app.core.logger import get_logger
from app.core.model_settings import get_groq_request_params, get_model_name
from app.core.paths import BACKEND_DIR
from app.prompts.simon import SYSTEM as SIMON_SYSTEM
from app.tools.fees_tool import lookup_fee
from app.services.contact_authorization import contact_authorization_service
from app.services.conversation_store import conversation_store

logger = get_logger(__name__)

_ = load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
MODEL = get_model_name("simon")
CONTACT_REQUEST_TO_EMAIL = os.getenv("CONTACT_REQUEST_TO_EMAIL", "").strip()
GMAIL_TOKEN_PATH = (
    os.getenv("GMAIL_TOKEN_PATH", "").strip()
    or str(BACKEND_DIR / "token.json")
)
try:
    MODEL_TIMEOUT_SECONDS = max(5, int(os.getenv("MODEL_TIMEOUT_SECONDS", "60")))
except ValueError:
    MODEL_TIMEOUT_SECONDS = 60

GMAIL_DISABLED_TOOLS = (
    "get_latest_emails",
    "get_emails_from_user",
    "get_unread_emails",
    "get_starred_emails",
    "get_emails_by_context",
    "get_emails_by_date",
    "get_emails_by_thread",
    "search_emails",
    "mark_email_as_read",
    "mark_email_as_unread",
    "star_email",
    "unstar_email",
    "create_draft_email",
    "send_email_reply",
    "list_custom_labels",
    "apply_label",
    "remove_label",
    "delete_custom_label",
    "get_message",
    "get_thread",
    "search_threads",
    "get_draft",
    "list_drafts",
    "update_draft",
)


def create_simon_agent(session_id: str = "shared_chat_history") -> Agent:
    """Create and return the Simon (Financial Manager) agent.

    Args:
        session_id: Session ID for conversation history.

    Returns:
        Agent: The configured Simon agent with fee-lookup tool attached.
    """

    def lookup_fee_tool(course_name: str) -> str:
        """Look up the official Airtable fee and duration for a Mentrex Academy course.

        Always call this before answering any fee/duration question.
        Pass the course name as mentioned by the user
        (e.g. 'AI and ML', 'web development').
        """
        logger.info("Fee lookup requested - query_length=%d", len(course_name))
        result = lookup_fee(course_name)
        logger.debug("Fee lookup result - %s", result)
        return result

    logger.info(
        "Creating Simon (Financial Manager) agent - model=%s, session_id=%s",
        MODEL,
        session_id,
    )
    db = get_agent_database()

    gmail_tools = GmailTools(
        credentials_path=str(BACKEND_DIR / "credentials.json"),
        token_path=GMAIL_TOKEN_PATH,
        scopes=["https://www.googleapis.com/auth/gmail.compose"],
        send_email=True,
        add_instructions=False,
        **{tool: False for tool in GMAIL_DISABLED_TOOLS},
    )

    def submit_contact_request(full_name: str, phone_number: str, email_address: str, reason_for_contact: str) -> str:
        """Submit a confirmed Mentrex Academy contact request by email.

        Use only after collecting full name, phone number, email address,
        reason for contact, and explicit confirmation from the user.
        """
        if not CONTACT_REQUEST_TO_EMAIL:
            logger.error("CONTACT_REQUEST_TO_EMAIL is not configured")
            return "Error: contact request recipient is not configured."

        authorized, fingerprint = contact_authorization_service.authorize(
            session_id,
            full_name=full_name,
            phone_number=phone_number,
            email_address=email_address,
            reason_for_contact=reason_for_contact,
        )
        if not authorized:
            if fingerprint:
                return "This confirmed contact request has already been submitted."
            return (
                "The contact request was not submitted because the confirmed "
                "details could not be verified. Please recap all four details and "
                "ask the user to confirm them."
            )

        body = (
            f"Full Name: {full_name}\n"
            f"Phone Number: {phone_number}\n"
            f"Email Address: {email_address}\n"
            f"Reason for Contact: {reason_for_contact}"
        )
        logger.info("Submitting contact request email to configured recipient")
        try:
            result = gmail_tools.send_email(
                to=CONTACT_REQUEST_TO_EMAIL,
                subject="New Contact Request - Mentrex Academy",
                body=body,
            )
        except Exception:
            if fingerprint:
                conversation_store.release_contact_submission(fingerprint)
            logger.exception("Confirmed contact request delivery failed")
            return "The contact request could not be submitted right now. Please try again."
        result_text = str(result or "")
        if not result_text or any(
            marker in result_text.casefold() for marker in ("error", "failed", "failure")
        ):
            if fingerprint:
                conversation_store.release_contact_submission(fingerprint)
            return "The contact request could not be submitted right now. Please try again."
        return "The contact request was submitted successfully."

    simon = Agent(
        name="Simon",
        role="Financial Manager - handles fees, EMI, payment plans, discounts, refund policy",
        model=Groq(
            id=MODEL,
            temperature=0.8,
            api_key=GROQ_API_KEY,
            timeout=MODEL_TIMEOUT_SECONDS,
            max_retries=2,
            request_params=get_groq_request_params(MODEL),
        ),
        instructions=SIMON_SYSTEM,
        tools=[lookup_fee_tool, submit_contact_request],
        db=db,
        session_id=session_id,
        add_history_to_context=True,
    )
    logger.info("Simon agent created successfully")
    return simon
