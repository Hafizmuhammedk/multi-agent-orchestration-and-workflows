"""Small SQLite repository for frontend conversation history."""

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from chat_schemas import Agent, Conversation, Message

DEFAULT_AGENT = Agent(
    id="web-mentor",
    name="Ethan",
    role="AI & Web Mentor",
)


def _load_agent(agent_json: str) -> Agent:
    data = json.loads(agent_json)
    if data.get("id") == "web-mentor":
        data["name"] = "Ethan"
    return Agent.model_validate(data)


class ConversationStore:
    def __init__(self) -> None:
        database_path = Path(__file__).parent / "tmp" / "conversations.db"
        database_path.parent.mkdir(parents=True, exist_ok=True)
        self._connection = sqlite3.connect(database_path, check_same_thread=False)
        self._connection.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._connection:
            self._connection.executescript(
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

    def create(self, title: str = "New conversation") -> Conversation:
        conversation_id = str(uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connection:
            self._connection.execute(
                "INSERT INTO conversations VALUES (?, ?, ?, ?, ?)",
                (conversation_id, title, DEFAULT_AGENT.model_dump_json(), now, now),
            )
        return self.get(conversation_id)

    def list(self) -> list[Conversation]:
        with self._lock:
            rows = self._connection.execute(
                "SELECT id FROM conversations ORDER BY updated_at DESC"
            ).fetchall()
        return [self.get(row["id"]) for row in rows]

    def get(self, conversation_id: str) -> Conversation:
        with self._lock:
            row = self._connection.execute(
                "SELECT * FROM conversations WHERE id = ?", (conversation_id,)
            ).fetchone()
            message_rows = self._connection.execute(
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
        return Conversation(
            id=row["id"],
            title=row["title"],
            group=group,
            specialist=_load_agent(row["agent_json"]),
            messages=messages,
        )

    def rename(self, conversation_id: str, title: str) -> Conversation:
        with self._lock, self._connection:
            result = self._connection.execute(
                "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
                (title, datetime.now(timezone.utc).isoformat(), conversation_id),
            )
        if result.rowcount == 0:
            raise KeyError(conversation_id)
        return self.get(conversation_id)

    def delete(self, conversation_id: str) -> None:
        with self._lock, self._connection:
            self._connection.execute(
                "DELETE FROM messages WHERE conversation_id = ?", (conversation_id,)
            )
            result = self._connection.execute(
                "DELETE FROM conversations WHERE id = ?", (conversation_id,)
            )
        if result.rowcount == 0:
            raise KeyError(conversation_id)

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
        with self._lock, self._connection:
            conversation = self._connection.execute(
                "SELECT title FROM conversations WHERE id = ?", (conversation_id,)
            ).fetchone()
            if conversation is None:
                raise KeyError(conversation_id)
            title = conversation["title"]
            if role == "user" and title == "New conversation":
                compact = " ".join(content.split())
                title = compact[:42] + ("…" if len(compact) > 42 else "")
            agent_json = agent.model_dump_json() if agent else None
            self._connection.execute(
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
            self._connection.execute(
                "UPDATE conversations SET title = ?, agent_json = COALESCE(?, agent_json), updated_at = ? WHERE id = ?",
                (title, agent_json, message.timestamp, conversation_id),
            )
        return message


conversation_store = ConversationStore()
