ALTER TABLE posts
    ADD COLUMN IF NOT EXISTS visibility VARCHAR(16) NOT NULL DEFAULT 'PUBLIC';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'posts_visibility_valid' AND conrelid = 'posts'::regclass
    ) THEN
        ALTER TABLE posts ADD CONSTRAINT posts_visibility_valid
            CHECK (visibility IN ('PUBLIC', 'FRIENDS', 'PRIVATE', 'CUSTOM'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS post_media (
    id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    type VARCHAR(16) NOT NULL CHECK (type IN ('IMAGE', 'VIDEO')),
    url VARCHAR(1024) NOT NULL,
    thumbnail_url VARCHAR(1024),
    duration DOUBLE PRECISION,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_post_media_post_id ON post_media(post_id);

CREATE TABLE IF NOT EXISTS post_audiences (
    id BIGSERIAL PRIMARY KEY,
    post_id BIGINT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT post_audiences_post_user_unique UNIQUE (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_audiences_post_id ON post_audiences(post_id);
CREATE INDEX IF NOT EXISTS idx_post_audiences_user_id ON post_audiences(user_id);

-- Chuyen du lieu media cu (anh/video don le) sang bang post_media.
INSERT INTO post_media (post_id, type, url, position)
SELECT p.id, 'IMAGE', p.image_url, 0
FROM posts p
WHERE p.image_url IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM post_media pm WHERE pm.post_id = p.id);

INSERT INTO post_media (post_id, type, url, thumbnail_url, duration, position)
SELECT p.id, 'VIDEO', p.video_url, p.video_thumbnail, p.video_duration, 1
FROM posts p
WHERE p.video_url IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM post_media pm WHERE pm.post_id = p.id AND pm.type = 'VIDEO'
  );
