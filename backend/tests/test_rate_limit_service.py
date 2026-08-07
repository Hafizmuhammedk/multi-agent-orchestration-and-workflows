import unittest
from unittest.mock import patch

from tests.support import configure_test_environment

configure_test_environment()

from app.services.rate_limit_service import RateLimitService


class RateLimitServiceTests(unittest.TestCase):
    def test_local_fallback_enforces_limit(self):
        with patch.dict("os.environ", {"RATE_LIMIT_PER_MINUTE": "2"}), patch(
            "app.services.rate_limit_service.valkey_service.increment_with_ttl",
            return_value=None,
        ):
            service = RateLimitService()
            self.assertTrue(service.allow("owner:client"))
            self.assertTrue(service.allow("owner:client"))
            self.assertFalse(service.allow("owner:client"))

    def test_shared_counter_is_used_when_available(self):
        with patch(
            "app.services.rate_limit_service.valkey_service.increment_with_ttl",
            return_value=61,
        ):
            service = RateLimitService()
            service.requests_per_minute = 60
            self.assertFalse(service.allow("owner:client"))
