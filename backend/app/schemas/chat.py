from typing import Literal

from pydantic import BaseModel, Field


class Agent(BaseModel):
    id: Literal["course-advisor", "financial-manager", "web-mentor"]
    name: Literal["Alex", "Simon", "Ethan"]
    role: str


class Message(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    timestamp: str
    agent: Agent | None = None


class Conversation(BaseModel):
    id: str
    title: str
    group: Literal["Today", "Previous 7 days"]
    specialist: Agent
    messages: list[Message] = Field(default_factory=list)


class ChatRequest(BaseModel):
    """Body for POST /chat and POST /chat/stream."""

    message: str = Field(min_length=1)
    session_id: str = "default"


class ChatResponse(BaseModel):
    """Response from POST /chat."""

    response: str
    session_id: str
    agent: Agent
    message: Message


class RagAskRequest(BaseModel):
    """Body for direct PDF RAG questions."""

    question: str = Field(min_length=1)
    session_id: str = "default"
    k: int = Field(default=5, ge=1, le=20)


class RagAskResponse(BaseModel):
    """Direct PDF RAG answer."""

    answer: str
    session_id: str
    agent: Agent


class RagUploadResponse(BaseModel):
    """Response after indexing a PDF into the RAG store."""

    status: str
    file_name: str
    session_id: str
    namespace: str
    pages: int
    chunks: int


class ConversationCreate(BaseModel):
    title: str = Field(default="New conversation", min_length=1, max_length=80)


class ConversationRename(BaseModel):
    title: str = Field(min_length=1, max_length=80)
