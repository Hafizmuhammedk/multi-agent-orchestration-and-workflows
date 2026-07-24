import os
from dotenv import load_dotenv
import pypdf
from langchain_core.documents import Document

from langchain_text_splitters import RecursiveCharacterTextSplitter

from langchain_google_genai import GoogleGenerativeAIEmbeddings

from langchain_pinecone import PineconeVectorStore
from pinecone import Pinecone

load_dotenv()

# Below is a minimal helper for demonstration purposes.
def load_pdf_pages(file_path: str) -> list[Document]:
    reader = pypdf.PdfReader(file_path)
    return [
        Document(
            page_content=page.extract_text() or "",
            metadata={"source": file_path, "page": i},
        )
        for i, page in enumerate(reader.pages)
    ]


file_path = "dl-curriculum.pdf"
docs = load_pdf_pages(file_path)
# print(f"docs : {docs}")
print(len(docs))

# Chunk
text_splitter = RecursiveCharacterTextSplitter(chunk_size = 1000,
                                               chunk_overlap = 200,)
all_splits = text_splitter.split_documents(docs)
print(f"Split documentation into {len(all_splits)} chunks.")
# print(f'docs{all_splits}')

# Embedding
embeddings = GoogleGenerativeAIEmbeddings(model="models/gemini-embedding-001",api_key=os.getenv('GOOGLE_API_KEY'))

# vector = embeddings.embed_query("What is deep learning?")
# print(len(vector))

# Vector db
index_name = os.getenv('index_name')
pc = Pinecone(api_key=os.getenv('PINECONE_API_KEY'))
index = pc.Index(index_name)

vector_store = PineconeVectorStore(embedding=embeddings, index=index)

vector_store.add_documents(documents=all_splits)
print(f"Indexed {len(all_splits)} chunks.")


