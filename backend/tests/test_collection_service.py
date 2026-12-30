"""Collection orchestration tests with mocked network feeds."""
from datetime import datetime, timezone

from sqlalchemy import func, select

from app.collectors.rss import FeedFetchResult, normalize_entry
from app.collectors import service as collection_service
from app.models.models import Article, Event, EventArticle
from app.processing.text import content_hash, title_hash


def _entries(items, now):
    result = []
    for title, summary, url in items:
        entry = normalize_entry(
            {
                "title": title,
                "link": url,
                "summary": summary,
                "published_parsed": now.timetuple(),
            },
            "Source",
        )
        assert entry is not None
        result.append(entry.__dict__)
    return result


def test_collect_all_persists_articles_clusters_and_handles_failures(db, seeded_sources, monkeypatch):
    now = datetime.now(timezone.utc)
    bbc_entries = _entries(
        [
            (
                "India and China agree to new border patrol pact",
                "India and China agreed to a new border patrol arrangement to reduce military tensions.",
                "https://bbc.test/world/border-pact?utm_source=rss",
            ),
            (
                "Global markets slip as oil prices rise",
                "Stock markets fell after crude oil prices climbed on supply concerns.",
                "https://bbc.test/business/markets",
            ),
        ],
        now,
    )
    cnn_entries = _entries(
        [
            (
                "India China sign border patrol agreement to ease tensions",
                "The border patrol agreement between India and China aims to reduce military tensions.",
                "https://cnn.test/world/india-china-agreement",
            )
        ],
        now,
    )

    def fake_fetch(cfg, settings):
        if cfg.slug == "bbc-news":
            return FeedFetchResult(source_slug=cfg.slug, ok=True, entries=bbc_entries, http_status=200)
        if cfg.slug == "cnn":
            return FeedFetchResult(source_slug=cfg.slug, ok=True, entries=cnn_entries, http_status=200)
        if cfg.slug == "sky-news":
            return FeedFetchResult(source_slug=cfg.slug, ok=False, error="HTTP 503", http_status=503)
        return FeedFetchResult(source_slug=cfg.slug, ok=False, error="network disabled in test")

    monkeypatch.setattr(collection_service, "_fetch_for_source", fake_fetch)
    result = collection_service.collect_all(
        db, source_slugs=["bbc-news", "cnn", "sky-news", "reuters", "indian-express"]
    )

    assert result["sources_checked"] == 3
    assert result["sources_succeeded"] == 2
    assert result["sources_failed"] == 1
    assert result["sources_unavailable"] == 2
    assert result["articles_fetched"] == 3
    assert result["articles_inserted"] == 3
    assert result["articles_skipped_duplicates"] == 0
    assert result["processing"]["articles_embedded"] == 3
    assert result["processing"]["clustering"]["events_created"] == 1
    # Enrichment is disabled in the test environment, so no public page is fetched.
    assert "content_enrichment" not in result["processing"]

    # Each channel is reported honestly
    channels = {c["slug"]: c for c in result["channels"]}
    assert channels["sky-news"]["status"] == "error" and channels["sky-news"]["error"] == "HTTP 503"
    assert channels["reuters"]["status"] == "unavailable"

    articles = list(db.scalars(select(Article)))
    assert len(articles) == 3
    assert all(a.embedding for a in articles)
    assert all(a.url.startswith("https://") for a in articles)

    # Source collection state updated
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    sky = next(s for s in seeded_sources if s.slug == "sky-news")
    db.refresh(bbc)
    db.refresh(sky)
    assert bbc.status == "active" and bbc.last_checked and bbc.last_successful_collection
    assert sky.status == "error" and "503" in (sky.last_error or "")
    reuters = next(s for s in seeded_sources if s.slug == "reuters")
    db.refresh(reuters)
    assert reuters.enabled is False and reuters.status == "unavailable"

    # Event links reference valid articles
    links = list(db.scalars(select(EventArticle)))
    assert len(links) >= 2
    event = db.scalar(select(Event))
    assert event is not None
    assert event.article_count == len(links)
    for link in links:
        assert db.get(Article, link.article_id) is not None

    # Second run detects duplicates and inserts nothing new
    second = collection_service.collect_all(db, source_slugs=["bbc-news", "cnn"])
    assert second["articles_inserted"] == 0
    assert second["articles_skipped_duplicates"] == 3
    assert db.scalar(select(func.count(Article.id))) == 3


def test_collect_all_without_filter_includes_unavailable_sources(db, seeded_sources, monkeypatch):
    def fake_fetch(cfg, settings):
        return FeedFetchResult(source_slug=cfg.slug, ok=False, error="HTTP 500", http_status=500)

    monkeypatch.setattr(collection_service, "_fetch_for_source", fake_fetch)
    result = collection_service.collect_all(db)
    assert result["sources_checked"] == 25
    assert result["sources_failed"] == 25
    assert result["sources_unavailable"] == 3
    assert result["articles_inserted"] == 0
    assert db.scalar(select(func.count(Article.id))) == 0


def test_feed_body_upgrade_clears_embedding_to_sql_null_for_reembedding(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    now = datetime.now(timezone.utc)
    body_short = "<p>" + ("The defence ministry reviewed procurement plans. " * 12) + "</p>"
    body_long = "<p>" + ("The defence ministry reviewed procurement plans and approved new funds. " * 20) + "</p>"
    entry = normalize_entry(
        {
            "title": "Defence ministry reviews procurement plans",
            "link": "https://bbc.test/news/defence-procurement",
            "summary": "A short feed summary.",
            "content": [{"value": body_short}],
            "published_parsed": now.timetuple(),
        },
        "BBC News",
    )
    assert entry is not None and entry.feed_content
    assert collection_service.store_feed_entries(db, bbc, [entry.__dict__])["inserted"] == 1
    article = db.scalar(select(Article).where(Article.canonical_url == entry.canonical_url))
    assert article.content_status == "feed_content"
    collection_service.embed_articles(db, [article])
    assert article.embedding

    longer = normalize_entry(
        {
            "title": "Defence ministry reviews procurement plans",
            "link": "https://bbc.test/news/defence-procurement",
            "summary": "A short feed summary.",
            "content": [{"value": body_long}],
            "published_parsed": now.timetuple(),
        },
        "BBC News",
    )
    assert longer.feed_content and len(longer.feed_content) > len(entry.feed_content)
    result = collection_service.store_feed_entries(db, bbc, [longer.__dict__])
    assert result["inserted"] == 0 and result["skipped_duplicates"] == 1
    db.refresh(article)
    assert len(article.content) == len(longer.feed_content)
    # A cleared embedding must be SQL NULL, not JSON 'null', so the
    # missing-embedding sweep finds it and clustering never sees a None row.
    assert article.embedding is None
    assert db.scalar(
        select(func.count()).select_from(Article).where(Article.embedding.is_(None))
    ) == 1
    assert collection_service.embed_missing_articles(db) == 1
    db.refresh(article)
    assert article.embedding and len(article.embedding) == 384
