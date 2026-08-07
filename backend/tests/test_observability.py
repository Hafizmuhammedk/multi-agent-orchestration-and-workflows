import os
import unittest

from tests.support import configure_test_environment

configure_test_environment()
from unittest.mock import Mock, patch

from app.core.observability import (
    capture_content_enabled,
    get_langfuse_client,
    langchain_callbacks,
    langfuse_enabled,
    observe_chat,
    trace_input,
    trace_output,
)


class LangfuseConfigurationTests(unittest.TestCase):
    def tearDown(self):
        get_langfuse_client.cache_clear()

    def test_langfuse_requires_both_keys(self):
        with patch.dict(os.environ, {"LANGFUSE_ENABLED": "true"}, clear=True):
            self.assertFalse(langfuse_enabled())

    def test_content_is_redacted_by_default(self):
        environment = {
            "LANGFUSE_ENABLED": "true",
            "LANGFUSE_PUBLIC_KEY": "pk-test",
            "LANGFUSE_SECRET_KEY": "sk-test",
        }
        with patch.dict(os.environ, environment, clear=True):
            self.assertFalse(capture_content_enabled())
            self.assertEqual(trace_input("private question"), {"message_chars": 16})
            self.assertEqual(trace_output("private answer"), {"response_chars": 14})
            self.assertEqual(langchain_callbacks(), [])

    def test_enabled_content_capture_redacts_contact_data(self):
        environment = {
            "LANGFUSE_ENABLED": "true",
            "LANGFUSE_PUBLIC_KEY": "pk-test",
            "LANGFUSE_SECRET_KEY": "sk-test",
            "LANGFUSE_CAPTURE_CONTENT": "true",
        }
        with patch.dict(os.environ, environment, clear=True):
            traced = trace_input(
                "Email me at person@example.com or +1 415 555 0123. "
                "Full name: Jane Doe; address 42 Market Street. DOB: 2001-04-17"
            )
            self.assertNotIn("person@example.com", traced["message"])
            self.assertNotIn("415 555 0123", traced["message"])
            self.assertNotIn("Jane Doe", traced["message"])
            self.assertNotIn("42 Market Street", traced["message"])
            self.assertNotIn("2001-04-17", traced["message"])
            self.assertEqual(langchain_callbacks(), [])

    @patch("app.core.observability.get_langfuse_client")
    def test_chat_observation_has_session_metadata(self, get_client):
        observation = Mock()
        observation_context = Mock()
        observation_context.__enter__ = Mock(return_value=observation)
        observation_context.__exit__ = Mock(return_value=False)
        get_client.return_value.start_as_current_observation.return_value = (
            observation_context
        )

        propagation_context = Mock()
        propagation_context.__enter__ = Mock()
        propagation_context.__exit__ = Mock(return_value=False)
        environment = {
            "LANGFUSE_ENABLED": "true",
            "LANGFUSE_PUBLIC_KEY": "pk-test",
            "LANGFUSE_SECRET_KEY": "sk-test",
        }
        with patch.dict(os.environ, environment, clear=True), patch(
            "langfuse.propagate_attributes",
            return_value=propagation_context,
        ) as propagate:
            with observe_chat(
                message="hello",
                session_id="conversation-123",
                streaming=True,
            ) as active:
                self.assertIs(active, observation)

        propagate.assert_called_once_with(
            trace_name="mentrex-chat",
            session_id="conversation-123",
            tags=["backend", "chat"],
            metadata={"streaming": True},
            environment="development",
        )


if __name__ == "__main__":
    unittest.main()
