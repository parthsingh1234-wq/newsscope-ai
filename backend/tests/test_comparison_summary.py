"""Cross-media comparison and summarization tests."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from app.models.models import Event, EventArticle
from app.processing.comparison import analyze_event_coverage
from app.processing.summarizer import clear_ai_caches, generate_event_summary
from app.services.ai_provider import AIProviderError
from tests.conftest import make_article


def _build_event(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    ndtv = next(s for s in seeded_sources if s.slug == "ndtv")
    now = datetime.now(timezone.utc)

    a1 = make_article(
        db, bbc, "Government raises defence spending by 10 percent",
        "The government announced a 10% increase in defence spending on Tuesday for India and China border security. "
        "Officials said the decision follows border tensions. The naval fleet will receive new patrol vessels next year.",
        published_at=now - timedelta(hours=6),
    )
    a2 = make_article(
        db, cnn, "India boosts military budget with 12 percent defence increase",
        "The government announced a 12% increase in defence spending on Tuesday for India and China border security. "
        "Analysts said the decision follows border tensions. A separate weather alert was not part of the announcement.",
        published_at=now - timedelta(hours=4),
    )
    a3 = make_article(
        db, ndtv, "Coastal districts brace for heavy rain as cyclone approaches",
        "A new weather alert was issued for coastal areas ahead of heavy rainfall. "
        "Fishermen were advised to stay away from the sea for the next two days. India and China border security was not discussed.",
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


def test_comparison_surfaces_shared_exclusive_and_differing_claims(db, seeded_sources):
    event, a1, a2, a3 = _build_event(db, seeded_sources)
    comparison = analyze_event_coverage(db, event)

    assert comparison.event_id == event.id
    assert "biased" in comparison.disclaimer.lower()
    assert len(comparison.publishers) == 3
    assert {p.source_name for p in comparison.publishers} == {"BBC News", "CNN", "NDTV"}
    assert all(p.articles for p in comparison.publishers)
    for pub in comparison.publishers:
        assert pub.article_count == len(pub.articles)
        assert isinstance(pub.framing_keywords, list)

    assert comparison.shared_claims, "expected shared claim across BBC and CNN"
    shared_pubs = {tuple(sorted(c.publishers)) for c in comparison.shared_claims}
    assert any({"BBC News", "CNN"} <= set(p) for p in shared_pubs)
    for claim in comparison.shared_claims:
        assert len(claim.publishers) >= 2
        assert claim.sources and all(s.url and s.article_id for s in claim.sources)

    # Exclusive claim from NDTV weather alert, linked to its article
    assert any(
        c.publisher == "NDTV" and c.article_id == a3.id and c.url == a3.url
        for c in comparison.exclusive_claims
    )

    # Conflicting figures (10% vs 12%) must be surfaced with links to both accounts
    differing = [
        d for d in comparison.differing_accounts
        if any("10%" in acc.text for acc in d.accounts) and any("12%" in acc.text for acc in d.accounts)
    ]
    assert differing, "expected 10% vs 12% differing account"
    for account in differing[0].accounts:
        assert account.url and account.article_id and account.publisher
    assert "not a judgment" in differing[0].note.lower()

    # Common topics and entities include India / China across publishers
    topic_terms = {t.term.lower() for t in comparison.common_topics}
    assert "india" in topic_terms
    assert "china" in topic_terms
    assert any(t.publisher_count >= 2 for t in comparison.common_topics)

    # Timeline is chronological and every item links to a source
    times = [t.published_at for t in comparison.timeline]
    assert times == sorted(times)
    assert {t.article_id for t in comparison.timeline} == {a1.id, a2.id, a3.id}
    assert all(t.url for t in comparison.timeline)


def test_local_event_summary_has_citations_and_caveats(db, seeded_sources):
    event, _, _, _ = _build_event(db, seeded_sources)
    summary = generate_event_summary(db, event)
    assert summary.generated_by == "local_extractive"
    assert str(event.article_count) in summary.overview
    assert "publishers" in summary.overview.lower()
    assert 1 <= len(summary.key_developments) <= 5
    for dev in summary.key_developments:
        assert dev.publisher and dev.url.startswith("http") and dev.article_id > 0
    assert len(summary.sources) == 3
    assert "India" in summary.entities and "China" in summary.entities
    assert "automatically generated" in summary.caveats.lower()


def test_ai_summary_uses_provider_and_falls_back_on_error(db, seeded_sources, monkeypatch):
    event, _, _, _ = _build_event(db, seeded_sources)
    monkeypatch.setattr("app.processing.summarizer.ai_is_configured", lambda: True)
    captured = {}

    def fake_generate(system_prompt, user_prompt, max_tokens=700):
        captured["user"] = user_prompt
        captured["system"] = system_prompt
        return "Publishers report a defence spending increase [1][2]."

    monkeypatch.setattr("app.processing.summarizer.generate_text", fake_generate)
    summary = generate_event_summary(db, event)
    assert summary.generated_by.startswith("ai:")
    assert summary.overview == "Publishers report a defence spending increase [1][2]."
    assert "[1]" in captured["user"] and "Sources:" in captured["user"]
    assert "Never invent facts" in captured["system"]

    def failing_generate(*args, **kwargs):
        raise AIProviderError("provider down")

    monkeypatch.setattr("app.processing.summarizer.generate_text", failing_generate)
    fallback = generate_event_summary(db, event)
    assert fallback.generated_by == "local_extractive"
    assert "automatically generated" in fallback.caveats.lower()


def test_ai_event_summary_is_cached_and_invalidated_when_sources_change(db, seeded_sources, monkeypatch):
    event, _, _, _ = _build_event(db, seeded_sources)
    settings = SimpleNamespace(
        environment="development",
        ai_provider="ollama",
        ai_model="llama3.1:8b",
        ai_base_url="http://127.0.0.1:11434/v1",
    )
    monkeypatch.setattr("app.processing.summarizer.get_settings", lambda: settings)
    monkeypatch.setattr("app.processing.summarizer.ai_is_configured", lambda: True)
    calls = {"n": 0}

    def fake_generate(system_prompt, user_prompt, max_tokens=700):
        calls["n"] += 1
        return f"AI synthesis {calls['n']} based on the cited reports [1]."

    monkeypatch.setattr("app.processing.summarizer.generate_text", fake_generate)
    clear_ai_caches()
    try:
        first = generate_event_summary(db, event)
        second = generate_event_summary(db, event)
        assert first.generated_by == "ai:ollama:llama3.1:8b"
        assert second.generated_by == "ai:ollama:llama3.1:8b"
        assert second.overview == first.overview
        assert calls["n"] == 1

        # A new report joining the event changes the cache key and regenerates.
        extra = make_article(
            db,
            next(s for s in seeded_sources if s.slug == "the-hindu"),
            "Defence spending plan draws mixed reaction",
            "Analysts debated the defence spending increase announced on Tuesday.",
        )
        db.add(EventArticle(event_id=event.id, article_id=extra.id, similarity_score=0.7))
        db.commit()
        third = generate_event_summary(db, event)
        assert calls["n"] == 2
        assert third.overview == "AI synthesis 2 based on the cited reports [1]."
    finally:
        clear_ai_caches()
