ALTER TABLE friendships
    ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP WITHOUT TIME ZONE;

UPDATE friendships
SET accepted_at = created_at
WHERE status = 'accepted' AND accepted_at IS NULL;
