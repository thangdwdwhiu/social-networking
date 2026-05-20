DELETE FROM messages;

ALTER TABLE group_members ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMP;
