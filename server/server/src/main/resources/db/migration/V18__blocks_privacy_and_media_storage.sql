CREATE TABLE IF NOT EXISTS user_blocks (
    id BIGSERIAL PRIMARY KEY,
    blocker_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT user_blocks_pair_unique UNIQUE (blocker_id, blocked_id),
    CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_user_blocks_blocker ON user_blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked ON user_blocks(blocked_id);

CREATE TABLE IF NOT EXISTS user_privacy_settings (
    user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    who_can_message VARCHAR(24) NOT NULL DEFAULT 'EVERYONE',
    who_can_friend_request VARCHAR(24) NOT NULL DEFAULT 'EVERYONE',
    show_online_status BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP WITHOUT TIME ZONE
);

CREATE TABLE IF NOT EXISTS media_assets (
    id BIGSERIAL PRIMARY KEY,
    local_path VARCHAR(1024),
    local_url VARCHAR(512),
    cloudinary_url VARCHAR(512),
    asset_type VARCHAR(16),
    created_at TIMESTAMP WITHOUT TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_assets_local_url ON media_assets(local_url);
CREATE INDEX IF NOT EXISTS idx_media_assets_cloudinary_url ON media_assets(cloudinary_url);

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key VARCHAR(128) PRIMARY KEY,
    setting_value TEXT,
    updated_at TIMESTAMP WITHOUT TIME ZONE
);

INSERT INTO app_settings (setting_key, setting_value, updated_at)
VALUES
    ('storage.primary', 'SERVER', NOW()),
    ('storage.cloudinary_enabled', 'true', NOW())
ON CONFLICT (setting_key) DO NOTHING;
