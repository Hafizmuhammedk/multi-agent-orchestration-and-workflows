import os
import unittest
from unittest.mock import ANY, Mock, call, patch

from tests.support import configure_test_environment

configure_test_environment()

from app.services import redis_service as cache_module
from app.services.redis_service import RedisService


class RedisServiceTests(unittest.TestCase):
    def test_required_cleanup_raises_when_enabled_cache_is_unavailable(self):
        service = RedisService()
        service.enabled = True
        service.connect = Mock(return_value=False)

        with self.assertRaises(RuntimeError):
            service.delete_required("mentrex:test")
        with self.assertRaises(RuntimeError):
            service.delete_pattern_required("mentrex:test:*")

    def test_cluster_connection_failure_degrades_cleanly(self):
        environment = {
            "REDIS_HOST": "10.20.0.7",
            "REDIS_ENABLED": "true",
            "REDIS_CLUSTER_MODE": "true",
        }
        cluster_client = Mock()
        cluster_client.side_effect = cache_module.RedisClusterException("unreachable")

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "RedisCluster",
            cluster_client,
        ), patch.object(cache_module, "redis", Mock()):
            service = RedisService()
            self.assertFalse(service.connect())

        self.assertFalse(service.available)
        self.assertGreater(service._next_retry_at, 0)

    def test_cluster_connection_uses_tls_and_ca(self):
        client = Mock()
        cluster_client = Mock(return_value=client)
        environment = {
            "REDIS_HOST": "10.20.0.8",
            "REDIS_PORT": "6379",
            "REDIS_DB": "0",
            "REDIS_TLS_ENABLED": "true",
            "REDIS_CA_CERT_PATH": "/run/secrets/redis-ca.pem",
            "REDIS_CLUSTER_MODE": "true",
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "RedisCluster",
            cluster_client,
        ), patch.object(cache_module, "redis", Mock()):
            service = RedisService()
            self.assertTrue(service.connect())

        cluster_client.assert_called_once_with(
            host="10.20.0.8",
            port=6379,
            decode_responses=True,
            socket_connect_timeout=5.0,
            socket_timeout=10.0,
            socket_keepalive=True,
            ssl=True,
            retry=ANY,
            cluster_error_retry_attempts=0,
            max_connections=50,
            ssl_ca_certs="/run/secrets/redis-ca.pem",
        )
        self.assertEqual(cluster_client.call_args.kwargs["retry"].get_retries(), 0)
        client.ping.assert_called_once_with()

    def test_standalone_connection_uses_database_and_password(self):
        client = Mock()
        redis_module = Mock()
        redis_module.Redis.return_value = client
        password = "token@with:/reserved?#characters"
        environment = {
            "REDIS_HOST": "127.0.0.1",
            "REDIS_PORT": "6380",
            "REDIS_DB": "2",
            "REDIS_CLUSTER_MODE": "false",
            "REDIS_TLS_ENABLED": "false",
            "REDIS_USERNAME": "cache-user",
            "REDIS_PASSWORD": password,
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "RedisCluster",
            Mock(),
        ), patch.object(cache_module, "redis", redis_module):
            service = RedisService()
            self.assertTrue(service.connect())

        kwargs = redis_module.Redis.call_args.kwargs
        self.assertEqual(kwargs["host"], "127.0.0.1")
        self.assertEqual(kwargs["port"], 6380)
        self.assertEqual(kwargs["db"], 2)
        self.assertEqual(kwargs["username"], "cache-user")
        self.assertEqual(kwargs["password"], password)
        self.assertFalse(kwargs["ssl"])
        self.assertEqual(kwargs["retry"].get_retries(), 0)

    def test_password_only_auth_does_not_send_a_username(self):
        client = Mock()
        redis_module = Mock()
        redis_module.Redis.return_value = client
        environment = {
            "REDIS_HOST": "127.0.0.1",
            "REDIS_PASSWORD": "local-secret",
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "redis",
            redis_module,
        ):
            service = RedisService()
            self.assertTrue(service.connect())

        kwargs = redis_module.Redis.call_args.kwargs
        self.assertEqual(kwargs["password"], "local-secret")
        self.assertNotIn("username", kwargs)

    def test_canonical_redis_environment_is_loaded(self):
        environment = {
            "REDIS_HOST": "10.20.0.9",
            "REDIS_PORT": "6380",
            "REDIS_DB": "3",
            "REDIS_NAMESPACE": "mentrex-vm",
            "REDIS_ENABLED": "true",
            "REDIS_REQUIRED": "true",
            "REDIS_CLUSTER_MODE": "false",
            "REDIS_TLS_ENABLED": "false",
            "REDIS_DEFAULT_TTL_SECONDS": "45",
            "REDIS_CONNECT_TIMEOUT_SECONDS": "2.5",
            "REDIS_SOCKET_TIMEOUT_SECONDS": "7",
            "REDIS_MAX_CONNECTIONS": "12",
        }

        with patch.dict(os.environ, environment, clear=True):
            service = RedisService()

        self.assertEqual(service.host, "10.20.0.9")
        self.assertEqual(service.port, 6380)
        self.assertEqual(service.database, 3)
        self.assertEqual(service.namespace, "mentrex-vm")
        self.assertTrue(service.enabled)
        self.assertTrue(service.required)
        self.assertFalse(service.cluster_mode)
        self.assertEqual(service.default_ttl_seconds, 45)
        self.assertEqual(service.socket_connect_timeout, 2.5)
        self.assertEqual(service.socket_timeout, 7.0)
        self.assertEqual(service.max_connections, 12)

    def test_cluster_mode_rejects_nonzero_database(self):
        redis_module = Mock()
        environment = {
            "REDIS_HOST": "10.20.0.10",
            "REDIS_DB": "1",
            "REDIS_CLUSTER_MODE": "true",
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "redis",
            redis_module,
        ):
            service = RedisService()
            self.assertFalse(service.connect())

        redis_module.Redis.assert_not_called()

    def test_ca_path_without_tls_fails_closed(self):
        redis_module = Mock()
        environment = {
            "REDIS_HOST": "10.20.0.10",
            "REDIS_TLS_ENABLED": "false",
            "REDIS_CA_CERT_PATH": "/run/secrets/redis-ca.pem",
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "redis",
            redis_module,
        ):
            service = RedisService()
            self.assertFalse(service.connect())

        redis_module.Redis.assert_not_called()

    def test_invalid_port_fails_without_creating_client(self):
        redis_module = Mock()
        environment = {
            "REDIS_HOST": "10.20.0.12",
            "REDIS_PORT": "70000",
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "redis",
            redis_module,
        ):
            service = RedisService()
            self.assertFalse(service.connect())

        self.assertIn("REDIS_PORT", service.configuration_error)
        redis_module.Redis.assert_not_called()

    def test_nonnumeric_port_fails_without_fallback(self):
        with patch.dict(
            os.environ,
            {
                "REDIS_HOST": "10.20.0.12",
                "REDIS_PORT": "not-a-port",
                "REDIS_ENABLED": "true",
            },
            clear=True,
        ):
            service = RedisService()

        self.assertEqual(service.configuration_error, "REDIS_PORT must be an integer")
        self.assertFalse(service.connect())

    def test_invalid_database_fails_without_creating_client(self):
        redis_module = Mock()
        environment = {
            "REDIS_HOST": "127.0.0.1",
            "REDIS_DB": "-1",
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "redis",
            redis_module,
        ):
            service = RedisService()
            self.assertFalse(service.connect())

        self.assertIn("REDIS_DB", service.configuration_error)
        redis_module.Redis.assert_not_called()

    def test_failed_candidate_client_is_closed(self):
        client = Mock()
        client.ping.side_effect = cache_module.RedisError("unreachable")
        redis_module = Mock()
        redis_module.Redis.return_value = client
        environment = {
            "REDIS_HOST": "10.20.0.13",
            "REDIS_ENABLED": "true",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "redis",
            redis_module,
        ):
            service = RedisService()
            self.assertFalse(service.connect())

        client.close.assert_called_once_with()
        self.assertFalse(service.available)
        self.assertGreater(service._next_retry_at, 0)

    def test_command_failure_opens_cache_circuit(self):
        with patch.dict(os.environ, {"REDIS_ENABLED": "false"}, clear=True):
            service = RedisService()
        client = Mock()
        client.get.side_effect = cache_module.RedisError("connection unavailable")
        service.enabled = True
        service._client = client

        self.assertIsNone(service.get_json("mentrex:test"))

        client.close.assert_called_once_with()
        self.assertFalse(service.available)
        self.assertGreater(service._next_retry_at, 0)

    def test_required_disabled_cache_is_not_healthy(self):
        with patch.dict(
            os.environ,
            {"REDIS_ENABLED": "false", "REDIS_REQUIRED": "true"},
            clear=True,
        ):
            service = RedisService()

        self.assertFalse(service.check_health())

    def test_disabled_cache_does_not_create_a_client(self):
        redis_module = Mock()
        environment = {
            "REDIS_HOST": "127.0.0.1",
            "REDIS_ENABLED": "false",
        }

        with patch.dict(os.environ, environment, clear=True), patch.object(
            cache_module,
            "redis",
            redis_module,
        ):
            service = RedisService()
            self.assertFalse(service.connect())

        redis_module.Redis.assert_not_called()

    def test_delete_uses_single_key_commands_for_cluster_safety(self):
        with patch.dict(os.environ, {"REDIS_ENABLED": "false"}, clear=True):
            service = RedisService()
        service._client = Mock()

        with patch.object(service, "connect", return_value=True):
            service.delete("first", "second")

        self.assertEqual(
            service._client.delete.call_args_list,
            [call("first"), call("second")],
        )

    def test_increment_sets_expiry_only_for_the_first_write(self):
        with patch.dict(os.environ, {"REDIS_ENABLED": "false"}, clear=True):
            service = RedisService()
        client = Mock()
        client.incr.side_effect = [1, 2]
        service._client = client

        with patch.object(service, "connect", return_value=True):
            self.assertEqual(service.increment_with_ttl("mentrex:rate", 65), 1)
            self.assertEqual(service.increment_with_ttl("mentrex:rate", 65), 2)

        client.expire.assert_called_once_with("mentrex:rate", 65)

    def test_invalid_boolean_environment_value_fails_fast(self):
        with patch.dict(
            os.environ,
            {"REDIS_ENABLED": "flase"},
            clear=True,
        ), self.assertRaisesRegex(ValueError, "REDIS_ENABLED"):
            RedisService()

    def test_connect_bypasses_when_another_connection_attempt_is_running(self):
        with patch.dict(os.environ, {"REDIS_ENABLED": "false"}, clear=True):
            service = RedisService()
        service.enabled = True
        service._connect_lock.acquire()
        try:
            self.assertFalse(service.connect())
        finally:
            service._connect_lock.release()

    def test_operation_handles_client_cleared_after_connect(self):
        with patch.dict(os.environ, {"REDIS_ENABLED": "false"}, clear=True):
            service = RedisService()

        def clear_client_during_connect():
            service._client = None
            return True

        service.connect = Mock(side_effect=clear_client_during_connect)
        self.assertIsNone(service.get_json("mentrex:test"))

    def test_old_failure_does_not_clear_or_close_replacement_client(self):
        with patch.dict(os.environ, {"REDIS_ENABLED": "false"}, clear=True):
            service = RedisService()
        failed_client = Mock()
        replacement_client = Mock()
        service._client = replacement_client

        service._mark_unavailable(
            "get",
            cache_module.RedisError("old connection failed"),
            failed_client,
        )

        self.assertIs(service._client, replacement_client)
        failed_client.close.assert_called_once_with()
        replacement_client.close.assert_not_called()


if __name__ == "__main__":
    unittest.main()
