"""SQLAlchemy repository for frontend conversation history."""

from __future__ import annotations

import json
import os
import threading
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import (
    Column,
    ForeignKey,
    MetaData,
    String,
    Table,
    Text,
    delete,
    insert,
    select,
    update,
)
from sqlalchemy.engine import Engine

from app.core.database import create_database_engine
from app.schemas.chat import Agent, Conversation, Message
from app.services.valkey_service import valkey_service

DEFAULT_AGENT = Agent(
    id="course-advisor",
    name="Alex",
    role="Course Advisor",
)
try:
    CONVERSATION_CACHE_TTL_SECONDS = int(
        os.getenv("CONVERSATION_CACHE_TTL_SECONDS", "86400")
    )
except ValueError:
    CONVERSATION_CACHE_TTL_SECONDS = 86400


def _load_agent(agent_json: str) -> Agent:
    data = json.loads(agent_json)
    if data.get("id") == "web-mentor":
        data["name"] = "Ethan"
    return Agent.model_validate(data)


class ConversationStore:
    """Persist conversations in PostgreSQL, with a local SQLite test fallback."""

    def __init__(self, database_url: str | None = None) -> None:
        self._database_url = database_url
        self._engine: Engine | None = None
        self._lock = threading.RLock()
        self._metadata = MetaData()
        self._conversations = Table(
            "conversations",
            self._metadata,
            Column("id", String(64), primary_key=True),
            Column("title", String(80), nullable=False),
            Column("agent_json", Text, nullable=False),
            Column("created_at", String(64), nullable=False),
            Column("updated_at", String(64), nullable=False, index=True),
        )
        self._messages = Table(
            "messages",
            self._metadata,
            Column("id", String(64), primary_key=True),
            Column(
                "conversation_id",
                String(64),
                ForeignKey("conversations.id", ondelete="CASCADE"),
                nullable=False,
                index=True,
            ),
            Column("role", String(16), nullable=False),
            Column("content", Text, nullable=False),
            Column("agent_json", Text),
            Column("created_at", String(64), nullable=False, index=True),
        )

    def initialize(self) -> None:
        """Create the engine and schema on first use."""
        with self._lock:
            if self._engine is not None:
                return
            engine = create_database_engine(self._database_url)
            self._metadata.create_all(engine)
            self._engine = engine

    def close(self) -> None:
        with self._lock:
            if self._engine is not None:
                self._engine.dispose()
                self._engine = None

    @property
    def _db(self) -> Engine:
        self.initialize()
        assert self._engine is not None
        return self._engine

    def _conversation_cache_key(self, conversation_id: str) -> str:
        return valkey_service.key("conversation", conversation_id)

    def _conversation_list_cache_key(self) -> str:
        return valkey_service.key("conversation_list")

    def _cache_conversation(self, conversation: Conversation) -> None:
        valkey_service.set_json(
            self._conversation_cache_key(conversation.id),
            conversation.model_dump(),
            ttl_seconds=CONVERSATION_CACHE_TTL_SECONDS,
        )

    def _invalidate_conversation_cache(self, conversation_id: str | None = None) -> None:
        valkey_service.delete(self._conversation_list_cache_key())
        if conversation_id:
            valkey_service.delete(self._conversation_cache_key(conversation_id))

    def create(self, title: str = "New conversation") -> Conversation:
        conversation_id = str(uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._db.begin() as connection:
            connection.execute(
                insert(self._conversations).values(
                    id=conversation_id,
                    title=title,
                    agent_json=DEFAULT_AGENT.model_dump_json(),
                    created_at=now,
                    updated_at=now,
                )
            )
        self._invalidate_conversation_cache()
        return self.get(conversation_id)

    def list(self) -> list[Conversation]:
        cached_ids = valkey_service.get_json(self._conversation_list_cache_key())
        if isinstance(cached_ids, list):
            try:
                return [self.get(str(conversation_id)) for conversation_id in cached_ids]
            except KeyError:
                self._invalidate_conversation_cache()

        with self._lock, self._db.connect() as connection:
            rows = connection.execute(
                select(self._conversations.c.id).order_by(
                    self._conversations.c.updated_at.desc()
                )
            ).mappings().all()
        conversation_ids = [str(row["id"]) for row in rows]
        valkey_service.set_json(
            self._conversation_list_cache_key(),
            conversation_ids,
            ttl_seconds=CONVERSATION_CACHE_TTL_SECONDS,
        )
        return [self.get(conversation_id) for conversation_id in conversation_ids]

    def get(self, conversation_id: str) -> Conversation:
        cached = valkey_service.get_json(self._conversation_cache_key(conversation_id))
        if cached:
            try:
                return Conversation.model_validate(cached)
            except ValueError:
                valkey_service.delete(self._conversation_cache_key(conversation_id))

        with self._lock, self._db.connect() as connection:
            row = connection.execute(
                select(self._conversations).where(
                    self._conversations.c.id == conversation_id
                )
            ).mappings().first()
            message_rows = connection.execute(
                select(self._messages)
                .where(self._messages.c.conversation_id == conversation_id)
                .order_by(self._messages.c.created_at)
            ).mappings().all()
        if row is None:
            raise KeyError(conversation_id)
        created = datetime.fromisoformat(str(row["created_at"]))
        now = datetime.now(timezone.utc)
        group = "Today" if created.date() == now.date() else "Previous 7 days"
        messages = [
            Message(
                id=str(item["id"]),
                role=str(item["role"]),
                content=str(item["content"]),
                timestamp=str(item["created_at"]),
                agent=_load_agent(str(item["agent_json"]))
                if item["agent_json"]
                else None,
            )
            for item in message_rows
        ]
        conversation = Conversation(
            id=str(row["id"]),
            title=str(row["title"]),
            group=group,
            specialist=_load_agent(str(row["agent_json"])),
            messages=messages,
        )
        self._cache_conversation(conversation)
        return conversation

    def rename(self, conversation_id: str, title: str) -> Conversation:
        with self._lock, self._db.begin() as connection:
            result = connection.execute(
                update(self._conversations)
                .where(self._conversations.c.id == conversation_id)
                .values(
                    title=title,
                    updated_at=datetime.now(timezone.utc).isoformat(),
                )
            )
        if result.rowcount == 0:
            raise KeyError(conversation_id)
        self._invalidate_conversation_cache(conversation_id)
        return self.get(conversation_id)

    def delete(self, conversation_id: str) -> None:
        with self._lock, self._db.begin() as connection:
            connection.execute(
                delete(self._messages).where(
                    self._messages.c.conversation_id == conversation_id
                )
            )
            result = connection.execute(
                delete(self._conversations).where(
                    self._conversations.c.id == conversation_id
                )
            )
        if result.rowcount == 0:
            raise KeyError(conversation_id)
        self._invalidate_conversation_cache(conversation_id)

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        agent: Agent | None = None,
    ) -> Message:
        message = Message(
            id=str(uuid4()),
            role=role,
            content=content,
            timestamp=datetime.now(timezone.utc).isoformat(),
            agent=agent,
        )
        with self._lock, self._db.begin() as connection:
            conversation = connection.execute(
                select(self._conversations.c.title).where(
                    self._conversations.c.id == conversation_id
                )
            ).mappings().first()
            if conversation is None:
                raise KeyError(conversation_id)
            title = str(conversation["title"])
            if role == "user" and title == "New conversation":
                compact = " ".join(content.split())
                title = compact[:42] + ("…" if len(compact) > 42 else "")
            agent_json = agent.model_dump_json() if agent else None
            connection.execute(
                insert(self._messages).values(
                    id=message.id,
                    conversation_id=conversation_id,
                    role=role,
                    content=content,
                    agent_json=agent_json,
                    created_at=message.timestamp,
                )
            )
            values: dict[str, str] = {
                "title": title,
                "updated_at": message.timestamp,
            }
            if agent_json is not None:
                values["agent_json"] = agent_json
            connection.execute(
                update(self._conversations)
                .where(self._conversations.c.id == conversation_id)
                .values(**values)
            )
        self._invalidate_conversation_cache(conversation_id)
        return message


conversation_store = ConversationStore()
