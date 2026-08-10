import asyncio
import io
import unittest

from tests.support import configure_test_environment

configure_test_environment()
from unittest.mock import patch

from fastapi import HTTPException, UploadFile
from fastapi.testclient import TestClient

from app.main import (
    _safe_session_directory,
    app,
    delete_conversation,
    readiness,
    startup,
    upload_pdf_for_ethan,
)
from app.services.conversation_store import conversation_store
from app.services.redis_service import redis_service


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

    def test_production_startup_rejects_missing_identity_secret(self):
        with patch("app.main.APP_ENV", "production"), patch(
            "app.main.API_AUTH_TOKEN",
            "configured-token",
        ), patch("app.main.IDENTITY_SIGNING_SECRET", ""):
            with self.assertRaisesRegex(RuntimeError, "IDENTITY_SIGNING_SECRET"):
                asyncio.run(startup())

    def test_startup_rejects_unavailable_required_cache(self):
        with patch.object(redis_service, "required", True), patch.object(
            redis_service,
            "connect",
            return_value=False,
        ):
            with self.assertRaisesRegex(RuntimeError, "required cache"):
                asyncio.run(startup())

    def test_readiness_rejects_unhealthy_required_cache(self):
        with patch.object(
            conversation_store,
            "check_health",
            return_value=True,
        ), patch.object(redis_service, "required", True), patch.object(
            redis_service,
            "check_health",
            return_value=False,
        ):
            with self.assertRaises(HTTPException) as raised:
                asyncio.run(readiness())

        self.assertEqual(raised.exception.status_code, 503)
        self.assertEqual(raised.exception.detail, "Service is not ready")

    def test_conversation_endpoints_are_owner_scoped(self):
        with TestClient(app) as client:
            created = client.post(
                "/conversations",
                json={"title": "Owner A"},
                headers={"X-User-ID": "owner-a"},
            )
            self.assertEqual(created.status_code, 201)
            conversation_id = created.json()["id"]
            try:
                owner_b_list = client.get(
                    "/conversations",
                    headers={"X-User-ID": "owner-b"},
                )
                self.assertEqual(owner_b_list.status_code, 200)
                self.assertNotIn(
                    conversation_id,
                    [item["id"] for item in owner_b_list.json()],
                )
                self.assertEqual(
                    client.get(
                        f"/conversations/{conversation_id}",
                        headers={"X-User-ID": "owner-b"},
                    ).status_code,
                    404,
                )
            finally:
                deleted = client.delete(
                    f"/conversations/{conversation_id}",
                    headers={"X-User-ID": "owner-a"},
                )
                self.assertEqual(deleted.status_code, 204)

    def test_validation_errors_do_not_echo_customer_input(self):
        with TestClient(app) as client:
            response = client.post(
                "/chat",
                json={"message": "private-value", "session_id": "../private-value"},
            )
        self.assertEqual(response.status_code, 422)
        self.assertNotIn("private-value", response.text)
        self.assertEqual(response.json(), {"detail": "Request validation failed."})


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

    async def test_failed_pdf_activation_preserves_previous_file(self):
        conversation = conversation_store.create("Atomic upload test")
        session_dir = _safe_session_directory(conversation.id)
        session_dir.mkdir(parents=True, exist_ok=True)
        target = session_dir / "document.pdf"
        target.write_bytes(b"%PDF-old")
        upload = UploadFile(
            filename="document.pdf",
            file=io.BytesIO(b"%PDF-new"),
        )
        ingest_result = {
            "namespace": conversation.id,
            "source_version": "new-version",
            "pages": 1,
            "chunks": 1,
        }
        try:
            with patch("app.rag.ingest.ingest_pdf", return_value=ingest_result), patch(
                "app.rag.ingest.delete_document_version"
            ) as rollback, patch(
                "app.main.os.replace",
                side_effect=OSError("activation failed"),
            ):
                with self.assertRaises(HTTPException) as raised:
                    await upload_pdf_for_ethan(upload, conversation.id)
            self.assertEqual(raised.exception.status_code, 502)
            self.assertEqual(target.read_bytes(), b"%PDF-old")
            rollback.assert_called_once_with(
                conversation.id,
                "document.pdf",
                "new-version",
            )
        finally:
            if session_dir.exists():
                for child in session_dir.iterdir():
                    child.unlink()
                session_dir.rmdir()
            conversation_store.delete(conversation.id)

    async def test_pdf_vectors_are_retired_only_after_local_activation(self):
        conversation = conversation_store.create("Successful atomic upload")
        session_dir = _safe_session_directory(conversation.id)
        upload = UploadFile(
            filename="document.pdf",
            file=io.BytesIO(b"%PDF-new"),
        )
        ingest_result = {
            "namespace": conversation.id,
            "source_version": "new-version",
            "pages": 1,
            "chunks": 1,
        }
        try:
            with patch(
                "app.rag.ingest.ingest_pdf",
                return_value=ingest_result,
            ) as ingest, patch(
                "app.rag.ingest.retire_document_versions"
            ) as retire:
                response = await upload_pdf_for_ethan(upload, conversation.id)
            self.assertEqual(response.status, "indexed")
            self.assertEqual((session_dir / "document.pdf").read_bytes(), b"%PDF-new")
            self.assertFalse(any(session_dir.glob(".upload-*.tmp")))
            self.assertFalse(ingest.call_args.kwargs["retire_previous"])
            retire.assert_called_once_with(
                conversation.id,
                "document.pdf",
                "new-version",
                legacy_source_path=str(session_dir / "document.pdf"),
            )
        finally:
            if session_dir.exists():
                for child in session_dir.iterdir():
                    child.unlink()
                session_dir.rmdir()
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

    async def test_failed_remote_cleanup_keeps_deletion_retryable(self):
        conversation = conversation_store.create("Retryable cleanup")
        session_dir = _safe_session_directory(conversation.id)
        session_dir.mkdir(parents=True, exist_ok=True)
        (session_dir / "document.pdf").write_bytes(b"%PDF-test")
        try:
            with patch(
                "app.rag.ingest.delete_namespace",
                side_effect=RuntimeError("unavailable"),
            ):
                with self.assertRaises(HTTPException) as raised:
                    await delete_conversation(conversation.id)
            self.assertEqual(raised.exception.status_code, 503)
            self.assertEqual(conversation_store.get(conversation.id).id, conversation.id)
        finally:
            if session_dir.exists():
                for child in session_dir.iterdir():
                    child.unlink()
                session_dir.rmdir()
            conversation_store.delete(conversation.id)


if __name__ == "__main__":
    unittest.main()
