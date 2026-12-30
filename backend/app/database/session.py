"""Database engine and session management."""
from __future__ import annotations

import logging
from typing import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings
from app.models.models import Base

logger = logging.getLogger(__name__)


def normalize_database_url(url: str) -> str:
    """Convert Supabase/Render style URLs to a SQLAlchemy driver URL."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def build_engine(url: str | None = None) -> Engine:
    settings = get_settings()
    db_url = normalize_database_url(url or settings.database_url)
    if db_url.startswith("sqlite"):
        # Wait for in-flight writes (for example a background refresh sweep)
        # instead of failing dashboard reads with "database is locked".
        connect_args = {"check_same_thread": False, "timeout": 30}
        engine = create_engine(db_url, connect_args=connect_args, future=True)
    else:
        connect_args = {}
        # Supabase's transaction pooler (PgBouncer, port 6543) cannot keep server-side
        # prepared statements across transactions. Disabling psycopg's automatic
        # preparation keeps both pooled and direct Supabase connections working.
        if db_url.startswith("postgresql+psycopg"):
            connect_args["prepare_threshold"] = None
        engine = create_engine(
            db_url,
            connect_args=connect_args,
            pool_pre_ping=True,
            pool_size=settings.db_pool_size,
            max_overflow=settings.db_max_overflow,
            pool_recycle=settings.db_pool_recycle,
            future=True,
        )
    return engine


engine: Engine = build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


# Additive columns introduced after the initial schema. ``create_all`` creates
# missing tables but never alters existing ones, so local SQLite/Postgres files
# from earlier versions receive these columns here. Supabase/Postgres deployments
# can also apply migrations/003_article_content_enrichment.sql manually.
_ADDITIVE_ARTICLE_COLUMNS: tuple[tuple[str, str], ...] = (
    ("content_status", "ALTER TABLE articles ADD COLUMN content_status VARCHAR(32)"),
    ("content_fetched_at", "ALTER TABLE articles ADD COLUMN content_fetched_at TIMESTAMP"),
    ("content_error", "ALTER TABLE articles ADD COLUMN content_error VARCHAR(500)"),
)


def _ensure_additive_columns(target_engine: Engine) -> None:
    inspector = inspect(target_engine)
    if "articles" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("articles")}
    missing = [(name, ddl) for name, ddl in _ADDITIVE_ARTICLE_COLUMNS if name not in existing]
    if not missing:
        return
    with target_engine.begin() as connection:
        for _, ddl in missing:
            connection.execute(text(ddl))


def init_db(target_engine: Engine | None = None) -> None:
    """Create missing tables and additive columns. Safe to call repeatedly."""
    engine_to_use = target_engine or engine
    Base.metadata.create_all(bind=engine_to_use)
    _ensure_additive_columns(engine_to_use)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
