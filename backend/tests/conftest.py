"""Shared pytest fixtures. Environment is configured before importing the app."""
from __future__ import annotations

import os
import tempfile
from datetime import datetime, timedelta, timezone

import pytest

_TEST_DIR = tempfile.mkdtemp(prefix="newsscope_tests_")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DIR.replace(os.sep, '/')}/test.db"
os.environ["ADMIN_API_KEY"] = "test-admin-key"
os.environ["JWT_SECRET"] = "test-jwt-secret-0123456789abcdef0123456789abcdef"
os.environ["RATE_LIMIT_REQUESTS"] = "100000"
os.environ["EMBEDDING_MODE"] = "lightweight"
os.environ["AI_PROVIDER"] = "none"
os.environ["SEED_SOURCES_ON_STARTUP"] = "false"
os.environ["AUTO_CREATE_TABLES"] = "false"
os.environ["ENVIRONMENT"] = "test"
# Tests never hit publisher pages unless a test explicitly injects an extractor.
os.environ["CONTENT_ENRICHMENT_ENABLED"] = "false"

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import delete  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.database.seed import seed_sources  # noqa: E402
from app.database.session import SessionLocal, engine, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.models import (  # noqa: E402
    Article,
    Bookmark,
    Event,
    EventArticle,
    SearchHistory,
    Source,
    User,
)
from app.processing.classifier import classify_article  # noqa: E402
from app.processing.embeddings import get_embedding_service  # noqa: E402
from app.processing.text import canonicalize_url, content_hash, title_hash  # noqa: E402
from app.services.ai_news import clear_ai_news_cache  # noqa: E402
from app.services.refresh import reset_refresh_state  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _create_schema():
    init_db(engine)
    yield


@pytest.fixture(autouse=True)
def _clean_database():
    reset_refresh_state()
    clear_ai_news_cache()
    with SessionLocal() as db:
        for model in (EventArticle, Bookmark, SearchHistory, Event, Article, User, Source):
            db.execute(delete(model))
        db.commit()
    if hasattr(app.state, "rate_limiter"):
        app.state.rate_limiter.reset()
    yield


@pytest.fixture()
def db() -> Session:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client() -> TestClient:
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def admin_headers() -> dict[str, str]:
    return {"X-Admin-Key": "test-admin-key"}


@pytest.fixture()
def seeded_sources(db: Session) -> list[Source]:
    seed_sources(db)
    return list(db.query(Source).order_by(Source.id).all())


def make_article(
    db: Session,
    source: Source,
    title: str,
    summary: str,
    url: str | None = None,
    published_at: datetime | None = None,
    category: str | None = None,
    embed: bool = True,
) -> Article:
    published_at = published_at or datetime.now(timezone.utc) - timedelta(hours=1)
    url = url or f"https://example.test/{source.slug}/{abs(hash(title))}"
    cat = category or classify_article(title, summary)[0]
    article = Article(
        title=title,
        summary=summary,
        source_id=source.id,
        url=url,
        canonical_url=canonicalize_url(url),
        author="Test Author",
        category=cat,
        language="en",
        tags=[],
        published_at=published_at,
        collected_at=datetime.now(timezone.utc),
        title_hash=title_hash(title),
        content_hash=content_hash(title, summary),
    )
    db.add(article)
    db.commit()
    db.refresh(article)
    if embed:
        vector = get_embedding_service().embed_text(f"{title}. {summary}")
        article.embedding = vector
        db.commit()
        db.refresh(article)
    return article
