-- NewsScope AI — article content enrichment metadata (Postgres / Supabase)
--
-- The articles.content column already exists in 001_initial_schema.sql. These
-- additive columns record whether public article-page extraction succeeded,
-- when it was last attempted, and a short error reason when it did not.
-- The local SQLite backend applies the same additive columns automatically in
-- app.database.session.init_db; this file is for hosted Postgres deployments.

BEGIN;

ALTER TABLE articles
    ADD COLUMN IF NOT EXISTS content_status VARCHAR(32);

ALTER TABLE articles
    ADD COLUMN IF NOT EXISTS content_fetched_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE articles
    ADD COLUMN IF NOT EXISTS content_error VARCHAR(500);

COMMENT ON COLUMN articles.content IS
    'Public article text extracted from the publisher page for embeddings and AI grounding (capped, robots.txt respected, no paywall/login bypass). Only short attributed previews are shown through the API.';

COMMENT ON COLUMN articles.content_status IS
    'Outcome of the latest extraction attempt: extracted, robots_blocked, http_error, fetch_error, unsupported_content, no_content, unsafe_url.';

COMMIT;
