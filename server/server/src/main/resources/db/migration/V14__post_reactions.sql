ALTER TABLE likes
    ADD COLUMN reaction VARCHAR(12) NOT NULL DEFAULT 'LIKE',
    ADD CONSTRAINT likes_reaction_valid
        CHECK (reaction IN ('LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'ANGRY'));
