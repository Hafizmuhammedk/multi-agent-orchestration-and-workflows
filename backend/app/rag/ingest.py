import os
import sys
import hashlib
from pathlib import Path

import pypdf
from dotenv import load_dotenv

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_pinecone import PineconeVectorStore
from pinecone import Pinecone
from pinecone.exceptions import NotFoundException

load_dotenv()

DEFAULT_NAMESPACE = "default"


def normalize_namespace(namespace: str | None = None) -> str:
    """Return the Pinecone namespace used for one conversation's PDFs."""

    value = (namespace or os.getenv("RAG_DEFAULT_NAMESPACE") or DEFAULT_NAMESPACE).strip()
    return value or DEFAULT_NAMESPACE


def load_pdf_pages(file_path: str) -> list[Document]:
    """Load PDF and return pages as LangChain Documents."""

    reader = pypdf.PdfReader(file_path)

    source_name = Path(file_path).name
    return [
        Document(
            page_content=page.extract_text() or "",
            metadata={
                "source_name": source_name,
                "page": i + 1,
            },
        )
        for i, page in enumerate(reader.pages)
    ]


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


def ingest_pdf(file_path: str, namespace: str | None = None) -> dict[str, object]:
    """Replace one PDF's vectors and store its current extracted content."""

    target_namespace = normalize_namespace(namespace)
    docs = load_pdf_pages(file_path)
    chunks = [chunk for chunk in split_documents(docs) if chunk.page_content.strip()]
    if not chunks:
        raise ValueError("The PDF does not contain extractable text.")

    vector_store = get_vector_store(namespace=target_namespace)
    source_name = Path(file_path).name
    replacement_filters = (
        {"source_name": {"$eq": source_name}},
        {"source": {"$eq": str(Path(file_path))}},
    )
    for replacement_filter in replacement_filters:
        try:
            vector_store.delete(filter=replacement_filter)
        except NotFoundException:
            break
    ids = [
        hashlib.sha256(
            (
                f"{target_namespace}:{source_name}:{index}:"
                f"{chunk.metadata.get('page', '')}:{chunk.page_content}"
            ).encode("utf-8")
        ).hexdigest()
        for index, chunk in enumerate(chunks)
    ]
    vector_store.add_documents(chunks, ids=ids)

    return {
        "source": source_name,
        "pages": len(docs),
        "chunks": len(chunks),
        "namespace": target_namespace,
    }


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
