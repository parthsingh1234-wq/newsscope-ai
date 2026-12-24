"""Database engine and session management."""
from __future__ import annotations

import logging
from typing import Generator

from sqlalchemy import create_engine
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
        connect_args = {"check_same_thread": False}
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


def init_db(target_engine: Engine | None = None) -> None:
    """Create tables if they do not exist. Safe to call repeatedly."""
    Base.metadata.create_all(bind=target_engine or engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
