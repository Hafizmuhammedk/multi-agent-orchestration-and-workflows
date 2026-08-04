import asyncio
import io
import unittest
from unittest.mock import patch

from fastapi import HTTPException, UploadFile
from fastapi.testclient import TestClient

from app.main import (
    _safe_session_directory,
    app,
    delete_conversation,
    startup,
    upload_pdf_for_ethan,
)
from app.services.conversation_store import conversation_store


class AuthenticationTests(unittest.TestCase):
    def test_configured_api_token_is_required(self):
        with patch("app.main.API_AUTH_TOKEN", "audit-secret"):
            with TestClient(app) as client:
                self.assertEqual(client.get("/conversations").status_code, 401)
                response = client.get(
                    "/conversations",
                    headers={"X-API-Key": "audit-secret"},
                )
                self.assertEqual(response.status_code, 200)

    def test_production_startup_rejects_missing_token(self):
        with patch("app.main.APP_ENV", "production"), patch(
            "app.main.API_AUTH_TOKEN",
            "",
        ):
            with self.assertRaises(RuntimeError):
                asyncio.run(startup())


class UploadHardeningTests(unittest.IsolatedAsyncioTestCase):
    async def test_oversized_pdf_is_rejected_and_removed(self):
        conversation = conversation_store.create("Upload limit test")
        upload = UploadFile(filename="large.pdf", file=io.BytesIO(b"%PDF-" + b"x" * 20))
        try:
            with patch("app.main.MAX_PDF_UPLOAD_BYTES", 10):
                with self.assertRaises(HTTPException) as raised:
                    await upload_pdf_for_ethan(upload, conversation.id)
            self.assertEqual(raised.exception.status_code, 413)
            self.assertFalse(_safe_session_directory(conversation.id).exists())
        finally:
            conversation_store.delete(conversation.id)

    async def test_conversation_delete_cleans_document_resources(self):
        conversation = conversation_store.create("Cleanup test")
        session_dir = _safe_session_directory(conversation.id)
        session_dir.mkdir(parents=True, exist_ok=True)
        (session_dir / "document.pdf").write_bytes(b"%PDF-test")

        with patch("app.main.ai_service.clear_session") as clear_session, patch(
            "app.rag.ingest.delete_namespace"
        ) as delete_namespace:
            response = await delete_conversation(conversation.id)

        self.assertEqual(response.status_code, 204)
        self.assertFalse(session_dir.exists())
        clear_session.assert_called_once_with(conversation.id)
        delete_namespace.assert_called_once_with(conversation.id)


if __name__ == "__main__":
    unittest.main()
