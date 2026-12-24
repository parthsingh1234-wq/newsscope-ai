-- NewsScope AI — OPTIONAL pgvector extension (Supabase)
--
-- Status: infrastructure only. The application currently computes semantic search
-- and clustering in Python using the JSON vector stored in articles.embedding.
-- This migration adds a nullable pgvector mirror column and an HNSW cosine index
-- so vector search can be pushed into PostgreSQL later without another schema
-- change. The backend does not read or populate embedding_vec yet — do not run
-- this expecting search to use it.
--
-- Requires the pgvector extension to be available on your Supabase project
-- (enabled by default on all current Supabase Postgres instances).

BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE articles
    ADD COLUMN IF NOT EXISTS embedding_vec vector(384);

-- HNSW works on an empty table and needs no training, unlike ivfflat.
CREATE INDEX IF NOT EXISTS ix_articles_embedding_vec_cosine
    ON articles USING hnsw (embedding_vec vector_cosine_ops);

COMMENT ON COLUMN articles.embedding_vec IS
    'Optional pgvector mirror of the 384-dim article embedding. Reserved for future database-side similarity search; not populated by the current backend.';

COMMIT;
