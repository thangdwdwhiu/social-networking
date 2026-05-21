ALTER TABLE posts
    ADD COLUMN video_url VARCHAR(500),
    ADD COLUMN video_thumbnail VARCHAR(500),
    ADD COLUMN video_duration NUMERIC(10,2);
