import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.services.conversation_store import ConversationStore
from app.services.redis_service import redis_service


class ConversationStoreConnectionTests(unittest.TestCase):
    def test_store_reconnects_after_database_file_is_replaced(self):
        with tempfile.TemporaryDirectory() as directory:
            database_path = Path(directory) / "conversations.db"
            backup_path = Path(directory) / "conversations.old.db"

            with patch(
                "app.services.conversation_store.CONVERSATION_DB_PATH",
                database_path,
            ), patch.object(redis_service, "get_json", return_value=None), patch.object(
                redis_service,
                "set_json",
            ), patch.object(redis_service, "delete"):
                store = ConversationStore()
                store.create("Before replacement")
                os.replace(database_path, backup_path)

                replacement_store = ConversationStore()
                created = store.create("After replacement")

                self.assertEqual(replacement_store.get(created.id).id, created.id)


if __name__ == "__main__":
    unittest.main()
