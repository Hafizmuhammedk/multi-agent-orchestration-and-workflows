"""Owner-scoped SQLAlchemy repository for conversation history."""

from __future__ import annotations

import hashlib
import json
import os
import threading
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from sqlalchemy import (
    Column,
    ForeignKey,
    MetaData,
    PrimaryKeyConstraint,
    String,
    Table,
    Text,
    delete,
    insert,
    inspect,
    select,
    text,
    update,
)
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError

from app.core.database import create_database_engine
from app.core.security import DEFAULT_OWNER_ID, current_owner_id
from app.schemas.chat import Agent, Conversation, Message
from app.services.valkey_service import valkey_service

DEFAULT_AGENT = Agent(id="course-advisor", name="Alex", role="Course Advisor")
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


def _owner(owner_id: str | None) -> str:
    return owner_id or current_owner_id()


class ConversationStore:
    """Persist owner-scoped conversations with a local SQLite test fallback."""

    def __init__(self, database_url: str | None = None) -> None:
        self._database_url = database_url
        self._engine: Engine | None = None
        self._lock = threading.RLock()
        self._metadata = MetaData()
        self._conversations = Table(
            "conversations",
            self._metadata,
            Column("id", String(64), primary_key=True),
            Column("owner_id", String(128), nullable=False, default=DEFAULT_OWNER_ID),
            Column("status", String(16), nullable=False, default="active"),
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
        self._completed_turns = Table(
            "completed_chat_turns",
            self._metadata,
            Column("conversation_id", String(64), nullable=False),
            Column("request_id", String(64), nullable=False),
            Column("response", Text, nullable=False),
            Column("agent_json", Text, nullable=False),
            Column("assistant_message_id", String(64), nullable=False),
            Column("created_at", String(64), nullable=False),
            PrimaryKeyConstraint("conversation_id", "request_id"),
        )
        self._contact_submissions = Table(
            "contact_submissions",
            self._metadata,
            Column("fingerprint", String(64), primary_key=True),
            Column("conversation_id", String(64), nullable=False, index=True),
            Column("created_at", String(64), nullable=False),
        )
        self._schema_versions = Table(
            "mentrex_schema_versions",
            self._metadata,
            Column("version", String(32), primary_key=True),
            Column("applied_at", String(64), nullable=False),
        )

    def initialize(self) -> None:
        """Create the engine, apply compatibility migrations, and create tables."""
        with self._lock:
            if self._engine is not None:
                return
            engine = create_database_engine(self._database_url)
            # Existing installations need ownership columns before SQLAlchemy can
            # issue owner-scoped queries. New installations receive them via
            # create_all directly.
            self._metadata.create_all(engine)
            self._apply_schema_migrations(engine)
            self._metadata.create_all(engine)
            self._engine = engine

    def _apply_schema_migrations(self, engine: Engine) -> None:
        inspector = inspect(engine)
        if "conversations" not in inspector.get_table_names():
            return
        columns = {item["name"] for item in inspector.get_columns("conversations")}
        statements: list[str] = []
        if "owner_id" not in columns:
            statements.append(
                "ALTER TABLE conversations ADD COLUMN owner_id VARCHAR(128) "
                "NOT NULL DEFAULT 'local'"
            )
        if "status" not in columns:
            statements.append(
                "ALTER TABLE conversations ADD COLUMN status VARCHAR(16) "
                "NOT NULL DEFAULT 'active'"
            )
        with engine.begin() as connection:
            for statement in statements:
                connection.execute(text(statement))
            connection.execute(
                text(
                    "CREATE INDEX IF NOT EXISTS ix_conversations_owner_updated "
                    "ON conversations (owner_id, updated_at)"
                )
            )
            if statements:
                connection.execute(
                    text(
                        "INSERT INTO mentrex_schema_versions (version, applied_at) "
                        "VALUES (:version, :applied_at) ON CONFLICT (version) DO NOTHING"
                    ),
                    {
                        "version": "2026_08_owner_scope",
                        "applied_at": datetime.now(timezone.utc).isoformat(),
                    },
                )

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

    def check_health(self) -> bool:
        try:
            with self._db.connect() as connection:
                connection.execute(text("SELECT 1"))
            return True
        except Exception:
            return False

    @staticmethod
    def _owner_scope(owner_id: str) -> str:
        return hashlib.sha256(owner_id.encode("utf-8")).hexdigest()[:16]

    def _conversation_cache_key(self, conversation_id: str, owner_id: str) -> str:
        return valkey_service.key(
            "conversation",
            self._owner_scope(owner_id),
            conversation_id,
        )

    def _conversation_list_cache_key(self, owner_id: str) -> str:
        return valkey_service.key("conversation_list", self._owner_scope(owner_id))

    def _cache_conversation(self, conversation: Conversation, owner_id: str) -> None:
        valkey_service.set_json(
            self._conversation_cache_key(conversation.id, owner_id),
            conversation.model_dump(),
            ttl_seconds=CONVERSATION_CACHE_TTL_SECONDS,
        )

    def _invalidate_conversation_cache(
        self,
        owner_id: str,
        conversation_id: str | None = None,
    ) -> None:
        valkey_service.delete(
            self._conversation_list_cache_key(owner_id),
            valkey_service.key("conversation_list"),
        )
        if conversation_id:
            valkey_service.delete(
                self._conversation_cache_key(conversation_id, owner_id),
                valkey_service.key("conversation", conversation_id),
            )

    def clear_cache_strict(self, owner_id: str, conversation_id: str) -> None:
        """Require cache cleanup before final durable deletion."""
        valkey_service.delete_required(
            self._conversation_list_cache_key(owner_id),
            valkey_service.key("conversation_list"),
            self._conversation_cache_key(conversation_id, owner_id),
            valkey_service.key("conversation", conversation_id),
        )

    def create(
        self,
        title: str = "New conversation",
        owner_id: str | None = None,
    ) -> Conversation:
        owner = _owner(owner_id)
        conversation_id = str(uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._db.begin() as connection:
            connection.execute(
                insert(self._conversations).values(
                    id=conversation_id,
                    owner_id=owner,
                    status="active",
                    title=title,
                    agent_json=DEFAULT_AGENT.model_dump_json(),
                    created_at=now,
                    updated_at=now,
                )
            )
        self._invalidate_conversation_cache(owner)
        return self.get(conversation_id, owner)

    def list(
        self,
        owner_id: str | None = None,
        *,
        limit: int = 100,
        offset: int = 0,
    ) -> list[Conversation]:
        owner = _owner(owner_id)
        safe_limit = min(200, max(1, limit))
        safe_offset = max(0, offset)
        use_cache = safe_limit == 100 and safe_offset == 0
        if use_cache:
            cached_ids = valkey_service.get_json(
                self._conversation_list_cache_key(owner)
            )
            if isinstance(cached_ids, list):
                try:
                    return [self.get(str(item), owner) for item in cached_ids]
                except KeyError:
                    self._invalidate_conversation_cache(owner)

        with self._lock, self._db.connect() as connection:
            rows = connection.execute(
                select(self._conversations)
                .where(
                    self._conversations.c.owner_id == owner,
                    self._conversations.c.status == "active",
                )
                .order_by(self._conversations.c.updated_at.desc())
                .limit(safe_limit)
                .offset(safe_offset)
            ).mappings().all()
        conversation_ids = [str(row["id"]) for row in rows]
        messages_by_conversation: dict[str, list] = {
            conversation_id: [] for conversation_id in conversation_ids
        }
        if conversation_ids:
            with self._lock, self._db.connect() as connection:
                message_rows = connection.execute(
                    select(self._messages)
                    .where(self._messages.c.conversation_id.in_(conversation_ids))
                    .order_by(self._messages.c.created_at)
                ).mappings().all()
            for message_row in message_rows:
                messages_by_conversation[str(message_row["conversation_id"])].append(
                    message_row
                )
        conversations = [
            self._build_conversation(
                row,
                messages_by_conversation[str(row["id"])],
            )
            for row in rows
        ]
        for conversation in conversations:
            self._cache_conversation(conversation, owner)
        if use_cache:
            valkey_service.set_json(
                self._conversation_list_cache_key(owner),
                conversation_ids,
                ttl_seconds=CONVERSATION_CACHE_TTL_SECONDS,
            )
        return conversations

    def get(
        self,
        conversation_id: str,
        owner_id: str | None = None,
        *,
        include_deleting: bool = False,
    ) -> Conversation:
        owner = _owner(owner_id)
        if not include_deleting:
            cached = valkey_service.get_json(
                self._conversation_cache_key(conversation_id, owner)
            )
            if cached:
                try:
                    return Conversation.model_validate(cached)
                except ValueError:
                    valkey_service.delete(
                        self._conversation_cache_key(conversation_id, owner)
                    )

        conditions = [
            self._conversations.c.id == conversation_id,
            self._conversations.c.owner_id == owner,
        ]
        if not include_deleting:
            conditions.append(self._conversations.c.status == "active")
        with self._lock, self._db.connect() as connection:
            row = connection.execute(
                select(self._conversations).where(*conditions)
            ).mappings().first()
            if row is None:
                raise KeyError(conversation_id)
            message_rows = connection.execute(
                select(self._messages)
                .where(self._messages.c.conversation_id == conversation_id)
                .order_by(self._messages.c.created_at)
            ).mappings().all()
        conversation = self._build_conversation(row, message_rows)
        if not include_deleting:
            self._cache_conversation(conversation, owner)
        return conversation

    def get_internal(self, conversation_id: str) -> Conversation:
        """Read a conversation for a trusted internal workflow such as email validation."""
        with self._lock, self._db.connect() as connection:
            row = connection.execute(
                select(self._conversations).where(
                    self._conversations.c.id == conversation_id,
                    self._conversations.c.status == "active",
                )
            ).mappings().first()
            if row is None:
                raise KeyError(conversation_id)
            messages = connection.execute(
                select(self._messages)
                .where(self._messages.c.conversation_id == conversation_id)
                .order_by(self._messages.c.created_at)
            ).mappings().all()
        return self._build_conversation(row, messages)

    def _build_conversation(self, row, message_rows) -> Conversation:
        created = datetime.fromisoformat(str(row["created_at"]))
        now = datetime.now(timezone.utc)
        age_days = max(0, (now.date() - created.date()).days)
        group = "Today" if age_days == 0 else "Previous 7 days"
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
        return Conversation(
            id=str(row["id"]),
            title=str(row["title"]),
            group=group,
            specialist=_load_agent(str(row["agent_json"])),
            messages=messages,
        )

    def rename(
        self,
        conversation_id: str,
        title: str,
        owner_id: str | None = None,
    ) -> Conversation:
        owner = _owner(owner_id)
        with self._lock, self._db.begin() as connection:
            result = connection.execute(
                update(self._conversations)
                .where(
                    self._conversations.c.id == conversation_id,
                    self._conversations.c.owner_id == owner,
                    self._conversations.c.status == "active",
                )
                .values(title=title, updated_at=datetime.now(timezone.utc).isoformat())
            )
        if result.rowcount == 0:
            raise KeyError(conversation_id)
        self._invalidate_conversation_cache(owner, conversation_id)
        return self.get(conversation_id, owner)

    def mark_deleting(self, conversation_id: str, owner_id: str | None = None) -> None:
        owner = _owner(owner_id)
        with self._lock, self._db.begin() as connection:
            result = connection.execute(
                update(self._conversations)
                .where(
                    self._conversations.c.id == conversation_id,
                    self._conversations.c.owner_id == owner,
                )
                .values(status="deleting")
            )
        if result.rowcount == 0:
            raise KeyError(conversation_id)
        self._invalidate_conversation_cache(owner, conversation_id)

    def list_expired(
        self,
        retention_days: int,
        *,
        limit: int = 100,
    ) -> list[tuple[str, str]]:
        """Return inactive conversations eligible for complete resource cleanup."""
        if retention_days <= 0:
            return []
        cutoff = (
            datetime.now(timezone.utc) - timedelta(days=retention_days)
        ).isoformat()
        with self._lock, self._db.connect() as connection:
            rows = connection.execute(
                select(
                    self._conversations.c.id,
                    self._conversations.c.owner_id,
                )
                .where(self._conversations.c.updated_at < cutoff)
                .order_by(self._conversations.c.updated_at)
                .limit(min(1000, max(1, limit)))
            ).mappings().all()
        return [(str(row["id"]), str(row["owner_id"])) for row in rows]

    def restore_active(self, conversation_id: str, owner_id: str | None = None) -> None:
        owner = _owner(owner_id)
        with self._lock, self._db.begin() as connection:
            connection.execute(
                update(self._conversations)
                .where(
                    self._conversations.c.id == conversation_id,
                    self._conversations.c.owner_id == owner,
                )
                .values(status="active")
            )
        self._invalidate_conversation_cache(owner, conversation_id)

    def delete(self, conversation_id: str, owner_id: str | None = None) -> None:
        owner = _owner(owner_id)
        with self._lock, self._db.begin() as connection:
            owned = connection.execute(
                select(self._conversations.c.id).where(
                    self._conversations.c.id == conversation_id,
                    self._conversations.c.owner_id == owner,
                )
            ).first()
            if owned is None:
                raise KeyError(conversation_id)
            connection.execute(
                delete(self._completed_turns).where(
                    self._completed_turns.c.conversation_id == conversation_id
                )
            )
            connection.execute(
                delete(self._contact_submissions).where(
                    self._contact_submissions.c.conversation_id == conversation_id
                )
            )
            connection.execute(
                delete(self._messages).where(
                    self._messages.c.conversation_id == conversation_id
                )
            )
            connection.execute(
                delete(self._conversations).where(
                    self._conversations.c.id == conversation_id,
                    self._conversations.c.owner_id == owner,
                )
            )
        self._invalidate_conversation_cache(owner, conversation_id)

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        agent: Agent | None = None,
        owner_id: str | None = None,
    ) -> Message:
        owner = _owner(owner_id)
        message = Message(
            id=str(uuid4()),
            role=role,
            content=content,
            timestamp=datetime.now(timezone.utc).isoformat(),
            agent=agent,
        )
        with self._lock, self._db.begin() as connection:
            row = connection.execute(
                select(self._conversations.c.title).where(
                    self._conversations.c.id == conversation_id,
                    self._conversations.c.owner_id == owner,
                    self._conversations.c.status == "active",
                )
            ).mappings().first()
            if row is None:
                raise KeyError(conversation_id)
            title = self._title_for_message(str(row["title"]), role, content)
            self._insert_message(connection, conversation_id, message)
            self._update_conversation(connection, conversation_id, title, message)
        self._invalidate_conversation_cache(owner, conversation_id)
        return message

    def add_turn(
        self,
        conversation_id: str,
        user_content: str,
        response: str,
        agent: Agent,
        *,
        request_id: str | None = None,
        owner_id: str | None = None,
    ) -> Message:
        """Atomically persist a completed user/assistant turn."""
        owner = _owner(owner_id)
        existing = self.get_completed_turn(conversation_id, request_id, owner)
        if existing is not None:
            return existing[2]

        user_message = Message(
            id=str(uuid4()),
            role="user",
            content=user_content,
            timestamp=datetime.now(timezone.utc).isoformat(),
        )
        assistant_message = Message(
            id=str(uuid4()),
            role="assistant",
            content=response,
            timestamp=datetime.now(timezone.utc).isoformat(),
            agent=agent,
        )
        try:
            with self._lock, self._db.begin() as connection:
                row = connection.execute(
                    select(self._conversations.c.title).where(
                        self._conversations.c.id == conversation_id,
                        self._conversations.c.owner_id == owner,
                        self._conversations.c.status == "active",
                    )
                ).mappings().first()
                if row is None:
                    raise KeyError(conversation_id)
                title = self._title_for_message(
                    str(row["title"]), "user", user_content
                )
                self._insert_message(connection, conversation_id, user_message)
                self._insert_message(connection, conversation_id, assistant_message)
                self._update_conversation(
                    connection,
                    conversation_id,
                    title,
                    assistant_message,
                )
                if request_id:
                    connection.execute(
                        insert(self._completed_turns).values(
                            conversation_id=conversation_id,
                            request_id=request_id,
                            response=response,
                            agent_json=agent.model_dump_json(),
                            assistant_message_id=assistant_message.id,
                            created_at=assistant_message.timestamp,
                        )
                    )
        except IntegrityError:
            existing = self.get_completed_turn(conversation_id, request_id, owner)
            if existing is None:
                raise
            return existing[2]
        self._invalidate_conversation_cache(owner, conversation_id)
        return assistant_message

    def get_completed_turn(
        self,
        conversation_id: str,
        request_id: str | None,
        owner_id: str | None = None,
    ) -> tuple[str, Agent, Message] | None:
        if not request_id:
            return None
        owner = _owner(owner_id)
        with self._lock, self._db.connect() as connection:
            row = connection.execute(
                select(self._completed_turns)
                .join(
                    self._conversations,
                    self._conversations.c.id
                    == self._completed_turns.c.conversation_id,
                )
                .where(
                    self._completed_turns.c.conversation_id == conversation_id,
                    self._completed_turns.c.request_id == request_id,
                    self._conversations.c.owner_id == owner,
                    self._conversations.c.status == "active",
                )
            ).mappings().first()
        if row is None:
            return None
        agent = _load_agent(str(row["agent_json"]))
        message = Message(
            id=str(row["assistant_message_id"]),
            role="assistant",
            content=str(row["response"]),
            timestamp=str(row["created_at"]),
            agent=agent,
        )
        return str(row["response"]), agent, message

    def claim_contact_submission(self, conversation_id: str, fingerprint: str) -> bool:
        try:
            with self._lock, self._db.begin() as connection:
                connection.execute(
                    insert(self._contact_submissions).values(
                        fingerprint=fingerprint,
                        conversation_id=conversation_id,
                        created_at=datetime.now(timezone.utc).isoformat(),
                    )
                )
            return True
        except IntegrityError:
            return False

    def release_contact_submission(self, fingerprint: str) -> None:
        with self._lock, self._db.begin() as connection:
            connection.execute(
                delete(self._contact_submissions).where(
                    self._contact_submissions.c.fingerprint == fingerprint
                )
            )

    @staticmethod
    def _title_for_message(title: str, role: str, content: str) -> str:
        if role != "user" or title != "New conversation":
            return title
        compact = " ".join(content.split())
        return compact[:42] + ("…" if len(compact) > 42 else "")

    def _insert_message(self, connection, conversation_id: str, message: Message) -> None:
        connection.execute(
            insert(self._messages).values(
                id=message.id,
                conversation_id=conversation_id,
                role=message.role,
                content=message.content,
                agent_json=message.agent.model_dump_json() if message.agent else None,
                created_at=message.timestamp,
            )
        )

    def _update_conversation(
        self,
        connection,
        conversation_id: str,
        title: str,
        message: Message,
    ) -> None:
        values = {"title": title, "updated_at": message.timestamp}
        if message.agent:
            values["agent_json"] = message.agent.model_dump_json()
        connection.execute(
            update(self._conversations)
            .where(self._conversations.c.id == conversation_id)
            .values(**values)
        )


conversation_store = ConversationStore()
