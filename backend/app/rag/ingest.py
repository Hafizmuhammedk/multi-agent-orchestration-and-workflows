import os
import sys
from pathlib import Path

import pypdf
from dotenv import load_dotenv

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_pinecone import PineconeVectorStore
from pinecone import Pinecone

load_dotenv()

DEFAULT_NAMESPACE = "default"


def normalize_namespace(namespace: str | None = None) -> str:
    """Return the Pinecone namespace used for one conversation's PDFs."""

    value = (namespace or os.getenv("RAG_DEFAULT_NAMESPACE") or DEFAULT_NAMESPACE).strip()
    return value or DEFAULT_NAMESPACE


def load_pdf_pages(file_path: str) -> list[Document]:
    """Load PDF and return pages as LangChain Documents."""

    reader = pypdf.PdfReader(file_path)

    return [
        Document(
            page_content=page.extract_text() or "",
            metadata={
                "source": file_path,
                "page": i,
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
    """Load PDF and store embeddings in Pinecone."""

    target_namespace = normalize_namespace(namespace)
    docs = load_pdf_pages(file_path)

    print(f"Loaded {len(docs)} pages.")

    chunks = split_documents(docs)

    print(f"Created {len(chunks)} chunks.")

    vector_store = get_vector_store(namespace=target_namespace)

    vector_store.add_documents(chunks)

    print(f"Indexing completed in namespace '{target_namespace}'.")

    return {
        "source": Path(file_path).name,
        "pages": len(docs),
        "chunks": len(chunks),
        "namespace": target_namespace,
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python ingest.py <path-to-pdf>")
        raise SystemExit(1)
    ingest_pdf(sys.argv[1])
