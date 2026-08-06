import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.services.conversation_store import ConversationStore
from app.services.valkey_service import valkey_service


class ConversationStoreConnectionTests(unittest.TestCase):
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
