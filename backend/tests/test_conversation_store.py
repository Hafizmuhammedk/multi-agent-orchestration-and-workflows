import os
import sqlite3
import tempfile
import unittest

from tests.support import configure_test_environment

configure_test_environment()
from pathlib import Path
from unittest.mock import patch

from app.services.conversation_store import ConversationStore
from app.schemas.chat import Agent
from app.services.valkey_service import valkey_service


class ConversationStoreConnectionTests(unittest.TestCase):
    def test_legacy_schema_is_migrated_to_owner_scope(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "legacy.db"
            connection = sqlite3.connect(database_path)
            try:
                connection.execute(
                    "CREATE TABLE conversations ("
                    "id VARCHAR(64) PRIMARY KEY, title VARCHAR(80) NOT NULL, "
                    "agent_json TEXT NOT NULL, created_at VARCHAR(64) NOT NULL, "
                    "updated_at VARCHAR(64) NOT NULL)"
                )
                connection.execute(
                    "INSERT INTO conversations VALUES (?, ?, ?, ?, ?)",
                    (
                        "legacy-conversation",
                        "Legacy",
                        Agent(
                            id="course-advisor",
                            name="Alex",
                            role="Course Advisor",
                        ).model_dump_json(),
                        "2026-01-01T00:00:00+00:00",
                        "2026-01-01T00:00:00+00:00",
                    ),
                )
                connection.commit()
            finally:
                connection.close()

            store = ConversationStore(
                f"sqlite+pysqlite:///{database_path.as_posix()}"
            )
            try:
                migrated = store.get("legacy-conversation", "local")
                self.assertEqual(migrated.title, "Legacy")
                with self.assertRaises(KeyError):
                    store.get("legacy-conversation", "another-owner")
            finally:
                store.close()
    def test_conversations_are_owner_scoped(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "conversations.db"
            store = ConversationStore(
                f"sqlite+pysqlite:///{database_path.as_posix()}"
            )
            try:
                created = store.create("Private", owner_id="owner-a")
                self.assertEqual(store.get(created.id, "owner-a").id, created.id)
                self.assertEqual(store.list("owner-b"), [])
                with self.assertRaises(KeyError):
                    store.get(created.id, "owner-b")
            finally:
                store.close()

    def test_completed_turn_is_atomic_and_idempotent(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "conversations.db"
            store = ConversationStore(
                f"sqlite+pysqlite:///{database_path.as_posix()}"
            )
            agent = Agent(id="course-advisor", name="Alex", role="Course Advisor")
            try:
                created = store.create(owner_id="owner-a")
                first = store.add_turn(
                    created.id,
                    "Hello",
                    "Welcome",
                    agent,
                    request_id="request-123",
                    owner_id="owner-a",
                )
                second = store.add_turn(
                    created.id,
                    "Hello again",
                    "Different",
                    agent,
                    request_id="request-123",
                    owner_id="owner-a",
                )
                stored = store.get(created.id, "owner-a")
                self.assertEqual(first.id, second.id)
                self.assertEqual([item.content for item in stored.messages], ["Hello", "Welcome"])
            finally:
                store.close()
    def test_store_reconnects_after_database_file_is_replaced(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "conversations.db"
            backup_path = Path(directory) / "conversations.old.db"
            database_url = f"sqlite+pysqlite:///{database_path.as_posix()}"

            with patch.object(valkey_service, "get_json", return_value=None), patch.object(
                valkey_service,
                "set_json",
            ), patch.object(valkey_service, "delete"):
                store = ConversationStore(database_url)
                replacement_store = ConversationStore(database_url)
                try:
                    store.create("Before replacement")
                    os.replace(database_path, backup_path)

                    replacement_store.initialize()
                    created = store.create("After replacement")

                    self.assertEqual(replacement_store.get(created.id).id, created.id)
                finally:
                    store.close()
                    replacement_store.close()

    def test_store_crud_uses_sqlalchemy_repository(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "conversations.db"
            database_url = f"sqlite+pysqlite:///{database_path.as_posix()}"
            with patch.object(valkey_service, "get_json", return_value=None), patch.object(
                valkey_service, "set_json"
            ), patch.object(valkey_service, "delete"):
                store = ConversationStore(database_url)
                try:
                    conversation = store.create()
                    store.add_message(conversation.id, "user", "Hello database")
                    renamed = store.rename(conversation.id, "PostgreSQL ready")

                    self.assertEqual(renamed.title, "PostgreSQL ready")
                    self.assertEqual(renamed.messages[0].content, "Hello database")
                    self.assertEqual(store.list()[0].id, conversation.id)

                    store.delete(conversation.id)
                    with self.assertRaises(KeyError):
                        store.get(conversation.id)
                finally:
                    store.close()


if __name__ == "__main__":
    unittest.main()
