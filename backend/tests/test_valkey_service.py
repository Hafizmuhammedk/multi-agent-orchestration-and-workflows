import os
import unittest

from tests.support import configure_test_environment

configure_test_environment()
from unittest.mock import Mock, call, patch

from app.services import valkey_service as cache_module
from app.services.valkey_service import ValkeyService


class ValkeyServiceTests(unittest.TestCase):
    def test_required_cleanup_raises_when_enabled_cache_is_unavailable(self):
        service = ValkeyService()
        service.enabled = True
        service.connect = Mock(return_value=False)
        with self.assertRaises(RuntimeError):
            service.delete_required("mentrex:test")
        with self.assertRaises(RuntimeError):
            service.delete_pattern_required("mentrex:test:*")

    def test_aws_serverless_uses_tls_cluster_client(self):
        client = Mock()
        cluster_client = Mock()
        cluster_client.from_url.return_value = client

        environment = {
            "VALKEY_URL": (
                "valkeys://example.serverless.use1.cache.amazonaws.com:6379"
            ),
            "VALKEY_ENABLED": "true",
            "VALKEY_CLUSTER_MODE": "true",
        }
        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "ValkeyCluster",
            cluster_client,
        ), patch.object(cache_module, "valkey", Mock()):
            service = ValkeyService()
            self.assertTrue(service.connect())

        cluster_client.from_url.assert_called_once_with(
            environment["VALKEY_URL"],
            decode_responses=True,
            socket_connect_timeout=1,
            socket_timeout=1,
            health_check_interval=30,
        )
        client.ping.assert_called_once_with()
        self.assertTrue(service.available)

    def test_aws_serverless_rejects_non_tls_url(self):
        environment = {
            "VALKEY_URL": "valkey://example.serverless.use1.cache.amazonaws.com:6379",
            "VALKEY_ENABLED": "true",
            "VALKEY_CLUSTER_MODE": "true",
        }
        cluster_client = Mock()
        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "ValkeyCluster",
            cluster_client,
        ), patch.object(cache_module, "valkey", Mock()):
            service = ValkeyService()
            self.assertFalse(service.connect())

        cluster_client.from_url.assert_not_called()

    def test_cluster_connection_failure_degrades_cleanly(self):
        environment = {
            "VALKEY_URL": (
                "valkeys://example.serverless.use1.cache.amazonaws.com:6379"
            ),
            "VALKEY_ENABLED": "true",
            "VALKEY_CLUSTER_MODE": "true",
        }
        cluster_client = Mock()
        cluster_client.from_url.side_effect = cache_module.ValkeyClusterException(
            "unreachable"
        )
        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "ValkeyCluster",
            cluster_client,
        ), patch.object(cache_module, "valkey", Mock()):
            service = ValkeyService()
            self.assertFalse(service.connect())

        self.assertFalse(service.available)
        self.assertGreater(service._next_retry_at, 0)

    def test_legacy_redis_environment_is_normalized(self):
        environment = {
            "REDIS_URL": "redis://localhost:6379/0",
            "REDIS_NAMESPACE": "legacy",
            "REDIS_ENABLED": "true",
            "REDIS_DEFAULT_TTL_SECONDS": "45",
        }
        with patch.dict(os.environ, environment, clear=True):
            service = ValkeyService()

        self.assertEqual(service.url, "valkey://localhost:6379/0")
        self.assertEqual(service.namespace, "legacy")
        self.assertTrue(service.enabled)
        self.assertEqual(service.default_ttl_seconds, 45)
        self.assertFalse(service.cluster_mode)

    def test_delete_uses_single_key_commands_for_cluster_safety(self):
        with patch.dict(os.environ, {"VALKEY_ENABLED": "false"}, clear=True):
            service = ValkeyService()
        service._client = Mock()

        with patch.object(service, "connect", return_value=True):
            service.delete("first", "second")

        self.assertEqual(
            service._client.delete.call_args_list,
            [call("first"), call("second")],
        )


if __name__ == "__main__":
    unittest.main()
