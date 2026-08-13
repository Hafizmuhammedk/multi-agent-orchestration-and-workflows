import os
import unittest
from unittest.mock import patch

from tests.support import configure_test_environment

configure_test_environment()

from app.core.model_settings import (
    DEFAULT_MODEL,
    get_groq_request_params,
    get_model_name,
    model_cache_signature,
)


class ModelSettingsTests(unittest.TestCase):
    def test_role_model_overrides_shared_model(self):
        with patch.dict(
            os.environ,
            {"model": "shared-model", "ALEX_MODEL": "alex-model"},
            clear=False,
        ):
            self.assertEqual(get_model_name("alex"), "alex-model")
            self.assertEqual(get_model_name("simon"), "shared-model")

    def test_default_model_is_current_low_latency_model(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(get_model_name(), DEFAULT_MODEL)

    def test_gpt_oss_uses_low_hidden_reasoning_by_default(self):
        with patch.dict(os.environ, {}, clear=True):
            expected = {
                "reasoning_effort": "low",
                "reasoning_format": "hidden",
            }
            self.assertEqual(get_groq_request_params("openai/gpt-oss-20b"), expected)
            self.assertEqual(get_groq_request_params("openai/gpt-oss-120b"), expected)

    def test_invalid_reasoning_effort_falls_back_to_low(self):
        with patch.dict(
            os.environ,
            {"MODEL_REASONING_EFFORT": "unbounded"},
            clear=True,
        ):
            self.assertEqual(
                get_groq_request_params("openai/gpt-oss-20b")["reasoning_effort"],
                "low",
            )

    def test_non_reasoning_model_has_no_reasoning_parameters(self):
        self.assertEqual(get_groq_request_params("other-model"), {})
        self.assertEqual(get_groq_request_params("openai/gpt-oss-120"), {})

    def test_cache_signature_changes_with_role_override(self):
        with patch.dict(os.environ, {"model": "shared"}, clear=True):
            shared_signature = model_cache_signature()
            os.environ["ETHAN_MODEL"] = "rag-specific"
            self.assertNotEqual(model_cache_signature(), shared_signature)
