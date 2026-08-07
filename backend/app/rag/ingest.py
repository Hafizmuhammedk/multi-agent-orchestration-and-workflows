import os
import sys
import hashlib
from pathlib import Path
from uuid import uuid4

import pypdf
from dotenv import load_dotenv

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_pinecone import PineconeVectorStore
from pinecone import Pinecone
from pinecone.exceptions import NotFoundException

from app.core.logger import get_logger

load_dotenv()

DEFAULT_NAMESPACE = "default"
logger = get_logger(__name__)


def _positive_int(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError:
        return default


MAX_PDF_PAGES = _positive_int("MAX_PDF_PAGES", 200)
MAX_PDF_EXTRACTED_CHARS = _positive_int("MAX_PDF_EXTRACTED_CHARS", 1_000_000)
MAX_PDF_CHUNKS = _positive_int("MAX_PDF_CHUNKS", 2000)


def normalize_namespace(namespace: str | None = None) -> str:
    """Return the Pinecone namespace used for one conversation's PDFs."""

    value = (namespace or os.getenv("RAG_DEFAULT_NAMESPACE") or DEFAULT_NAMESPACE).strip()
    return value or DEFAULT_NAMESPACE


def load_pdf_pages(
    file_path: str,
    *,
    source_name: str | None = None,
) -> list[Document]:
    """Load PDF and return pages as LangChain Documents."""

    reader = pypdf.PdfReader(file_path)
    if len(reader.pages) > MAX_PDF_PAGES:
        raise ValueError(f"The PDF exceeds the {MAX_PDF_PAGES}-page limit.")

    safe_source_name = source_name or Path(file_path).name
    documents = []
    extracted_chars = 0
    for index, page in enumerate(reader.pages):
        content = page.extract_text() or ""
        extracted_chars += len(content)
        if extracted_chars > MAX_PDF_EXTRACTED_CHARS:
            raise ValueError(
                "The PDF contains more extractable text than the configured limit."
            )
        documents.append(
            Document(
                page_content=content,
                metadata={"source_name": safe_source_name, "page": index + 1},
            )
        )
    return documents


def split_documents(
    docs,
    chunk_size=1000,
    chunk_overlap=200,
):
    """Split documents into chunks."""

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
    )

    return splitter.split_documents(docs)


def get_embeddings():
    """Create embedding model."""

    return GoogleGenerativeAIEmbeddings(
        model="models/gemini-embedding-001",
        api_key=os.getenv("GOOGLE_API_KEY"),
    )


def get_vector_store(namespace: str | None = None):
    """Connect to Pinecone."""

    embeddings = get_embeddings()

    pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))

    index = pc.Index(os.getenv("index_name"))

    return PineconeVectorStore(
        embedding=embeddings,
        index=index,
        namespace=normalize_namespace(namespace),
    )


def ingest_pdf(
    file_path: str,
    namespace: str | None = None,
    source_name: str | None = None,
    *,
    retire_previous: bool = True,
) -> dict[str, object]:
    """Index a new document version, optionally retiring previous versions."""

    target_namespace = normalize_namespace(namespace)
    safe_source_name = source_name or Path(file_path).name
    source_version = uuid4().hex
    docs = load_pdf_pages(file_path, source_name=safe_source_name)
    chunks = [chunk for chunk in split_documents(docs) if chunk.page_content.strip()]
    if not chunks:
        raise ValueError("The PDF does not contain extractable text.")
    if len(chunks) > MAX_PDF_CHUNKS:
        raise ValueError(f"The PDF exceeds the {MAX_PDF_CHUNKS}-chunk limit.")

    for chunk in chunks:
        chunk.metadata["source_version"] = source_version

    vector_store = get_vector_store(namespace=target_namespace)
    ids = [
        hashlib.sha256(
            (
                f"{target_namespace}:{safe_source_name}:{source_version}:{index}:"
                f"{chunk.metadata.get('page', '')}:{chunk.page_content}"
            ).encode("utf-8")
        ).hexdigest()
        for index, chunk in enumerate(chunks)
    ]
    vector_store.add_documents(chunks, ids=ids)
    if retire_previous:
        retire_document_versions(
            target_namespace,
            safe_source_name,
            source_version,
            legacy_source_path=str(Path(file_path)),
        )

    return {
        "source": safe_source_name,
        "source_version": source_version,
        "pages": len(docs),
        "chunks": len(chunks),
        "namespace": target_namespace,
    }


def retire_document_versions(
    namespace: str,
    source_name: str,
    active_version: str,
    *,
    legacy_source_path: str | None = None,
) -> None:
    """Best-effort cleanup after a newly indexed version is fully activated."""
    target_namespace = normalize_namespace(namespace)
    vector_store = get_vector_store(namespace=target_namespace)
    try:
        vector_store.delete(
            filter={
                "$and": [
                    {"source_name": {"$eq": source_name}},
                    {"source_version": {"$ne": active_version}},
                ]
            }
        )
        if legacy_source_path:
            # Compatibility cleanup for vectors created by older path-based loaders.
            vector_store.delete(filter={"source": {"$eq": legacy_source_path}})
    except NotFoundException:
        pass
    except Exception:
        logger.exception(
            "New PDF version indexed but older vector cleanup failed - namespace=%s",
            target_namespace,
        )


def delete_document_version(
    namespace: str,
    source_name: str,
    source_version: str,
) -> None:
    """Remove one staged vector version when local activation fails."""
    vector_store = get_vector_store(namespace=normalize_namespace(namespace))
    vector_store.delete(
        filter={
            "$and": [
                {"source_name": {"$eq": source_name}},
                {"source_version": {"$eq": source_version}},
            ]
        }
    )


def delete_namespace(namespace: str) -> None:
    """Delete all vectors belonging to one conversation."""
    target_namespace = normalize_namespace(namespace)
    pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))
    index = pc.Index(os.getenv("index_name"))
    try:
        index.delete(delete_all=True, namespace=target_namespace)
    except NotFoundException:
        pass


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python ingest.py <path-to-pdf>")
        raise SystemExit(1)
    ingest_pdf(sys.argv[1])
