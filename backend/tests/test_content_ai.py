"""Content-aware API, embeddings/search, AI grounding, caches and pipeline tests."""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from sqlalchemy import select

from app.collectors import service as collection_service
from app.collectors.rss import FeedFetchResult, normalize_entry
from app.models.models import Article, Event, EventArticle
from app.processing.embeddings import article_embedding_text
from app.processing.summarizer import (
    clear_ai_caches,
    generate_event_summary,
    local_article_summary,
    local_event_summary,
    summarize_article_ai,
)
from app.services.ai_provider import AIProviderError
from app.services.search import keyword_match, search_articles
from tests.conftest import make_article

EXTRACTED_PARAGRAPHS = [
    "The finance ministry said the new data protection rules would take effect across all states next April after a lengthy parliamentary debate.",
    "Officials added that technology companies must register with an independent regulator within ninety days and publish annual compliance reports.",
    "Opposition lawmakers argued the penalties were too weak, while consumer groups said enforcement will decide whether the law changes company behaviour.",
    "The regulator will be able to impose fines of up to four percent of global turnover for repeated privacy breaches, according to the bill text.",
]
EXTRACTED_BODY = "\n\n".join(EXTRACTED_PARAGRAPHS) + " zzbodytoken"
LONG_BODY = (
    "The finance ministry said the new data protection rules would take effect across all states next April after a lengthy parliamentary debate. "
    "Officials added that technology companies must register with an independent regulator within ninety days and publish annual compliance reports. "
) * 20 + " zzbodysentinel"


# ---------------------------------------------------------------------------
# API exposure, analytics and content-aware search
# ---------------------------------------------------------------------------


def test_article_api_exposes_preview_not_full_body_and_searches_extracted_text(
    client, db, seeded_sources
):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    now = datetime.now(timezone.utc)
    article = make_article(
        db,
        bbc,
        "Parliament approves new data protection bill",
        "Lawmakers approved privacy legislation after a long debate.",
        published_at=now - timedelta(hours=1),
    )
    article.content = LONG_BODY
    article.content_status = "extracted"
    article.content_fetched_at = now
    db.commit()

    detail = client.get(f"/articles/{article.id}").json()
    assert detail["has_extracted_content"] is True
    assert detail["content_status"] == "extracted"
    assert detail["content_word_count"] == len(LONG_BODY.split())
    assert detail["content_excerpt"] and len(detail["content_excerpt"]) <= 4000
    assert detail["content_fetched_at"]
    # The full stored body is never returned by the API, only the capped preview.
    assert "content" not in detail
    assert "zzbodysentinel" not in json.dumps(detail)

    # Listing filter matches text that only exists in the extracted body.
    listing = client.get("/articles", params={"q": "zzbodysentinel"}).json()
    assert listing["total"] == 1 and listing["items"][0]["id"] == article.id

    analytics = client.get("/analytics").json()
    assert analytics["articles_with_content"] == 1
    health = client.get("/health").json()
    assert health["dependencies"]["database"]["articles_with_content"] == 1

    # Search keyword mode also matches extracted-body-only terms.
    keyword = search_articles(db, "zzbodysentinel", mode="keyword", threshold=0.0)
    assert keyword.total == 1 and keyword.results[0].id == article.id
    score, matched = keyword_match("zzbodysentinel", article)
    assert score > 0 and "zzbodysentinel" in matched


def test_article_summary_endpoint_reports_extracted_content_basis(client, db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    now = datetime.now(timezone.utc)
    article = make_article(
        db,
        bbc,
        "Parliament approves new data protection bill",
        "A short publisher feed summary that is not the first extracted sentence.",
        published_at=now - timedelta(hours=1),
    )
    article.content = EXTRACTED_BODY
    article.content_status = "extracted"
    article.content_fetched_at = now
    db.commit()

    data = client.get(f"/articles/{article.id}/summary").json()
    assert data["generated_by"] == "local_extractive"
    assert data["content_basis"] == "extracted_article_text"
    assert data["content_status"] == "extracted"
    assert data["has_extracted_content"] is True
    assert data["content_word_count"] == len(EXTRACTED_BODY.split())
    assert data["content_excerpt"] and "finance ministry" in data["content_excerpt"]
    # Only a short attributed preview is returned, never the full stored body.
    assert "content_preview" not in data and "content" not in data
    assert len(data["content_excerpt"]) <= 4000
    # Local fallback prefers the first sentences of the extracted page over the feed summary.
    assert "finance ministry" in data["summary"]
    assert "short publisher feed summary" not in data["summary"]
    assert "publicly extracted" in data["caveats"].lower()
    assert "robots.txt" in data["caveats"].lower()

    # Without extracted text, the basis falls back to the publisher summary honestly.
    summary_only = make_article(
        db,
        bbc,
        "Cricket board announces new domestic season schedule",
        "The board said the season will begin in October with a revised format.",
        url="https://bbc.test/story/cricket-schedule",
        published_at=now - timedelta(hours=2),
    )
    plain = client.get(f"/articles/{summary_only.id}/summary").json()
    assert plain["generated_by"] == "local_extractive"
    assert plain["content_basis"] == "publisher_summary"
    assert plain["content_status"] is None
    assert plain["has_extracted_content"] is False
    assert plain["content_excerpt"] is None
    assert "feed summary" in plain["caveats"].lower()


def test_publisher_rss_body_is_labelled_as_feed_content_not_page_extraction(
    client, db, seeded_sources
):
    """RSS content:encoded bodies are stored but never described as page scraping."""
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    entry = normalize_entry(
        {
            "title": "Government publishes new data protection rules for technology firms",
            "link": "https://bbc.test/news/rss-body-story",
            "summary": "A short feed summary.",
            "content": [{"value": "".join(f"<p>{p}</p>" for p in EXTRACTED_PARAGRAPHS)}],
        },
        "BBC News",
    )
    assert entry is not None and entry.feed_content and "finance ministry" in entry.feed_content

    stored = collection_service.store_feed_entries(db, bbc, [entry.__dict__])
    assert stored["inserted"] == 1
    article = db.scalar(select(Article).where(Article.canonical_url == entry.canonical_url))
    assert article.content_status == "feed_content"
    assert article.has_extracted_content is True

    # Article listing exposes the short preview, provenance status and word count.
    listed = client.get(f"/articles/{article.id}").json()
    assert listed["content_status"] == "feed_content"
    assert listed["content_excerpt"] and len(listed["content_excerpt"]) <= 4000
    assert listed["content_word_count"] > 40

    # The brief's caveat and basis are honest about where the article text came from.
    brief = client.get(f"/articles/{article.id}/summary").json()
    assert brief["content_basis"] == "extracted_article_text"
    assert brief["content_status"] == "feed_content"
    assert "rss feed" in brief["caveats"].lower()
    assert "article page" not in brief["caveats"].lower()
    assert "content_preview" not in brief

    # Enrichment only targets articles without stored text, so feed bodies are kept.
    from app.collectors.content import enrich_articles

    assert enrich_articles(db, limit=10, max_age_hours=0)["attempted"] == 0
    db.refresh(article)
    assert article.content_status == "feed_content"


# ---------------------------------------------------------------------------
# Embeddings / search representation
# ---------------------------------------------------------------------------


def test_embedding_text_includes_meaningful_extracted_content_only_when_it_adds_value():
    plain = SimpleNamespace(
        title="Parliament approves data protection bill",
        summary="Lawmakers approved privacy legislation after a long debate.",
        content=None,
    )
    with_body = SimpleNamespace(
        title=plain.title,
        summary=plain.summary,
        content=EXTRACTED_BODY,
    )
    plain_text = article_embedding_text(plain)
    rich_text = article_embedding_text(with_body)
    assert "zzbodytoken" not in plain_text
    assert "zzbodytoken" in rich_text
    assert "Parliament" in rich_text

    # A body barely longer than the summary is not appended again.
    duplicate_body = SimpleNamespace(
        title=plain.title,
        summary=plain.summary,
        content=plain.summary,
    )
    assert article_embedding_text(duplicate_body) == plain_text


# ---------------------------------------------------------------------------
# AI grounding: event synthesis
# ---------------------------------------------------------------------------


def _build_content_event(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    ndtv = next(s for s in seeded_sources if s.slug == "ndtv")
    now = datetime.now(timezone.utc)
    a1 = make_article(
        db, bbc, "Government raises defence spending by 10 percent",
        "The government announced a 10% increase in defence spending for border security.",
        published_at=now - timedelta(hours=6),
    )
    a2 = make_article(
        db, cnn, "India boosts military budget with 12 percent defence increase",
        "The government announced a 12% increase in defence spending for border security.",
        published_at=now - timedelta(hours=4),
    )
    a3 = make_article(
        db, ndtv, "Coastal districts brace for heavy rain as cyclone approaches",
        "A weather alert was issued for coastal areas ahead of heavy rainfall.",
        published_at=now - timedelta(hours=2),
    )
    event = Event(
        title="Defence spending increase announced",
        description="Coverage of the defence budget announcement.",
        category="Politics",
        first_reported_at=a1.published_at,
        last_updated_at=a3.published_at,
        article_count=3,
        publisher_count=3,
    )
    db.add(event)
    db.flush()
    for article, sim in ((a1, 0.95), (a2, 0.9), (a3, 0.45)):
        db.add(EventArticle(event_id=event.id, article_id=article.id, similarity_score=sim))
    db.commit()
    db.refresh(event)
    return event, a1, a2, a3


def _dev_ai_settings() -> SimpleNamespace:
    return SimpleNamespace(
        environment="development",
        ai_provider="ollama",
        ai_model="llama3.1:8b",
        ai_base_url="http://127.0.0.1:11434/v1",
    )


def test_event_synthesis_prompt_uses_extracted_text_and_reports_full_text_coverage(
    db, seeded_sources, monkeypatch
):
    event, a1, a2, a3 = _build_content_event(db, seeded_sources)
    a1.content = (
        "EXTRACTEDFIRST The government announced a 10% defence spending increase on Tuesday. "
        "The extracted text adds that naval patrol vessels will be bought with the funds and that Parliament must approve the package. "
        "Additional reporting said the package would be reviewed after two years."
    )
    a2.content = (
        "CNNEXTRACTED Washington analysts reported a 12% increase in defence spending, "
        "and noted that the funding package runs for three years and covers new coastal radar stations. "
        "The report added that lawmakers from both parties expect a floor vote later this month."
    )
    db.commit()

    monkeypatch.setattr("app.processing.summarizer.get_settings", lambda: _dev_ai_settings())
    monkeypatch.setattr("app.processing.summarizer.ai_is_configured", lambda: True)
    captured = {}

    def fake_generate(system_prompt, user_prompt, max_tokens=700):
        captured["user"] = user_prompt
        captured["system"] = system_prompt
        captured["max_tokens"] = max_tokens
        return (
            "WHAT HAPPENED: Reports describe a defence spending increase [1][2].\n"
            "WHERE REPORTS AGREE: Both cite higher military funding [1][2].\n"
            "WHERE THEY DIFFER: BBC cites 10% while CNN cites 12% [1][2].\n"
            "WHAT REMAINS UNCLEAR: Final parliamentary approval is not confirmed [1]."
        )

    monkeypatch.setattr("app.processing.summarizer.generate_text", fake_generate)
    clear_ai_caches()
    try:
        summary = generate_event_summary(db, event)
        assert summary.generated_by == "ai:ollama:llama3.1:8b"
        assert summary.full_text_sources == 2
        assert summary.overview.startswith("WHAT HAPPENED:")
        prompt = captured["user"]
        assert "extracted article text: EXTRACTEDFIRST" in prompt
        assert "extracted article text: CNNEXTRACTED Washington" in prompt
        assert "publisher summary: A weather alert" in prompt
        assert "WHERE REPORTS AGREE" in prompt and "WHERE THEY DIFFER" in prompt
        assert "WHAT REMAINS UNCLEAR" in prompt
        assert "450-600 words" in prompt
        assert "Never invent facts" in captured["system"]
        assert "full article text" in summary.caveats
        assert "publisher's own rss feed" in summary.caveats.lower()
    finally:
        clear_ai_caches()


def test_local_event_summary_uses_extracted_text_and_notes_coverage(db, seeded_sources):
    event, a1, a2, a3 = _build_content_event(db, seeded_sources)
    a1.content = (
        "EXTRACTEDFIRST The government announced a 10% defence spending increase on Tuesday. "
        "The extracted text adds that naval patrol vessels will be bought with the funds, and that Parliament must approve the package before it takes effect."
    )
    db.commit()
    summary = generate_event_summary(db, event)
    assert summary.generated_by == "local_extractive"
    assert summary.full_text_sources == 1
    assert "full article text (publicly extracted or publisher-provided rss body) was available for 1 of 3 reports" in summary.overview.lower()
    assert any("EXTRACTEDFIRST" in dev.text for dev in summary.key_developments)
    # Full-text grounding is reflected in entity extraction too.
    assert "Parliament" in summary.entities or "India" in summary.entities


def test_event_ai_cache_invalidated_when_extracted_content_arrives(db, seeded_sources, monkeypatch):
    event, a1, a2, a3 = _build_content_event(db, seeded_sources)
    monkeypatch.setattr("app.processing.summarizer.get_settings", lambda: _dev_ai_settings())
    monkeypatch.setattr("app.processing.summarizer.ai_is_configured", lambda: True)
    calls = {"n": 0, "prompts": []}

    def fake_generate(system_prompt, user_prompt, max_tokens=700):
        calls["n"] += 1
        calls["prompts"].append(user_prompt)
        return f"AI synthesis {calls['n']} grounded in cited reports [1]."

    monkeypatch.setattr("app.processing.summarizer.generate_text", fake_generate)
    clear_ai_caches()
    try:
        first = generate_event_summary(db, event)
        second = generate_event_summary(db, event)
        assert first.generated_by == "ai:ollama:llama3.1:8b"
        assert second.overview == first.overview
        assert calls["n"] == 1
        assert first.full_text_sources == 0
        assert "publisher summary:" in calls["prompts"][0]

        # Extracted text arriving later changes the cache key and the prompt.
        a1.content = (
            "NEWLYEXTRACTED The government announced a 10% defence spending increase on Tuesday. "
            "The full article adds that naval patrol vessels will be purchased, and that Parliament must approve the package before the funding is released."
        )
        db.commit()
        third = generate_event_summary(db, event)
        assert calls["n"] == 2
        assert third.overview == "AI synthesis 2 grounded in cited reports [1]."
        assert third.full_text_sources == 1
        assert "NEWLYEXTRACTED" in calls["prompts"][1]
    finally:
        clear_ai_caches()


# ---------------------------------------------------------------------------
# AI grounding: article briefs
# ---------------------------------------------------------------------------


def test_article_brief_uses_extracted_text_and_cache_invalidates_on_new_content(
    db, seeded_sources, monkeypatch
):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    article = make_article(
        db, bbc, "Parliament approves new data protection bill",
        "A short publisher feed summary.",
    )
    article.content = (
        "ARTICLEEXTRACTONE The finance ministry said the new data protection rules would take effect next April. "
        "Officials added that technology companies must register with an independent regulator within ninety days."
    )
    db.commit()

    monkeypatch.setattr("app.processing.summarizer.get_settings", lambda: _dev_ai_settings())
    monkeypatch.setattr("app.processing.summarizer.ai_is_configured", lambda: True)
    calls = {"n": 0, "prompts": []}

    def fake_generate(system_prompt, user_prompt, max_tokens=700):
        calls["n"] += 1
        calls["prompts"].append(user_prompt)
        return "WHAT HAPPENED: Parliament approved data protection rules [1]."

    monkeypatch.setattr("app.processing.summarizer.generate_text", fake_generate)
    clear_ai_caches()
    try:
        text, generated_by = summarize_article_ai(article)
        assert generated_by == "ai:ollama:llama3.1:8b"
        assert text.startswith("WHAT HAPPENED:")
        prompt = calls["prompts"][0]
        assert "Source material type: extracted article text" in prompt
        assert "ARTICLEEXTRACTONE" in prompt
        assert "BOTTOM LINE:" in prompt and "KEY DETAILS:" in prompt
        assert "WHAT HAPPENED:" in prompt and "WHY IT MATTERS:" in prompt
        assert "WHAT REMAINS UNCLEAR:" in prompt
        assert "300-400 words" in prompt

        # Second call is served from cache.
        assert summarize_article_ai(article)[0] == text
        assert calls["n"] == 1

        # New extracted text invalidates the article brief cache.
        article.content = article.content + " NEWEXTRACTMARKER Further details about the regulator were published."
        db.commit()
        summarize_article_ai(article)
        assert calls["n"] == 2
        assert "NEWEXTRACTMARKER" in calls["prompts"][1]
    finally:
        clear_ai_caches()


def test_article_brief_falls_back_to_content_based_local_summary_on_provider_error(
    db, seeded_sources, monkeypatch
):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    article = make_article(
        db, bbc, "Parliament approves new data protection bill",
        "A short publisher feed summary.",
    )
    article.content = EXTRACTED_BODY
    db.commit()

    monkeypatch.setattr("app.processing.summarizer.get_settings", lambda: _dev_ai_settings())
    monkeypatch.setattr("app.processing.summarizer.ai_is_configured", lambda: True)

    def failing_generate(*args, **kwargs):
        raise AIProviderError("provider down")

    monkeypatch.setattr("app.processing.summarizer.generate_text", failing_generate)
    clear_ai_caches()
    try:
        text, generated_by = summarize_article_ai(article)
        assert generated_by == "local_extractive"
        assert "finance ministry" in text
        assert text == local_article_summary(article)
    finally:
        clear_ai_caches()


def test_local_article_summary_and_event_helpers_work_without_content(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    article = make_article(
        db, bbc, "Parliament approves new data protection bill",
        "Lawmakers approved privacy legislation after a long debate. The bill now awaits presidential assent.",
    )
    assert local_article_summary(article).startswith("Lawmakers approved privacy legislation")
    overview, developments, entities = local_event_summary([article])
    assert "1 collected articles" in overview
    assert "publisher-provided summaries" in overview
    assert developments and developments[0].article_id == article.id


# ---------------------------------------------------------------------------
# Collection pipeline integration
# ---------------------------------------------------------------------------


def test_collect_all_runs_enrichment_when_enabled_and_reembeds_extracted_articles(
    db, seeded_sources, monkeypatch
):
    now = datetime.now(timezone.utc)
    entry = normalize_entry(
        {
            "title": "Parliament approves new data protection bill after long debate",
            "link": "https://bbc.test/story/data-bill",
            "summary": "Lawmakers approved privacy legislation after a long debate.",
            "published_parsed": now.timetuple(),
        },
        "BBC News",
    )
    assert entry is not None
    entries = [entry.__dict__]

    def fake_fetch(cfg, settings):
        if cfg.slug == "bbc-news":
            return FeedFetchResult(source_slug=cfg.slug, ok=True, entries=entries, http_status=200)
        return FeedFetchResult(source_slug=cfg.slug, ok=False, error="network disabled in test")

    settings = SimpleNamespace(
        collection_max_workers=1,
        content_enrichment_enabled=True,
        content_max_articles_per_run=7,
        content_max_age_hours=48,
    )
    captured = {}

    def fake_enrich(session, *, source_ids, limit, max_age_hours):
        captured.update({"source_ids": source_ids, "limit": limit, "max_age_hours": max_age_hours})
        db_article = session.scalars(select(Article).order_by(Article.id.asc())).first()
        assert db_article is not None
        old_embedding = list(db_article.embedding or [])
        db_article.content = EXTRACTED_BODY
        db_article.content_status = "extracted"
        db_article.content_fetched_at = now
        session.commit()
        captured["old_embedding"] = old_embedding
        captured["article_id"] = db_article.id
        return {
            "attempted": 1,
            "extracted": 1,
            "failed": 0,
            "status_counts": {"extracted": 1},
            "errors": [],
            "extracted_article_ids": [db_article.id],
        }

    monkeypatch.setattr(collection_service, "_fetch_for_source", fake_fetch)
    monkeypatch.setattr(collection_service, "get_settings", lambda: settings)
    monkeypatch.setattr(collection_service, "enrich_articles", fake_enrich)

    result = collection_service.collect_all(db, source_slugs=["bbc-news"])

    bbc_source_id = next(s.id for s in seeded_sources if s.slug == "bbc-news")
    assert captured["source_ids"] == [bbc_source_id]
    assert captured["limit"] == 7 and captured["max_age_hours"] == 48
    processing = result["processing"]
    assert processing["content_enrichment"]["attempted"] == 1
    assert processing["content_enrichment"]["extracted"] == 1
    assert "extracted_article_ids" not in processing["content_enrichment"]
    assert processing["articles_reembedded"] == 1

    article = db.get(Article, captured["article_id"])
    db.refresh(article)
    assert article.content == EXTRACTED_BODY
    assert article.content_status == "extracted"
    assert article.embedding and list(article.embedding) != captured["old_embedding"]


def test_collect_all_keeps_articles_when_enrichment_raises(db, seeded_sources, monkeypatch):
    now = datetime.now(timezone.utc)
    entry = normalize_entry(
        {
            "title": "Parliament approves new data protection bill after long debate",
            "link": "https://bbc.test/story/data-bill-error",
            "summary": "Lawmakers approved privacy legislation after a long debate.",
            "published_parsed": now.timetuple(),
        },
        "BBC News",
    )
    assert entry is not None

    def fake_fetch(cfg, settings):
        if cfg.slug == "bbc-news":
            return FeedFetchResult(source_slug=cfg.slug, ok=True, entries=[entry.__dict__], http_status=200)
        return FeedFetchResult(source_slug=cfg.slug, ok=False, error="network disabled in test")

    def broken_enrich(*args, **kwargs):
        raise RuntimeError("extractor exploded")

    monkeypatch.setattr(collection_service, "_fetch_for_source", fake_fetch)
    monkeypatch.setattr(
        collection_service,
        "get_settings",
        lambda: SimpleNamespace(
            collection_max_workers=1,
            content_enrichment_enabled=True,
            content_max_articles_per_run=5,
            content_max_age_hours=72,
        ),
    )
    monkeypatch.setattr(collection_service, "enrich_articles", broken_enrich)

    result = collection_service.collect_all(db, source_slugs=["bbc-news"])
    assert result["articles_inserted"] == 1
    assert "error" in result["processing"]["content_enrichment"]
    assert db.query(Article).count() == 1
    assert result["processing"]["articles_embedded"] == 1


def test_collect_all_skips_enrichment_when_disabled(db, seeded_sources, monkeypatch):
    def fake_fetch(cfg, settings):
        return FeedFetchResult(source_slug=cfg.slug, ok=False, error="network disabled in test")

    monkeypatch.setattr(collection_service, "_fetch_for_source", fake_fetch)
    result = collection_service.collect_all(db, source_slugs=["bbc-news"])
    assert "content_enrichment" not in result["processing"]
