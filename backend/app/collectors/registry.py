"""Publisher registry.

Feed URLs were verified live during development. Publishers without an
accessible public feed are marked ``enabled=False`` with status ``unavailable``
and documented authorized-API adapters (see ``authorized_api.py``); we never
scrape paywalled content or fabricate a successful integration.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SourceConfig:
    name: str
    slug: str
    website_url: str
    feed_url: str | None
    country: str
    region: str  # global | india
    integration_type: str = "rss"  # rss | authorized_api
    enabled: bool = True
    initial_status: str = "unknown"
    notes: str | None = None


SOURCES: list[SourceConfig] = [
    # ---------------- International ----------------
    SourceConfig(
        name="BBC News",
        slug="bbc-news",
        website_url="https://www.bbc.com/news",
        feed_url="https://feeds.bbci.co.uk/news/rss.xml",
        country="United Kingdom",
        region="global",
    ),
    SourceConfig(
        name="CNN",
        slug="cnn",
        website_url="https://www.cnn.com",
        feed_url="http://rss.cnn.com/rss/edition_world.rss",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="Sky News",
        slug="sky-news",
        website_url="https://news.sky.com",
        feed_url="https://feeds.skynews.com/feeds/rss/home.xml",
        country="United Kingdom",
        region="global",
    ),
    SourceConfig(
        name="Reuters",
        slug="reuters",
        website_url="https://www.reuters.com",
        feed_url=None,
        country="United Kingdom",
        region="global",
        integration_type="authorized_api",
        enabled=False,
        initial_status="unavailable",
        notes=(
            "Reuters discontinued public RSS feeds (endpoint returned HTTP 404). "
            "Licensed access requires a Reuters/Refinitiv API agreement; see "
            "app/collectors/authorized_api.py (REUTERS_API_KEY). Not scraped."
        ),
    ),
    SourceConfig(
        name="Associated Press",
        slug="associated-press",
        website_url="https://apnews.com",
        feed_url=None,
        country="United States",
        region="global",
        integration_type="authorized_api",
        enabled=False,
        initial_status="unavailable",
        notes=(
            "AP does not publish an open RSS feed (apnews.com/index.rss returned HTTP 403). "
            "Authorized access requires an AP Content API license; see "
            "app/collectors/authorized_api.py (AP_API_KEY). Not scraped."
        ),
    ),
    SourceConfig(
        name="The Guardian",
        slug="the-guardian",
        website_url="https://www.theguardian.com",
        feed_url="https://www.theguardian.com/world/rss",
        country="United Kingdom",
        region="global",
    ),
    SourceConfig(
        name="Al Jazeera",
        slug="al-jazeera",
        website_url="https://www.aljazeera.com",
        feed_url="https://www.aljazeera.com/xml/rss/all.xml",
        country="Qatar",
        region="global",
    ),
    # ---------------- Indian ----------------
    SourceConfig(
        name="NDTV",
        slug="ndtv",
        website_url="https://www.ndtv.com",
        feed_url="https://feeds.feedburner.com/ndtvnews-top-stories",
        country="India",
        region="india",
    ),
    SourceConfig(
        name="India Today",
        slug="india-today",
        website_url="https://www.indiatoday.in",
        feed_url="https://www.indiatoday.in/rss/home",
        country="India",
        region="india",
    ),
    SourceConfig(
        name="The Hindu",
        slug="the-hindu",
        website_url="https://www.thehindu.com",
        feed_url="https://www.thehindu.com/news/national/feeder/default.rss",
        country="India",
        region="india",
    ),
    SourceConfig(
        name="The Indian Express",
        slug="indian-express",
        website_url="https://indianexpress.com",
        feed_url=None,
        country="India",
        region="india",
        integration_type="authorized_api",
        enabled=False,
        initial_status="unavailable",
        notes=(
            "Public RSS endpoints (indianexpress.com/feed/, section feeds) returned HTTP 403 "
            "in our collection environment. Access requires an authorized content feed/API "
            "agreement; see app/collectors/authorized_api.py (INDIAN_EXPRESS_API_KEY). Not scraped."
        ),
    ),
    SourceConfig(
        name="Times of India",
        slug="times-of-india",
        website_url="https://timesofindia.indiatimes.com",
        feed_url="https://timesofindia.indiatimes.com/rssfeedstopstories.cms",
        country="India",
        region="india",
    ),
    SourceConfig(
        name="Hindustan Times",
        slug="hindustan-times",
        website_url="https://www.hindustantimes.com",
        feed_url="https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml",
        country="India",
        region="india",
    ),
    SourceConfig(
        name="The Economic Times",
        slug="economic-times",
        website_url="https://economictimes.indiatimes.com",
        feed_url="https://economictimes.indiatimes.com/rssfeedstopstories.cms",
        country="India",
        region="india",
    ),
]

SOURCE_BY_SLUG = {s.slug: s for s in SOURCES}
