"""Tests for RSS feed parsing, normalization and error handling."""
from app.collectors.authorized_api import AuthorizedAPICollector
from app.collectors import rss as rss_module
from app.collectors.rss import FeedFetchError, fetch_feed, normalize_entry, parse_feed_bytes

SAMPLE_RSS = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
<title>Sample News</title>
<link>https://news.example.com</link>
<item>
  <title>India and China hold fresh border talks</title>
  <link>https://news.example.com/world/india-china-talks?utm_source=rss&amp;utm_medium=feed</link>
  <description><![CDATA[<p>Military commanders met on <b>Tuesday</b> to discuss border security.</p><img src="https://cdn.example.com/img.jpg"/>]]></description>
  <pubDate>Tue, 23 Dec 2026 10:30:00 GMT</pubDate>
  <dc:creator>Jane Doe</dc:creator>
  <media:content url="https://cdn.example.com/photo.jpg" medium="image" />
</item>
<item>
  <title>Sensex rallies as RBI holds repo rate</title>
  <link>https://news.example.com/business/sensex-rally</link>
  <description>Stock markets rose after the central bank kept interest rates unchanged.</description>
  <pubDate>Mon, 22 Dec 2026 09:00:00 GMT</pubDate>
</item>
<item>
  <title>Bad item without link</title>
  <description>No link here</description>
</item>
</channel>
</rss>
"""


def test_parse_feed_bytes_normalizes_entries():
    entries = parse_feed_bytes(SAMPLE_RSS, "Sample News", max_entries=10)
    assert len(entries) == 2
    first = entries[0]
    assert first.title == "India and China hold fresh border talks"
    assert first.canonical_url == "https://news.example.com/world/india-china-talks"
    assert first.url.endswith("utm_source=rss&utm_medium=feed")
    assert "Tuesday" in first.summary and "<b>" not in first.summary
    assert first.author == "Jane Doe"
    assert first.thumbnail_url == "https://cdn.example.com/photo.jpg"
    assert first.category == "Conflict & Security"
    assert first.published_at.year == 2026
    assert first.published_at.tzinfo is not None
    assert first.title_hash and first.content_hash
    assert entries[1].category == "Business & Economy"


def test_parse_feed_bytes_respects_max_entries_and_dedupes_links():
    xml = b"""<rss><channel>
    <item><title>Same story headline here</title><link>https://example.com/a?utm_source=x</link><description>One</description></item>
    <item><title>Same story headline here</title><link>https://example.com/a</link><description>One</description></item>
    <item><title>Another story headline here</title><link>https://example.com/b</link><description>Two</description></item>
    </channel></rss>"""
    entries = parse_feed_bytes(xml, max_entries=10)
    assert [e.canonical_url for e in entries] == ["https://example.com/a", "https://example.com/b"]


def test_parse_invalid_feed_raises():
    try:
        parse_feed_bytes(b"not xml at all <<<", "Broken")
    except FeedFetchError:
        pass
    else:  # empty/bozo feeds with no entries should return [] or raise FeedFetchError
        entries = parse_feed_bytes(b"not xml at all <<<", "Broken")
        assert entries == []


def test_normalize_entry_rejects_bad_links_and_short_titles():
    assert normalize_entry({"title": "A valid headline here", "link": "javascript:alert(1)"}) is None
    assert normalize_entry({"title": "Hi", "link": "https://example.com/x"}) is None
    assert normalize_entry({"title": "No link at all", "link": ""}) is None


class _FakeResponse:
    def __init__(self, status_code: int, content: bytes = b""):
        self.status_code = status_code
        self.content = content
        self.headers: dict[str, str] = {}


class _FakeClient:
    responses: list = []
    calls = 0

    def __init__(self, *args, **kwargs):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def get(self, url):
        type(self).calls += 1
        item = type(self).responses.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


def test_fetch_feed_success(monkeypatch):
    _FakeClient.responses = [_FakeResponse(200, SAMPLE_RSS)]
    _FakeClient.calls = 0
    monkeypatch.setattr(rss_module.httpx, "Client", _FakeClient)
    result = fetch_feed("https://news.example.com/rss", "Sample News", "sample-news", retries=1)
    assert result.ok is True
    assert result.http_status == 200
    assert len(result.entries) == 2
    assert _FakeClient.calls == 1


def test_fetch_feed_retries_on_500_then_fails(monkeypatch):
    _FakeClient.responses = [_FakeResponse(500), _FakeResponse(503)]
    _FakeClient.calls = 0
    monkeypatch.setattr(rss_module.httpx, "Client", _FakeClient)
    monkeypatch.setattr(rss_module.time, "sleep", lambda *_: None)
    result = fetch_feed("https://news.example.com/rss", "Sample News", "sample-news", retries=1)
    assert result.ok is False
    assert "HTTP 503" in (result.error or "")
    assert _FakeClient.calls == 2


def test_fetch_feed_handles_timeouts_and_4xx(monkeypatch):
    _FakeClient.responses = [_FakeResponse(403)]
    _FakeClient.calls = 0
    monkeypatch.setattr(rss_module.httpx, "Client", _FakeClient)
    result = fetch_feed("https://news.example.com/rss", "Sample News", "sample-news", retries=2)
    assert result.ok is False and result.http_status == 403
    assert _FakeClient.calls == 1  # 4xx is not retried

    _FakeClient.responses = [rss_module.httpx.TimeoutException("timed out")] * 2
    monkeypatch.setattr(rss_module.time, "sleep", lambda *_: None)
    result = fetch_feed("https://news.example.com/rss", "Sample News", "sample-news", retries=1)
    assert result.ok is False
    assert "TimeoutException" in (result.error or "")


def test_authorized_api_adapter_reports_unavailable_without_credentials(monkeypatch):
    monkeypatch.delenv("REUTERS_API_KEY", raising=False)
    monkeypatch.delenv("REUTERS_API_URL", raising=False)
    collector = AuthorizedAPICollector("reuters")
    assert collector.credentials_present() is False
    result = collector.collect()
    assert result.ok is False
    assert "unavailable" in (result.error or "").lower()
