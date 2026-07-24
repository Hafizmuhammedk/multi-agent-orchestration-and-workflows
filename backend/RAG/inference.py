import os

from dotenv import load_dotenv

from langchain_google_genai import (
    GoogleGenerativeAIEmbeddings,
    ChatGoogleGenerativeAI,
)

from langchain_pinecone import PineconeVectorStore
from pinecone import Pinecone

from langchain_core.prompts import ChatPromptTemplate

load_dotenv()


def get_embeddings():
    return GoogleGenerativeAIEmbeddings(
        model="models/gemini-embedding-001",
        api_key=os.getenv("GOOGLE_API_KEY"),
    )


def get_vector_store():

    embeddings = get_embeddings()

    pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))

    index = pc.Index(os.getenv("index_name"))

    return PineconeVectorStore(
        embedding=embeddings,
        index=index,
    )


def get_retriever(k=5):

    vector_store = get_vector_store()

    return vector_store.as_retriever(
        search_kwargs={"k": k}
    )


def get_llm():

    return ChatGoogleGenerativeAI(
        model="gemini-2.5-flash",
        google_api_key=os.getenv("GOOGLE_API_KEY"),
        temperature=0,
    )


def get_prompt():

    return ChatPromptTemplate.from_template(
        """
You are an AI assistant answering questions from a document.

Use only the provided context.

If the answer is not found in the context, say "I don't know."

Context:
{context}

Question:
{question}

Answer:
"""
    )


def ask_question(question: str):

    retriever = get_retriever()

    llm = get_llm()

    prompt = get_prompt()

    docs = retriever.invoke(question)

    context = "\n\n".join(
        doc.page_content
        for doc in docs
    )

    formatted_prompt = prompt.format(
        context=context,
        question=question,
    )

    response = llm.invoke(formatted_prompt)

    return response.content