"""API endpoint, CORS, rate limiting and admin authorization tests."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select

from app.main import app
from app.models.models import Event, SearchHistory
from app.processing.clustering import rebuild_event_clusters
from tests.conftest import make_article


def _seed_articles(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    ndtv = next(s for s in seeded_sources if s.slug == "ndtv")
    now = datetime.now(timezone.utc)
    a1 = make_article(
        db, bbc, "India and China agree to new border patrol pact",
        "India and China agreed to a new border patrol arrangement to reduce military tensions. "
        "Narendra Modi discussed the agreement with officials.",
        published_at=now - timedelta(hours=5), category="Conflict & Security",
    )
    a2 = make_article(
        db, cnn, "India China sign border patrol agreement to ease tensions",
        "The border patrol agreement between India and China aims to reduce military tensions. "
        "Narendra Modi welcomed the deal.",
        published_at=now - timedelta(hours=4), category="Conflict & Security",
    )
    a3 = make_article(
        db, ndtv, "India win cricket world cup final in thrilling match",
        "Virat Kohli scored a century as India beat Australia in the cricket final.",
        published_at=now - timedelta(hours=2), category="Sports",
    )
    rebuild_event_clusters(db, threshold=0.6)
    return a1, a2, a3


def test_root_and_health(client):
    r = client.get("/")
    assert r.status_code == 200
    body = r.json()
    assert body["name"] == "NewsScope AI"
    assert body["tagline"] == "See the complete picture."
    assert "/search?q=" in body["endpoints"]

    h = client.get("/health")
    assert h.status_code == 200
    data = h.json()
    assert data["status"] == "ok"
    assert data["dependencies"]["database"]["status"] == "ok"
    assert data["dependencies"]["embeddings"]["active_backend"]
    assert data["dependencies"]["ai_provider"]["mode"] == "local_extractive_fallback"


def test_articles_pagination_filters_and_detail(client, db, seeded_sources):
    empty = client.get("/articles")
    assert empty.status_code == 200 and empty.json()["total"] == 0

    a1, a2, a3 = _seed_articles(db, seeded_sources)
    listing = client.get("/articles", params={"page": 1, "page_size": 2})
    assert listing.status_code == 200
    data = listing.json()
    assert data["total"] == 3 and data["pages"] == 2
    assert len(data["items"]) == 2
    # newest first
    assert data["items"][0]["id"] == a3.id
    page2 = client.get("/articles", params={"page": 2, "page_size": 2}).json()
    assert len(page2["items"]) == 1 and page2["items"][0]["id"] == a1.id

    # Field contract for cards
    item = page2["items"][0]
    for key in ("id", "title", "summary", "url", "published_at", "category", "source"):
        assert key in item
    assert item["source"]["name"] == "BBC News"

    assert client.get("/articles", params={"region": "india"}).json()["total"] == 1
    assert client.get("/articles", params={"region": "global"}).json()["total"] == 2
    assert client.get("/articles", params={"category": "Sports"}).json()["total"] == 1
    bbc_id = next(s.id for s in seeded_sources if s.slug == "bbc-news")
    bbc_only = client.get("/articles", params={"source_id": bbc_id}).json()
    assert bbc_only["total"] == 1 and bbc_only["items"][0]["source"]["name"] == "BBC News"
    assert client.get("/articles", params={"q": "cricket"}).json()["total"] == 1

    detail = client.get(f"/articles/{a1.id}")
    assert detail.status_code == 200
    assert detail.json()["url"] == a1.url
    assert client.get("/articles/999999").status_code == 404
    assert client.get("/articles", params={"page": 0}).status_code == 422
    assert client.get("/articles", params={"page_size": 500}).status_code == 422

    summary = client.get(f"/articles/{a1.id}/summary")
    assert summary.status_code == 200
    summary_data = summary.json()
    assert summary_data["generated_by"] == "local_extractive"
    assert summary_data["source_url"] == a1.url
    assert client.get("/articles/999999/summary").status_code == 404


def test_search_endpoint(client, db, seeded_sources):
    a1, a2, a3 = _seed_articles(db, seeded_sources)
    r = client.get("/search", params={"q": "India China border", "threshold": 0.02})
    assert r.status_code == 200
    data = r.json()
    assert data["query"] == "India China border"
    assert data["total"] >= 2
    ids = [x["id"] for x in data["results"]]
    assert a2.id in ids
    assert all("relevance_score" in x and "source" in x for x in data["results"])
    assert data["results"][0]["relevance_score"] >= data["results"][-1]["relevance_score"]

    filtered = client.get("/search", params={"q": "India", "publisher": "NDTV", "threshold": 0.0}).json()
    assert all(x["source"]["name"] == "NDTV" for x in filtered["results"])

    assert client.get("/search").status_code == 422
    assert client.get("/search", params={"q": ""}).status_code == 422
    assert client.get("/search", params={"q": "x", "mode": "invalid"}).status_code == 422
    assert db.scalar(select(func.count(SearchHistory.id))) >= 2


def test_events_trending_analytics_sources(client, db, seeded_sources):
    sources = client.get("/sources")
    assert sources.status_code == 200 and len(sources.json()) == 22
    status_resp = client.get("/sources/status").json()
    assert status_resp["summary"]["total"] == 22
    assert status_resp["summary"]["unavailable"] == 3
    reuters = next(s for s in status_resp["sources"] if s["slug"] == "reuters")
    assert reuters["status"] == "unavailable" and reuters["enabled"] is False

    a1, a2, a3 = _seed_articles(db, seeded_sources)
    events = client.get("/events").json()
    assert events["total"] == 1
    event_id = events["items"][0]["id"]
    assert events["items"][0]["publisher_count"] == 2

    detail = client.get(f"/events/{event_id}")
    assert detail.status_code == 200
    detail_data = detail.json()
    assert {a["id"] for a in detail_data["articles"]} == {a1.id, a2.id}
    assert detail_data["summary"]["generated_by"] == "local_extractive"
    assert detail_data["summary"]["sources"]
    assert "Narendra Modi" in detail_data["entities"]

    comparison = client.get(f"/events/{event_id}/comparison")
    assert comparison.status_code == 200
    comp = comparison.json()
    assert comp["event_id"] == event_id
    assert len(comp["publishers"]) == 2
    assert "biased" in comp["disclaimer"].lower()

    assert client.get("/events/999999").status_code == 404
    assert client.get("/events/999999/comparison").status_code == 404

    trending = client.get("/trending").json()
    assert trending["window_hours"] >= 1
    assert any(t["topic"] == "Narendra Modi" and t["publisher_count"] == 2 for t in trending["topics"])
    for topic in trending["topics"]:
        assert topic["articles"] and all(a["url"] for a in topic["articles"])

    analytics = client.get("/analytics").json()
    assert analytics["total_articles"] == 3
    assert analytics["total_events"] == 1
    assert analytics["total_sources"] == 22
    assert analytics["by_source"] and analytics["by_category"]
    assert len(analytics["timeline"]) == 7
    assert analytics["latest_collected_at"] is not None


def test_cors_headers(client):
    allowed = "http://localhost:5173"
    r = client.get("/", headers={"Origin": allowed})
    assert r.status_code == 200
    assert r.headers.get("access-control-allow-origin") == allowed

    preflight = client.options(
        "/articles",
        headers={
            "Origin": allowed,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert preflight.status_code in {200, 204}
    assert preflight.headers.get("access-control-allow-origin") == allowed

    disallowed = client.get("/", headers={"Origin": "https://evil.example"})
    assert disallowed.headers.get("access-control-allow-origin") is None


def test_rate_limiting_returns_429(client):
    limiter = app.state.rate_limiter
    old_max = limiter.max_requests
    limiter.max_requests = 2
    try:
        assert client.get("/analytics").status_code == 200
        assert client.get("/analytics").status_code == 200
        third = client.get("/analytics")
        assert third.status_code == 429
        assert "Retry-After" in third.headers
        assert "rate limit" in third.json()["detail"].lower()
    finally:
        limiter.max_requests = old_max
        limiter.reset()


def test_admin_endpoints_require_key(client, monkeypatch, admin_headers):
    assert client.post("/admin/collect").status_code == 401
    assert client.post("/admin/collect", headers={"X-Admin-Key": "wrong"}).status_code == 403
    assert client.post("/admin/reprocess").status_code == 401

    monkeypatch.setattr(
        "app.api.routes.admin.collect_all",
        lambda db, source_slugs=None: {"sources_succeeded": 1, "articles_inserted": 2, "source_slugs": source_slugs},
    )
    ok = client.post("/admin/collect", headers=admin_headers, json={"source_slugs": ["bbc-news"]})
    assert ok.status_code == 200
    assert ok.json()["articles_inserted"] == 2
    assert ok.json()["source_slugs"] == ["bbc-news"]

    ok2 = client.post("/admin/collect", headers=admin_headers)
    assert ok2.status_code == 200

    monkeypatch.setattr(
        "app.api.routes.admin.reprocess_articles",
        lambda db, **kwargs: {"articles_embedded": 3, "kwargs": kwargs},
    )
    re = client.post("/admin/reprocess", headers=admin_headers, json={"rebuild_events": True})
    assert re.status_code == 200
    assert re.json()["kwargs"]["rebuild_events"] is True
