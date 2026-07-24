import os

from dotenv import load_dotenv

from pinecone import Pinecone

from agno.agent import Agent
from agno.models.google import Gemini

from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_pinecone import PineconeVectorStore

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


def retrieve_context(question: str, k: int = 5) -> str:
    vector_store = get_vector_store()

    docs = vector_store.similarity_search(
        question,
        k=k,
    )

    return "\n\n".join(doc.page_content for doc in docs)


agent = Agent(
    model=Gemini(
        id="gemini-2.5-flash",
        api_key=os.getenv("GOOGLE_API_KEY"),
    ),
    instructions=[
        "You are an AI assistant answering questions from a document.",
        "Answer ONLY from the provided context.",
        "If the answer is not present in the context, reply exactly: I don't know.",
        "Do not make up information.",
    ],
    markdown=True,
)


def ask_question(question: str):
    context = retrieve_context(question)

    prompt = f"""
Context:
{context}

Question:
{question}

Answer:
"""

    response = agent.run(prompt)

    return response.content


if __name__ == "__main__":
    while True:
        question = input("\nQuestion: ")

        if question.lower() in {"exit", "quit"}:
            break

        answer = ask_question(question)
        print(f"\nAnswer:\n{answer}")