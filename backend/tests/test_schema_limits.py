import unittest

from pydantic import ValidationError

from tests.support import configure_test_environment

configure_test_environment()

from app.schemas.chat import ChatRequest, MAX_CHAT_MESSAGE_CHARS, RagAskRequest


class SchemaLimitTests(unittest.TestCase):
    def test_blank_messages_are_rejected(self):
        with self.assertRaises(ValidationError):
            ChatRequest(message="   ")
        with self.assertRaises(ValidationError):
            RagAskRequest(question="\n\t")

    def test_oversized_chat_message_is_rejected(self):
        with self.assertRaises(ValidationError):
            ChatRequest(message="x" * (MAX_CHAT_MESSAGE_CHARS + 1))

    def test_invalid_session_ids_are_rejected(self):
        with self.assertRaises(ValidationError):
            ChatRequest(message="hello", session_id="../outside")
