"""Polite public article-page extraction, robots/rate limits and enrichment tests."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app.collectors.content import (
    ArticleContentExtractor,
    ContentResult,
    cap_content_text,
    enrich_articles,
    extract_article_text,
    validate_extracted_text,
)
from app.models.models import Article
from tests.conftest import make_article

GOOD_TITLE = "Parliament approves new data protection bill after long debate"
GOOD_PARAGRAPHS = [
    "Parliament approved a new data protection bill on Thursday after a debate that lasted more than six hours in the lower house.",
    "The legislation sets limits on how technology companies may collect and process personal information, and creates an independent regulator to hear complaints.",
    "Ministers said the rules would take effect next year, while opposition lawmakers asked for stronger penalties for companies that breach the law.",
    "Consumer groups welcomed the vote but said they would track how the new regulator uses its enforcement powers in practice.",
]


def _article_html(title: str = GOOD_TITLE, paragraphs: list[str] | None = None) -> str:
    body = paragraphs or GOOD_PARAGRAPHS
    paragraphs_html = "".join(f"<p>{text}</p>" for text in body)
    return f"""<!doctype html>
<html><head><title>{title}</title>
<script>window.tracking = 'this script must never be extracted';</script>
<style>.hidden {{ display: none; }}</style>
</head><body>
<header><nav><a href="/world">World</a><a href="/politics">Politics</a></nav></header>
<main><article><h1>{title}</h1>{paragraphs_html}</article></main>
<footer><p>Copyright example publisher. All rights reserved.</p></footer>
</body></html>"""


def _html_response(url: str, body: str, status: int = 200) -> httpx.Response:
    return httpx.Response(
        status,
        headers={"content-type": "text/html; charset=utf-8"},
        text=body,
        request=httpx.Request("GET", url),
    )


ROBOTS_ALLOW = "User-agent: *\nDisallow: /private/\n"


# ---------------------------------------------------------------------------
# Pure extraction helpers
# ---------------------------------------------------------------------------


def test_extract_article_text_ignores_navigation_scripts_and_reads_paragraphs():
    html = _article_html()
    text = extract_article_text(html, "https://news.example/story/bill")
    assert text is not None
    assert "Parliament approved a new data protection bill" in text
    assert "independent regulator" in text
    assert "tracking" not in text and "display: none" not in text
    assert "World" not in text.splitlines()[0]
    valid, error = validate_extracted_text(text, GOOD_TITLE, "Short publisher summary.", min_chars=300)
    assert valid is True and error is None


def test_validate_extracted_text_rejects_short_paywall_mismatched_and_redundant_pages():
    valid, error = validate_extracted_text("Too short.", GOOD_TITLE)
    assert valid is False and "too short" in error.lower()

    paywall = "Enable JavaScript and cookies to continue. " * 10
    valid, error = validate_extracted_text(paywall, GOOD_TITLE)
    assert valid is False and "paywall" in error.lower()

    unrelated = " ".join(["Completely different sports report about cricket and football."] * 10)
    valid, error = validate_extracted_text(unrelated, GOOD_TITLE)
    assert valid is False and "headline" in error.lower()

    full_text = " ".join(GOOD_PARAGRAPHS)
    long_summary = " ".join(GOOD_PARAGRAPHS)[: len(full_text) - 20]
    valid, error = validate_extracted_text(full_text, GOOD_TITLE, long_summary)
    assert valid is False and "feed summary" in error.lower()


def test_cap_content_text_respects_boundaries_and_never_grows_text():
    text = "\n\n".join(GOOD_PARAGRAPHS)
    assert cap_content_text(" ".join(GOOD_PARAGRAPHS), max_chars=10000) == " ".join(GOOD_PARAGRAPHS)
    capped = cap_content_text(text, max_chars=420)
    assert len(capped) <= 420
    assert capped.endswith(".") or capped.endswith("information") or capped[-1].isalnum()
    assert cap_content_text(" \n\n  ", max_chars=100) == ""
    partial = cap_content_text(" ".join(GOOD_PARAGRAPHS), max_chars=300)
    assert len(partial) <= 300 and not partial.endswith(" ")


# ---------------------------------------------------------------------------
# Network extraction: robots, rate limits, redirects, error honesty
# ---------------------------------------------------------------------------


def _mock_site(requests_seen: list[str], *, robots: tuple[int, str] = (200, ROBOTS_ALLOW)):
    def handler(request: httpx.Request) -> httpx.Response:
        requests_seen.append(str(request.url))
        if request.url.path == "/robots.txt":
            return httpx.Response(robots[0], text=robots[1], request=request)
        if request.url.path == "/story/allowed":
            return _html_response(str(request.url), _article_html())
        if request.url.path == "/story/paywall":
            return _html_response(
                str(request.url),
                "<html><body><h1>Parliament approves new data protection bill</h1>"
                "<p>Subscribe to continue reading this story.</p></body></html>",
            )
        if request.url.path == "/story/forbidden":
            return httpx.Response(403, text="Forbidden", request=request)
        if request.url.path == "/story/pdf":
            return httpx.Response(200, headers={"content-type": "application/pdf"}, content=b"%PDF-1.4", request=request)
        if request.url.path == "/story/redirect":
            return httpx.Response(302, headers={"location": "/story/allowed"}, request=request)
        if request.url.path == "/story/offsite":
            return httpx.Response(302, headers={"location": "http://127.0.0.1/admin"}, request=request)
        if request.url.path == "/private/story":
            return _html_response(str(request.url), _article_html())
        return httpx.Response(404, text="Not found", request=request)

    return handler


def _extractor(requests_seen: list[str], **overrides) -> ArticleContentExtractor:
    site = overrides.pop("site", None) or _mock_site(requests_seen)
    return ArticleContentExtractor(
        user_agent="NewsScopeAI-test/1.0 (respects robots.txt)",
        timeout=2.0,
        request_delay=0.0,
        max_content_chars=12000,
        min_content_chars=300,
        transport=httpx.MockTransport(site),
        **overrides,
    )


def test_robots_respected_and_disallowed_page_never_fetched():
    seen: list[str] = []
    extractor = _extractor(seen)
    blocked = extractor.extract("https://news.example/private/story", GOOD_TITLE, "Short summary.")
    assert blocked.status == "robots_blocked"
    assert "robots.txt" in (blocked.error or "")
    assert "https://news.example/private/story" not in seen
    # robots.txt itself was fetched once and cached for the next request
    allowed = extractor.extract("https://news.example/story/allowed", GOOD_TITLE, "Short summary.")
    assert allowed.status == "extracted" and allowed.content
    assert seen.count("https://news.example/robots.txt") == 1


@pytest.mark.parametrize(
    ("robots_status", "robots_body", "expected_status"),
    [
        (403, "forbidden", "robots_blocked"),
        (500, "error", "robots_blocked"),
        (404, "not found", "extracted"),  # standard robots behaviour: missing robots means allowed
    ],
)
def test_robots_fetch_status_is_handled_honestly(robots_status, robots_body, expected_status):
    seen: list[str] = []
    extractor = _extractor(seen, site=_mock_site(seen, robots=(robots_status, robots_body)))
    result = extractor.extract("https://news.example/story/allowed", GOOD_TITLE, "Short summary.")
    assert result.status == expected_status
    if expected_status == "robots_blocked":
        assert "https://news.example/story/allowed" not in seen
    else:
        assert result.content and GOOD_PARAGRAPHS[0] in result.content


def test_robots_fetch_network_failure_fails_closed():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("network unreachable", request=request)

    extractor = ArticleContentExtractor(
        user_agent="NewsScopeAI-test/1.0",
        timeout=1.0,
        request_delay=0.0,
        transport=httpx.MockTransport(handler),
    )
    result = extractor.extract("https://news.example/story/anything", GOOD_TITLE)
    assert result.status == "robots_blocked"
    assert "could not be checked" in (result.error or "")


def test_http_paywall_content_type_and_redirect_failures_are_reported():
    seen: list[str] = []
    extractor = _extractor(seen)

    assert extractor.extract("https://news.example/story/forbidden", GOOD_TITLE).status == "http_error"
    assert extractor.extract("https://news.example/story/missing", GOOD_TITLE).status == "http_error"

    pdf = extractor.extract("https://news.example/story/pdf", GOOD_TITLE)
    assert pdf.status == "unsupported_content" and "pdf" in (pdf.error or "").lower()

    paywall = extractor.extract("https://news.example/story/paywall", GOOD_TITLE, "Short summary.")
    assert paywall.status == "no_content"
    assert "paywall" in (paywall.error or "").lower() or "short" in (paywall.error or "").lower()

    redirected = extractor.extract("https://news.example/story/redirect", GOOD_TITLE, "Short summary.")
    assert redirected.status == "extracted" and redirected.content
    assert GOOD_PARAGRAPHS[1] in redirected.content

    offsite = extractor.extract("https://news.example/story/offsite", GOOD_TITLE, "Short summary.")
    assert offsite.status == "unsafe_url"
    assert "http://127.0.0.1/admin" not in seen


def test_private_and_non_http_urls_are_rejected_without_network_access():
    seen: list[str] = []
    extractor = _extractor(seen)
    for url in (
        "http://127.0.0.1/secret",
        "http://localhost:8000/health",
        "http://10.0.0.5/internal",
        "file:///etc/passwd",
        "javascript:alert(1)",
        "https://user:pass@news.example/story/allowed",
    ):
        result = extractor.extract(url, GOOD_TITLE)
        assert result.status == "unsafe_url", url
    assert seen == []


def test_network_timeout_and_oversized_pages_degrade_gracefully():
    def timing_out(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/robots.txt":
            return httpx.Response(404, request=request)
        raise httpx.ReadTimeout("too slow", request=request)

    timeout_extractor = ArticleContentExtractor(
        user_agent="NewsScopeAI-test/1.0",
        timeout=1.0,
        request_delay=0.0,
        transport=httpx.MockTransport(timing_out),
    )
    result = timeout_extractor.extract("https://news.example/story/slow", GOOD_TITLE)
    assert result.status == "fetch_error" and "timed out" in (result.error or "").lower()

    def huge(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/robots.txt":
            return httpx.Response(404, request=request)
        return _html_response(str(request.url), _article_html() + ("<p>padding</p>" * 5000))

    size_extractor = ArticleContentExtractor(
        user_agent="NewsScopeAI-test/1.0",
        timeout=2.0,
        request_delay=0.0,
        max_response_bytes=50_000,
        transport=httpx.MockTransport(huge),
    )
    oversized = size_extractor.extract("https://news.example/story/huge", GOOD_TITLE)
    assert oversized.status == "unsupported_content"
    assert "size limit" in (oversized.error or "").lower()


def test_per_host_rate_limit_waits_between_requests_and_honours_robots_crawl_delay():
    clock = {"now": 100.0}
    sleeps: list[float] = []

    def fake_sleep(seconds: float) -> None:
        sleeps.append(round(seconds, 3))
        clock["now"] += seconds

    seen: list[str] = []
    extractor = _extractor(seen, site=_mock_site(seen, robots=(200, ROBOTS_ALLOW + "Crawl-delay: 2\n")))
    extractor._clock = lambda: clock["now"]
    extractor._sleep = fake_sleep

    # robots.txt advertises Crawl-delay: 2; the extractor records and honours it.
    result = extractor.extract("https://news.example/story/allowed", GOOD_TITLE, "Short summary.")
    assert result.status == "extracted"
    assert extractor._host_delays["news.example"] == pytest.approx(2.0)
    # First robots request is immediate; the page request waits for the crawl delay.
    assert sleeps == [2.0], sleeps

    # A second page on the same host waits for the recorded per-host delay.
    sleeps.clear()
    second = extractor.extract("https://news.example/story/allowed", GOOD_TITLE, "Short summary.")
    assert second.status == "extracted"
    assert 1.9 <= sleeps[0] <= 2.0
    assert seen.count("https://news.example/robots.txt") == 1  # robots.txt is cached per origin


def test_request_delay_is_applied_between_same_host_requests():
    clock = {"now": 50.0}
    sleeps: list[float] = []
    extractor = ArticleContentExtractor(
        user_agent="NewsScopeAI-test/1.0",
        timeout=1.0,
        request_delay=1.0,
    )
    extractor._clock = lambda: clock["now"]
    extractor._sleep = lambda seconds: (sleeps.append(round(seconds, 3)), clock.__setitem__("now", clock["now"] + seconds))
    extractor._wait_for_host("News.Example")
    assert sleeps == []
    extractor._wait_for_host("news.example")
    assert sleeps == [1.0]
    extractor._wait_for_host("other.example")
    assert sleeps == [1.0]


# ---------------------------------------------------------------------------
# Enrichment persistence
# ---------------------------------------------------------------------------


class _FakeExtractor:
    def __init__(self, results: dict[str, ContentResult]):
        self.results = results
        self.calls: list[str] = []

    def extract(self, url: str, title: str = "", feed_summary: str = "") -> ContentResult:
        self.calls.append(url)
        return self.results[url]


def test_enrich_articles_stores_capped_text_status_and_respects_retry_cooldown(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    now = datetime.now(timezone.utc)
    good = make_article(
        db, bbc, GOOD_TITLE, "A short publisher summary.", url="https://bbc.test/story/good",
        published_at=now - timedelta(hours=1),
    )
    blocked = make_article(
        db, cnn, "Sky and CNN report on a summit", "Publisher summary of the summit.",
        url="https://cnn.test/story/blocked", published_at=now - timedelta(hours=2),
    )
    body = "\n\n".join(GOOD_PARAGRAPHS)
    fake = _FakeExtractor(
        {
            good.url: ContentResult(status="extracted", content=body),
            blocked.url: ContentResult(status="robots_blocked", error="robots.txt disallows this URL"),
        }
    )

    result = enrich_articles(db, limit=10, max_age_hours=72, extractor=fake)
    assert result["attempted"] == 2
    assert result["extracted"] == 1
    assert result["failed"] == 1
    assert result["status_counts"] == {"extracted": 1, "robots_blocked": 1}
    assert result["extracted_article_ids"] == [good.id]
    assert result["errors"] and result["errors"][0]["status"] == "robots_blocked"

    db.refresh(good)
    db.refresh(blocked)
    assert good.content == body
    assert good.content_status == "extracted"
    assert good.content_fetched_at is not None and good.content_error is None
    assert good.has_extracted_content is True
    assert good.content_word_count > 50
    assert good.content_excerpt and len(good.content_excerpt) <= 4000
    assert blocked.content is None
    assert blocked.content_status == "robots_blocked"
    assert "robots" in (blocked.content_error or "").lower()
    assert blocked.content_fetched_at is not None

    # Recently failed pages are skipped during the cooldown; extracted pages are never re-fetched.
    fake.calls.clear()
    second = enrich_articles(db, limit=10, max_age_hours=72, extractor=fake)
    assert second["attempted"] == 0 and fake.calls == []

    # force=True retries failed pages only, not articles that already have extracted text.
    forced = enrich_articles(db, limit=10, max_age_hours=72, force=True, extractor=fake)
    assert forced["attempted"] == 1 and fake.calls == [blocked.url]

    # Old failures become eligible again once the cooldown has elapsed.
    blocked.content_fetched_at = now - timedelta(hours=48)
    db.commit()
    fake.calls.clear()
    retried = enrich_articles(db, limit=10, max_age_hours=72, extractor=fake)
    assert retried["attempted"] == 1 and fake.calls == [blocked.url]


def test_enrich_articles_respects_age_limit_source_filter_and_caps_output(db, seeded_sources):
    bbc = next(s for s in seeded_sources if s.slug == "bbc-news")
    cnn = next(s for s in seeded_sources if s.slug == "cnn")
    now = datetime.now(timezone.utc)
    recent = make_article(
        db, bbc, GOOD_TITLE, "A short publisher summary.", url="https://bbc.test/story/recent",
        published_at=now - timedelta(hours=2),
    )
    old = make_article(
        db, cnn, GOOD_TITLE, "A short publisher summary.", url="https://cnn.test/story/old",
        published_at=now - timedelta(hours=200),
    )
    text = cap_content_text("\n\n".join(GOOD_PARAGRAPHS), max_chars=12000)
    fake = _FakeExtractor(
        {
            recent.url: ContentResult(status="extracted", content=text + " " + ("extra " * 5000)),
            old.url: ContentResult(status="extracted", content=text),
        }
    )
    result = enrich_articles(db, source_ids=[bbc.id], limit=10, max_age_hours=72, extractor=fake)
    assert result["extracted_article_ids"] == [recent.id]
    assert fake.calls == [recent.url]

    db.refresh(recent)
    assert recent.content and len(recent.content) <= 60000

    # Backfill without age restriction still excludes other sources when filtered.
    result2 = enrich_articles(db, source_ids=[cnn.id], limit=10, max_age_hours=0, extractor=fake)
    assert result2["extracted_article_ids"] == [old.id]
    assert fake.calls[-1] == old.url


def test_init_db_adds_content_metadata_columns_to_legacy_sqlite(tmp_path):
    from sqlalchemy import create_engine, inspect, text

    from app.database.session import init_db

    legacy_engine = create_engine(f"sqlite:///{(tmp_path / 'legacy.db').as_posix()}")
    try:
        with legacy_engine.begin() as connection:
            connection.execute(
                text(
                    "CREATE TABLE articles ("
                    "id INTEGER PRIMARY KEY, title VARCHAR(1000) NOT NULL, "
                    "summary TEXT, content TEXT)"
                )
            )
        init_db(legacy_engine)
        init_db(legacy_engine)  # idempotent
        columns = {column["name"] for column in inspect(legacy_engine).get_columns("articles")}
        assert {"content_status", "content_fetched_at", "content_error"} <= columns
    finally:
        legacy_engine.dispose()


def test_enrich_articles_limit_zero_short_circuits(db, seeded_sources):
    assert enrich_articles(db, limit=0)["attempted"] == 0
