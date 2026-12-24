"""Trending topics tests."""
from datetime import datetime, timedelta, timezone

from app.processing.trending import get_trending
from tests.conftest import make_article


def test_trending_empty_database(db):
    result = get_trending(db)
    assert result.topics == []
    assert result.window_hours >= 1


def test_trending_ranks_multi_publisher_topics(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    ndtv = next(s for s in seeded_sources if s.slug == "ndtv")
    now = datetime.now(timezone.utc)
    make_article(
        db, bbc, "Narendra Modi announces new artificial intelligence mission",
        "Prime Minister Narendra Modi launched a national artificial intelligence mission with new funding.",
        published_at=now - timedelta(hours=3),
    )
    make_article(
        db, cnn, "India launches artificial intelligence mission backed by Narendra Modi",
        "The artificial intelligence mission announced by Narendra Modi aims to build new data centres.",
        published_at=now - timedelta(hours=2),
    )
    make_article(
        db, ndtv, "Narendra Modi government expands artificial intelligence programme",
        "The government expanded its artificial intelligence programme with new research grants.",
        published_at=now - timedelta(hours=1),
    )
    make_article(
        db, bbc, "Cricket team wins dramatic final in Mumbai",
        "A last-ball six sealed a memorable victory for the home side in the tournament final.",
        published_at=now - timedelta(hours=1),
    )
    result = get_trending(db, limit=10)
    topics = {t.topic: t for t in result.topics}
    assert "Narendra Modi" in topics or "Artificial Intelligence" in topics
    top = result.topics[0]
    assert top.publisher_count >= 2
    assert top.article_count >= 2
    assert top.articles and all(a.url.startswith("http") for a in top.articles)
    # Topic saturated across all 4 articles should not dominate generic noise
    assert top.topic.lower() not in {"the", "news", "india"}
