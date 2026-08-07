import os
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints


def _positive_int(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except ValueError:
        return default


MAX_CHAT_MESSAGE_CHARS = _positive_int("MAX_CHAT_MESSAGE_CHARS", 8000)
MAX_RAG_QUESTION_CHARS = _positive_int("MAX_RAG_QUESTION_CHARS", 4000)
ChatMessage = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=MAX_CHAT_MESSAGE_CHARS,
    ),
]
RagQuestion = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=MAX_RAG_QUESTION_CHARS,
    ),
]
CleanTitle = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80),
]
SessionId = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=64,
        pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]*$",
    ),
]
RequestId = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=8,
        max_length=64,
        pattern=r"^[A-Za-z0-9._-]+$",
    ),
]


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

    message: ChatMessage
    session_id: SessionId = "default"
    request_id: RequestId | None = None


class ChatResponse(BaseModel):
    """Response from POST /chat."""

    response: str
    session_id: str
    agent: Agent
    message: Message


class RagAskRequest(BaseModel):
    """Body for direct PDF RAG questions."""

    question: RagQuestion
    session_id: SessionId = "default"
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
    title: CleanTitle = "New conversation"


class ConversationRename(BaseModel):
    title: CleanTitle
