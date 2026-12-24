"""Database insertion, duplicate prevention and near-duplicate detection."""
from datetime import datetime, timezone

from sqlalchemy import select

from app.collectors.service import store_feed_entries
from app.models.models import Article
from app.processing.dedup import mark_near_duplicates
from app.processing.text import content_hash, title_hash
from tests.conftest import make_article


def _entry(title: str, url: str, summary: str = "A summary of the story.") -> dict:
    return {
        "title": title,
        "url": url,
        "canonical_url": url,
        "summary": summary,
        "author": "Reporter",
        "category": "General",
        "tags": [],
        "language": "en",
        "thumbnail_url": None,
        "published_at": datetime.now(timezone.utc),
        "title_hash": title_hash(title),
        "content_hash": content_hash(title, summary),
    }


def test_store_feed_entries_prevents_duplicate_inserts(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    entries = [
        _entry("India and China hold border talks in Delhi", "https://bbc.test/news/1?utm_source=rss"),
        _entry("Global markets rally on rate cut hopes", "https://bbc.test/news/2"),
    ]
    first = store_feed_entries(db, bbc, entries)
    assert first == {"inserted": 2, "skipped_duplicates": 0}

    # Same canonical URL (different tracking params) and same title again -> skipped
    again = [
        _entry("India and China hold border talks in Delhi", "https://bbc.test/news/1?utm_medium=feed"),
        _entry("Global markets rally on rate cut hopes", "https://bbc.test/other-url"),
        _entry("A genuinely new headline appears", "https://bbc.test/news/3"),
    ]
    second = store_feed_entries(db, bbc, again)
    assert second == {"inserted": 1, "skipped_duplicates": 2}
    assert db.scalar(select(Article.id).where(Article.title == "A genuinely new headline appears"))


def test_syndicated_copy_preserves_distinct_publisher_record(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    title = "Central bank keeps interest rates unchanged"
    store_feed_entries(db, bbc, [_entry(title, "https://bbc.test/business/rates")])
    result = store_feed_entries(db, cnn, [_entry(title, "https://cnn.test/business/rates-copy")])
    assert result["inserted"] == 1
    rows = list(db.scalars(select(Article).where(Article.title == title).order_by(Article.id)))
    assert len(rows) == 2
    assert rows[0].source_id == bbc.id and rows[1].source_id == cnn.id
    assert rows[1].duplicate_of_id == rows[0].id
    assert rows[1].is_duplicate is True


def test_mark_near_duplicates_flags_cross_publisher_copies(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    ndtv = next(s for s in seeded_sources if s.slug == "ndtv")
    summary = (
        "The ministry announced a new infrastructure package worth billions of dollars "
        "to modernise railways and create jobs across the country."
    )
    a = make_article(db, bbc, "Government unveils major railway infrastructure package", summary)
    b = make_article(db, cnn, "Major railway infrastructure package unveiled by government", summary)
    c = make_article(
        db,
        ndtv,
        "Cricket team wins dramatic final in Mumbai",
        "A last-ball six sealed a memorable victory for the home side in the tournament final.",
    )
    flagged = mark_near_duplicates(db)
    assert flagged >= 1
    db.refresh(a)
    db.refresh(b)
    db.refresh(c)
    assert b.duplicate_of_id == a.id
    assert a.duplicate_of_id is None
    assert c.duplicate_of_id is None


def test_same_source_near_duplicates_are_not_flagged(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    summary = "The ministry announced a new infrastructure package worth billions of dollars for railways."
    a = make_article(db, bbc, "Government unveils railway infrastructure package", summary)
    b = make_article(db, bbc, "Railway infrastructure package unveiled by government", summary)
    mark_near_duplicates(db)
    db.refresh(a)
    db.refresh(b)
    assert b.duplicate_of_id is None
