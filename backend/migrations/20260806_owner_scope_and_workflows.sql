-- Reference production migration. The startup compatibility migrator in
-- ConversationStore applies the owner/status columns for existing deployments;
-- run this file through the deployment migration job before rolling out multiple
-- application instances.

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS owner_id VARCHAR(128) NOT NULL DEFAULT 'local';

ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active';

CREATE INDEX IF NOT EXISTS ix_conversations_owner_updated
    ON conversations (owner_id, updated_at);

CREATE TABLE IF NOT EXISTS completed_chat_turns (
    conversation_id VARCHAR(64) NOT NULL,
    request_id VARCHAR(64) NOT NULL,
    response TEXT NOT NULL,
    agent_json TEXT NOT NULL,
    assistant_message_id VARCHAR(64) NOT NULL,
    created_at VARCHAR(64) NOT NULL,
    PRIMARY KEY (conversation_id, request_id)
);

CREATE TABLE IF NOT EXISTS contact_submissions (
    fingerprint VARCHAR(64) PRIMARY KEY,
    conversation_id VARCHAR(64) NOT NULL,
    created_at VARCHAR(64) NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_contact_submissions_conversation_id
    ON contact_submissions (conversation_id);
