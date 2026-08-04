"""Small SQLite repository for frontend conversation history."""

import json
import os
import sqlite3
import threading
from contextlib import closing
from datetime import datetime, timezone
from uuid import uuid4

from app.core.paths import CONVERSATION_DB_PATH
from app.schemas.chat import Agent, Conversation, Message
from app.services.redis_service import redis_service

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
    def __init__(self) -> None:
        self._database_path = CONVERSATION_DB_PATH
        self._database_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        with closing(self._connect()) as connection, connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS conversations (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    agent_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS messages (
                    id TEXT PRIMARY KEY,
                    conversation_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    agent_json TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (conversation_id) REFERENCES conversations(id)
                        ON DELETE CASCADE
                );
                """
            )

    def _connect(self) -> sqlite3.Connection:
        """Open a fresh connection so reloads cannot retain an unlinked database."""
        connection = sqlite3.connect(
            self._database_path,
            timeout=5,
            check_same_thread=False,
        )
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA busy_timeout = 5000")
        return connection

    def _conversation_cache_key(self, conversation_id: str) -> str:
        return redis_service.key("conversation", conversation_id)

    def _conversation_list_cache_key(self) -> str:
        return redis_service.key("conversation_list")

    def _cache_conversation(self, conversation: Conversation) -> None:
        redis_service.set_json(
            self._conversation_cache_key(conversation.id),
            conversation.model_dump(),
            ttl_seconds=CONVERSATION_CACHE_TTL_SECONDS,
        )

    def _invalidate_conversation_cache(self, conversation_id: str | None = None) -> None:
        redis_service.delete(self._conversation_list_cache_key())
        if conversation_id:
            redis_service.delete(self._conversation_cache_key(conversation_id))

    def create(self, title: str = "New conversation") -> Conversation:
        conversation_id = str(uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                "INSERT INTO conversations VALUES (?, ?, ?, ?, ?)",
                (conversation_id, title, DEFAULT_AGENT.model_dump_json(), now, now),
            )
        self._invalidate_conversation_cache()
        return self.get(conversation_id)

    def list(self) -> list[Conversation]:
        cached_ids = redis_service.get_json(self._conversation_list_cache_key())
        if isinstance(cached_ids, list):
            try:
                return [self.get(str(conversation_id)) for conversation_id in cached_ids]
            except KeyError:
                self._invalidate_conversation_cache()

        with self._lock, closing(self._connect()) as connection:
            rows = connection.execute(
                "SELECT id FROM conversations ORDER BY updated_at DESC"
            ).fetchall()
        redis_service.set_json(
            self._conversation_list_cache_key(),
            [row["id"] for row in rows],
            ttl_seconds=CONVERSATION_CACHE_TTL_SECONDS,
        )
        return [self.get(row["id"]) for row in rows]

    def get(self, conversation_id: str) -> Conversation:
        cached = redis_service.get_json(self._conversation_cache_key(conversation_id))
        if cached:
            try:
                return Conversation.model_validate(cached)
            except ValueError:
                redis_service.delete(self._conversation_cache_key(conversation_id))

        with self._lock, closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT * FROM conversations WHERE id = ?", (conversation_id,)
            ).fetchone()
            message_rows = connection.execute(
                "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at",
                (conversation_id,),
            ).fetchall()
        if row is None:
            raise KeyError(conversation_id)
        created = datetime.fromisoformat(row["created_at"])
        now = datetime.now(timezone.utc)
        group = "Today" if created.date() == now.date() else "Previous 7 days"
        messages = [
            Message(
                id=item["id"],
                role=item["role"],
                content=item["content"],
                timestamp=item["created_at"],
                agent=_load_agent(item["agent_json"])
                if item["agent_json"]
                else None,
            )
            for item in message_rows
        ]
        conversation = Conversation(
            id=row["id"],
            title=row["title"],
            group=group,
            specialist=_load_agent(row["agent_json"]),
            messages=messages,
        )
        self._cache_conversation(conversation)
        return conversation

    def rename(self, conversation_id: str, title: str) -> Conversation:
        with self._lock, closing(self._connect()) as connection, connection:
            result = connection.execute(
                "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
                (title, datetime.now(timezone.utc).isoformat(), conversation_id),
            )
        if result.rowcount == 0:
            raise KeyError(conversation_id)
        self._invalidate_conversation_cache(conversation_id)
        return self.get(conversation_id)

    def delete(self, conversation_id: str) -> None:
        with self._lock, closing(self._connect()) as connection, connection:
            connection.execute(
                "DELETE FROM messages WHERE conversation_id = ?", (conversation_id,)
            )
            result = connection.execute(
                "DELETE FROM conversations WHERE id = ?", (conversation_id,)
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
        with self._lock, closing(self._connect()) as connection, connection:
            conversation = connection.execute(
                "SELECT title FROM conversations WHERE id = ?", (conversation_id,)
            ).fetchone()
            if conversation is None:
                raise KeyError(conversation_id)
            title = conversation["title"]
            if role == "user" and title == "New conversation":
                compact = " ".join(content.split())
                title = compact[:42] + ("…" if len(compact) > 42 else "")
            agent_json = agent.model_dump_json() if agent else None
            connection.execute(
                "INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?)",
                (
                    message.id,
                    conversation_id,
                    role,
                    content,
                    agent_json,
                    message.timestamp,
                ),
            )
            connection.execute(
                "UPDATE conversations SET title = ?, agent_json = COALESCE(?, agent_json), updated_at = ? WHERE id = ?",
                (title, agent_json, message.timestamp, conversation_id),
            )
        self._invalidate_conversation_cache(conversation_id)
        return message


conversation_store = ConversationStore()
