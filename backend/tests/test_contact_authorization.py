import unittest

from tests.support import configure_test_environment

configure_test_environment()

from app.schemas.chat import Agent
from app.services.contact_authorization import contact_authorization_service
from app.services.conversation_store import conversation_store


class ContactAuthorizationTests(unittest.TestCase):
    def test_confirmation_requires_recap_and_is_idempotent(self):
        conversation = conversation_store.create("Contact test")
        agent = Agent(id="financial-manager", name="Simon", role="Financial Manager")
        try:
            conversation_store.add_message(
                conversation.id,
                "assistant",
                (
                    "Please confirm: Jane Doe, +1 415 555 0123, "
                    "jane@example.com, fee consultation."
                ),
                agent,
            )
            contact_authorization_service.set_current_message(conversation.id, "yes confirm")
            allowed, fingerprint = contact_authorization_service.authorize(
                conversation.id,
                full_name="Jane Doe",
                phone_number="+1 415 555 0123",
                email_address="jane@example.com",
                reason_for_contact="fee consultation",
            )
            self.assertTrue(allowed)
            self.assertIsNotNone(fingerprint)

            allowed_again, repeated_fingerprint = contact_authorization_service.authorize(
                conversation.id,
                full_name="Jane Doe",
                phone_number="+1 415 555 0123",
                email_address="jane@example.com",
                reason_for_contact="fee consultation",
            )
            self.assertFalse(allowed_again)
            self.assertEqual(fingerprint, repeated_fingerprint)
        finally:
            contact_authorization_service.clear_current_message(conversation.id)
            conversation_store.delete(conversation.id)

    def test_confirmation_without_prior_recap_is_rejected(self):
        conversation = conversation_store.create("Missing recap")
        try:
            contact_authorization_service.set_current_message(conversation.id, "confirm")
            allowed, _ = contact_authorization_service.authorize(
                conversation.id,
                full_name="Jane Doe",
                phone_number="+1 415 555 0123",
                email_address="jane@example.com",
                reason_for_contact="fee consultation",
            )
            self.assertFalse(allowed)
        finally:
            contact_authorization_service.clear_current_message(conversation.id)
            conversation_store.delete(conversation.id)
