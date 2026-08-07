import unittest

from tests.support import configure_test_environment

configure_test_environment()
from unittest.mock import Mock, patch

from langchain_core.documents import Document
from pinecone.exceptions import NotFoundException

from app.rag.ingest import ingest_pdf


class RagIngestTests(unittest.TestCase):
    @patch("app.rag.ingest.get_vector_store")
    @patch("app.rag.ingest.split_documents")
    @patch("app.rag.ingest.load_pdf_pages")
    def test_first_upload_ignores_missing_namespace_during_replace(
        self,
        load_pages,
        split_documents,
        get_vector_store,
    ):
        page = Document(
            page_content="Synthetic PDF content",
            metadata={"source_name": "audit.pdf", "page": 1},
        )
        load_pages.return_value = [page]
        split_documents.return_value = [page]
        vector_store = Mock()
        vector_store.delete.side_effect = NotFoundException(reason="Namespace not found")
        get_vector_store.return_value = vector_store

        result = ingest_pdf("/tmp/audit.pdf", namespace="new-session")

        self.assertEqual(result["chunks"], 1)
        vector_store.add_documents.assert_called_once()


if __name__ == "__main__":
    unittest.main()
