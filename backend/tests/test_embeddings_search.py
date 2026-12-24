"""Semantic embedding, hybrid search, filtering and fallback tests."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from app.models.models import SearchHistory
from app.processing.embeddings import cosine_similarity, get_embedding_service
from app.services.search import search_articles
from tests.conftest import make_article


def test_lightweight_embeddings_shape_and_similarity():
    service = get_embedding_service()
    service._ensure_initialized()
    assert service.info()["dimensions"] in {384, 512, 768}
    vectors = service.embed_texts(
        [
            "India and China hold border talks to reduce military tensions",
            "Border negotiations between New Delhi and Beijing continue",
            "Cricket team wins thrilling final in Mumbai stadium",
        ]
    )
    assert len(vectors) == 3
    assert all(len(v) == service.dimensions for v in vectors)
    related = cosine_similarity(vectors[0], vectors[1])
    unrelated = cosine_similarity(vectors[0], vectors[2])
    assert related > unrelated
    assert 0.0 <= unrelated < related <= 1.0


def test_hybrid_search_finds_relevant_articles_with_filters(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    ndtv = next(s for s in seeded_sources if s.slug == "ndtv")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    now = datetime.now(timezone.utc)

    a1 = make_article(
        db, bbc, "India and China hold border talks in Delhi",
        "Military commanders discussed patrolling along the disputed Himalayan border.",
        published_at=now - timedelta(hours=2),
    )
    a2 = make_article(
        db, ndtv, "New Delhi reviews military preparedness along China border",
        "Officials said India is strengthening defence infrastructure in the border region.",
        published_at=now - timedelta(hours=3),
    )
    a3 = make_article(
        db, cnn, "Sensex rallies as RBI keeps repo rate unchanged",
        "Stock markets rose after the central bank held interest rates.",
        published_at=now - timedelta(hours=1),
    )
    a4 = make_article(
        db, bbc, "Artificial intelligence companies face new safety rules",
        "Regulators proposed new rules for AI model developers and technology companies.",
        published_at=now - timedelta(days=4),
    )

    response = search_articles(db, "India China border relations", threshold=0.05)
    ids = [r.id for r in response.results]
    assert a1.id in ids and a2.id in ids
    assert ids.index(a1.id) < ids.index(a3.id) if a3.id in ids else True
    assert response.total >= 2
    assert response.results[0].relevance_score >= response.results[-1].relevance_score
    assert response.results[0].source.name in {"BBC News", "NDTV"}
    assert response.semantic_available is True and response.fallback_used is False

    # Category filter
    sport = make_article(
        db, ndtv, "India win cricket border trophy final against Australia",
        "Cricket match decided in the final over in Mumbai.",
    )
    cat_filtered = search_articles(db, "India cricket final", category="Sports", threshold=0.01)
    assert all(r.category == "Sports" for r in cat_filtered.results)
    assert any(r.id == sport.id for r in cat_filtered.results)

    # Publisher filter
    pub_filtered = search_articles(db, "India border", publisher="NDTV", threshold=0.01)
    assert pub_filtered.results and all(r.source.name == "NDTV" for r in pub_filtered.results)

    # Date filter excludes older article
    recent = search_articles(
        db, "artificial intelligence rules", date_from=now - timedelta(days=1), threshold=0.01
    )
    assert all(r.id != a4.id for r in recent.results)

    # Search history recorded
    history_count = db.scalar(select(func.count(SearchHistory.id)))
    assert history_count >= 4


def test_semantic_mode_finds_ai_story_without_exact_keyword(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    ai_article = make_article(
        db, bbc, "New regulations for AI companies announced",
        "Governments are drafting rules for artificial intelligence developers and chatbots.",
    )
    make_article(
        db, cnn, "Heavy rainfall lashes coastal districts",
        "Weather officials warned of flooding and strong winds over the next two days.",
    )
    response = search_articles(db, "artificial intelligence regulation", mode="semantic", threshold=0.08)
    assert response.mode == "semantic"
    assert response.results
    assert response.results[0].id == ai_article.id
    assert response.results[0].semantic_score > 0


def test_keyword_mode_and_threshold_behaviour(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    make_article(
        db, bbc, "Parliament passes new data protection bill",
        "Lawmakers approved the data protection legislation after a long debate.",
    )
    kw = search_articles(db, "data protection bill", mode="keyword", threshold=0.0)
    assert kw.mode == "keyword" and kw.total >= 1
    strict = search_articles(db, "data protection bill", mode="hybrid", threshold=0.99)
    assert strict.total == 0


def test_search_falls_back_to_keyword_when_embedding_fails(db, seeded_sources, monkeypatch):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    make_article(
        db, bbc, "Parliament passes new data protection bill",
        "Lawmakers approved the data protection legislation after a long debate.",
    )

    class BrokenEmbedding:
        def embed_text(self, text):
            raise RuntimeError("embedding backend unavailable")

    monkeypatch.setattr("app.services.search.get_embedding_service", lambda: BrokenEmbedding())
    response = search_articles(db, "data protection", mode="hybrid", threshold=0.0)
    assert response.fallback_used is True
    assert response.semantic_available is False
    assert response.mode == "keyword"
    assert response.total == 1
