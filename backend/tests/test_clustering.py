"""Event clustering tests."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.models.models import Article, Event, EventArticle
from app.processing.clustering import rebuild_event_clusters
from tests.conftest import make_article


def _source(seeded_sources, slug):
    return next(s for s in seeded_sources if s.slug == slug)


def test_clusters_same_event_and_excludes_unrelated(db, seeded_sources):
    bbc = _source(seeded_sources, "bbc-news")
    cnn = _source(seeded_sources, "cnn")
    sky = _source(seeded_sources, "sky-news")
    ndtv = _source(seeded_sources, "ndtv")
    now = datetime.now(timezone.utc)

    a1 = make_article(
        db, bbc, "India and China agree to new border patrol pact",
        "India and China agreed to a new border patrol arrangement to reduce military tensions.",
        published_at=now - timedelta(hours=5),
    )
    a2 = make_article(
        db, cnn, "India China sign border patrol agreement to ease tensions",
        "The border patrol agreement between India and China aims to reduce military tensions.",
        published_at=now - timedelta(hours=4),
    )
    a3 = make_article(
        db, sky, "New India-China border patrol deal agreed",
        "India and China reached a border patrol pact intended to reduce military tensions along the frontier.",
        published_at=now - timedelta(hours=3),
    )
    sports = make_article(
        db, ndtv, "India win cricket world cup final in thrilling match",
        "Virat Kohli scored a century as India beat Australia in the cricket final.",
        published_at=now - timedelta(hours=2),
    )

    stats = rebuild_event_clusters(db)
    assert stats["events_created"] == 1
    events = list(
        db.scalars(select(Event).options(selectinload(Event.article_links)))
    )
    assert len(events) == 1
    event = events[0]
    linked_ids = {link.article_id for link in event.article_links}
    assert {a1.id, a2.id, a3.id} <= linked_ids
    assert sports.id not in linked_ids
    assert event.publisher_count >= 3
    assert event.article_count == len(event.article_links)
    assert event.first_reported_at <= event.last_updated_at
    for link in event.article_links:
        assert 0.0 <= link.similarity_score <= 1.0
        assert db.get(Article, link.article_id) is not None
    # Re-running is deterministic and replaces old clusters
    stats2 = rebuild_event_clusters(db)
    assert stats2["events_created"] == 1
    assert stats2["events_deleted"] == 1
    assert len(list(db.scalars(select(Event)))) == 1


def test_disjoint_entities_are_not_merged(db, seeded_sources):
    bbc = _source(seeded_sources, "bbc-news")
    cnn = _source(seeded_sources, "cnn")
    now = datetime.now(timezone.utc)
    make_article(
        db, bbc, "Apple launches new smartphone with AI features at annual event",
        "Apple unveiled its latest smartphone with artificial intelligence features and a faster chip.",
        published_at=now - timedelta(hours=3),
    )
    make_article(
        db, cnn, "Samsung launches new smartphone with AI features at annual event",
        "Samsung unveiled its latest smartphone with artificial intelligence features and a faster chip.",
        published_at=now - timedelta(hours=2),
    )
    stats = rebuild_event_clusters(db, threshold=0.6)
    assert stats["events_created"] == 0


def test_time_window_prevents_merging_distant_articles(db, seeded_sources):
    bbc = _source(seeded_sources, "bbc-news")
    cnn = _source(seeded_sources, "cnn")
    now = datetime.now(timezone.utc)
    make_article(
        db, bbc, "India and China agree to new border patrol pact",
        "India and China agreed to a new border patrol arrangement to reduce military tensions.",
        published_at=now - timedelta(days=5),
    )
    make_article(
        db, cnn, "India China sign border patrol agreement to ease tensions",
        "The border patrol agreement between India and China aims to reduce military tensions.",
        published_at=now - timedelta(hours=2),
    )
    stats = rebuild_event_clusters(db, time_window_hours=24)
    assert stats["events_created"] == 0


def test_flagged_duplicates_attach_to_original_event(db, seeded_sources):
    bbc = _source(seeded_sources, "bbc-news")
    cnn = _source(seeded_sources, "cnn")
    sky = _source(seeded_sources, "sky-news")
    ndtv = _source(seeded_sources, "ndtv")
    now = datetime.now(timezone.utc)
    a1 = make_article(
        db, bbc, "India and China agree to new border patrol pact",
        "India and China agreed to a new border patrol arrangement to reduce military tensions.",
        published_at=now - timedelta(hours=5),
    )
    a2 = make_article(
        db, cnn, "India China sign border patrol agreement to ease tensions",
        "The border patrol agreement between India and China aims to reduce military tensions.",
        published_at=now - timedelta(hours=4),
    )
    dup = make_article(
        db, sky, "India and China agree to new border patrol pact",
        "India and China agreed to a new border patrol arrangement to reduce military tensions.",
        published_at=now - timedelta(hours=3),
    )
    dup.duplicate_of_id = a1.id
    db.commit()
    make_article(
        db, ndtv, "India win cricket world cup final in thrilling match",
        "Virat Kohli scored a century as India beat Australia in the cricket final.",
        published_at=now - timedelta(hours=2),
    )
    stats = rebuild_event_clusters(db, threshold=0.6)
    assert stats["events_created"] == 1
    assert stats["duplicates_attached"] == 1
    event = db.scalar(select(Event).options(selectinload(Event.article_links)))
    linked_ids = {link.article_id for link in event.article_links}
    assert {a1.id, a2.id, dup.id} == linked_ids
    assert event.publisher_count == 3
    assert event.article_count == 3
