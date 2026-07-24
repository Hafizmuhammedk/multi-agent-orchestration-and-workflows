import os
from dotenv import load_dotenv

from langchain_google_genai import GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI
from langchain_pinecone import PineconeVectorStore
from pinecone import Pinecone

from langchain_core.prompts import ChatPromptTemplate

load_dotenv()


# 1. Load embeddings (same model used during indexing)
embeddings = GoogleGenerativeAIEmbeddings(
    model="models/gemini-embedding-001",
    api_key=os.getenv("GOOGLE_API_KEY")
)


# 2. Connect to Pinecone
pc = Pinecone(api_key=os.getenv("PINECONE_API_KEY"))

index_name = os.getenv("index_name")
index = pc.Index(index_name)


vector_store = PineconeVectorStore(
    embedding=embeddings,
    index=index
)


# 3. Retriever
retriever = vector_store.as_retriever(
    search_kwargs={
        "k": 5   # retrieve top 5 relevant chunks
    }
)


# 4. Gemini LLM
llm = ChatGoogleGenerativeAI(
    model="gemini-2.5-flash",
    google_api_key=os.getenv("GOOGLE_API_KEY"),
    temperature=0
)


# 5. Prompt
prompt = ChatPromptTemplate.from_template(
"""
You are an AI assistant answering questions from a document.

Use only the provided context.
If the answer is not in the context, say you don't know.

Context:
{context}

Question:
{question}

Answer:
"""
)


# 6. Inference function
def ask_question(question):

    # Retrieve documents from Pinecone
    docs = retriever.invoke(question)

    context = "\n\n".join(
        [doc.page_content for doc in docs]
    )

    # Create prompt
    formatted_prompt = prompt.format(
        context=context,
        question=question
    )

    # Generate answer
    response = llm.invoke(formatted_prompt)

    return response.content


# Test inference
while True:
    query = input("\nAsk: ")

    if query.lower() == "exit":
        break

    answer = ask_question(query)

    print("\nAnswer:")
    print(answer)