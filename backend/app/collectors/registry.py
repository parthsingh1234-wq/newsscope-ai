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
    # Additional verified section feeds (e.g. AI, Tech, Sports, World, Business)
    # collected under the same publisher for broader, fresher coverage.
    extra_feed_urls: tuple[str, ...] = ()


SOURCES: list[SourceConfig] = [
    # ---------------- International ----------------
    SourceConfig(
        name="BBC News",
        slug="bbc-news",
        website_url="https://www.bbc.com/news",
        feed_url="https://feeds.bbci.co.uk/news/rss.xml",
        country="United Kingdom",
        region="global",
        extra_feed_urls=(
            "https://feeds.bbci.co.uk/news/technology/rss.xml",
            "https://feeds.bbci.co.uk/sport/rss.xml",
            "https://feeds.bbci.co.uk/sport/cricket/rss.xml",
            "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
            "https://feeds.bbci.co.uk/news/business/rss.xml",
        ),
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
        extra_feed_urls=(
            "https://feeds.skynews.com/feeds/rss/world.xml",
            "https://feeds.skynews.com/feeds/rss/technology.xml",
        ),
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
        extra_feed_urls=(
            "https://www.theguardian.com/technology/artificialintelligenceai/rss",
            "https://www.theguardian.com/uk/technology/rss",
            "https://www.theguardian.com/sport/rss",
            "https://www.theguardian.com/sport/cricket/rss",
        ),
    ),
    SourceConfig(
        name="Al Jazeera",
        slug="al-jazeera",
        website_url="https://www.aljazeera.com",
        feed_url="https://www.aljazeera.com/xml/rss/all.xml",
        country="Qatar",
        region="global",
    ),
    # ---------------- Global AI, Tech & Sports ----------------
    SourceConfig(
        name="TechCrunch",
        slug="techcrunch",
        website_url="https://techcrunch.com",
        feed_url="https://techcrunch.com/category/artificial-intelligence/feed/",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="The Verge",
        slug="the-verge",
        website_url="https://www.theverge.com",
        feed_url="https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
        country="United States",
        region="global",
        extra_feed_urls=(
            "https://www.theverge.com/rss/index.xml",
        ),
    ),
    SourceConfig(
        name="Ars Technica",
        slug="ars-technica",
        website_url="https://arstechnica.com",
        feed_url="https://arstechnica.com/ai/feed/",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="MIT Technology Review",
        slug="mit-tech-review",
        website_url="https://www.technologyreview.com",
        feed_url="https://www.technologyreview.com/topic/artificial-intelligence/feed",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="OpenAI News",
        slug="openai-news",
        website_url="https://openai.com/news",
        feed_url="https://openai.com/news/rss.xml",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="Google AI Blog",
        slug="google-ai-blog",
        website_url="https://blog.google/technology/ai/",
        feed_url="https://blog.google/technology/ai/rss/",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="Hugging Face Blog",
        slug="hugging-face-blog",
        website_url="https://huggingface.co/blog",
        feed_url="https://huggingface.co/blog/feed.xml",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="ESPNcricinfo",
        slug="espncricinfo",
        website_url="https://www.espncricinfo.com",
        feed_url="https://www.espncricinfo.com/rss/content/story/feeds/0.xml",
        country="United Kingdom",
        region="global",
    ),
    # ---------------- Global Defence ----------------
    SourceConfig(
        name="Breaking Defense",
        slug="breaking-defense",
        website_url="https://breakingdefense.com",
        feed_url="https://breakingdefense.com/feed/",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="Defense News",
        slug="defense-news",
        website_url="https://www.defensenews.com",
        feed_url="https://www.defensenews.com/arc/outboundfeeds/rss/?outputType=xml",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="The War Zone",
        slug="the-war-zone",
        website_url="https://www.twz.com",
        feed_url="https://www.twz.com/feed",
        country="United States",
        region="global",
    ),
    SourceConfig(
        name="Naval News",
        slug="naval-news",
        website_url="https://www.navalnews.com",
        feed_url="https://www.navalnews.com/feed/",
        country="France",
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
        extra_feed_urls=(
            "https://feeds.feedburner.com/gadgets360-latest",
            "https://feeds.feedburner.com/ndtvsports-latest",
            "https://feeds.feedburner.com/ndtvnews-india-news",
        ),
    ),
    SourceConfig(
        name="India Today",
        slug="india-today",
        website_url="https://www.indiatoday.in",
        feed_url="https://www.indiatoday.in/rss/home",
        country="India",
        region="india",
        extra_feed_urls=(
            "https://www.indiatoday.in/rss/1206578",
        ),
    ),
    SourceConfig(
        name="The Hindu",
        slug="the-hindu",
        website_url="https://www.thehindu.com",
        feed_url="https://www.thehindu.com/news/national/feeder/default.rss",
        country="India",
        region="india",
        extra_feed_urls=(
            "https://www.thehindu.com/sci-tech/technology/feeder/default.rss",
            "https://www.thehindu.com/sport/feeder/default.rss",
            "https://www.thehindu.com/elections/feeder/default.rss",
            "https://www.thehindu.com/news/national/tamil-nadu/feeder/default.rss",
            "https://www.thehindu.com/news/national/kerala/feeder/default.rss",
            "https://www.thehindu.com/news/national/karnataka/feeder/default.rss",
            "https://www.thehindu.com/news/national/andhra-pradesh/feeder/default.rss",
            "https://www.thehindu.com/news/national/telangana/feeder/default.rss",
        ),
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
        extra_feed_urls=(
            "https://timesofindia.indiatimes.com/rssfeeds/4719148.cms",
            "https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms",
        ),
    ),
    SourceConfig(
        name="Hindustan Times",
        slug="hindustan-times",
        website_url="https://www.hindustantimes.com",
        feed_url="https://www.hindustantimes.com/feeds/rss/india-news/rssfeed.xml",
        country="India",
        region="india",
        extra_feed_urls=(
            "https://www.hindustantimes.com/feeds/rss/cricket/rssfeed.xml",
            "https://www.hindustantimes.com/feeds/rss/technology/rssfeed.xml",
            "https://www.hindustantimes.com/feeds/rss/business/rssfeed.xml",
            "https://www.hindustantimes.com/feeds/rss/elections/rssfeed.xml",
        ),
    ),
    SourceConfig(
        name="The Economic Times",
        slug="economic-times",
        website_url="https://economictimes.indiatimes.com",
        feed_url="https://economictimes.indiatimes.com/rssfeedstopstories.cms",
        country="India",
        region="india",
        extra_feed_urls=(
            "https://economictimes.indiatimes.com/tech/rssfeeds/13357270.cms",
        ),
    ),
    SourceConfig(
        name="LiveMint",
        slug="livemint",
        website_url="https://www.livemint.com",
        feed_url="https://www.livemint.com/rss/elections",
        country="India",
        region="india",
        extra_feed_urls=(
            "https://www.livemint.com/rss/politics",
        ),
    ),
    SourceConfig(
        name="Livefist Defence",
        slug="livefist-defence",
        website_url="https://www.livefistdefence.com",
        feed_url="https://www.livefistdefence.com/feed/",
        country="India",
        region="india",
    ),
]

SOURCE_BY_SLUG = {s.slug: s for s in SOURCES}
