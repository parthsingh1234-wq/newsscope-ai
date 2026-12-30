"""Live global news discovery via public news search RSS feeds.

When a user searches for a person, event, or topic that has sparse coverage in
the local database (for example, "harry brook"), this service queries public
Bing News and Google News RSS search endpoints, unwraps direct publisher URLs,
normalizes and stores matching articles, politely extracts article body text
from accessible pages, and embeds them so they become first-class searchable
and AI-summarizable articles inside NewsScope AI.
"""
from __future__ import annotations

import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any
from urllib.parse import parse_qs, quote_plus, urlparse

import feedparser
import httpx
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.collectors.content import ArticleContentExtractor, enrich_articles
from app.core.config import get_settings
from app.models.models import Article, Source
from app.processing.classifier import classify_article
from app.processing.embeddings import article_embedding_text, get_embedding_service
from app.processing.text import (
    canonicalize_url,
    clean_summary,
    content_hash,
    is_safe_http_url,
    normalize_whitespace,
    parse_struct_time,
    strip_html,
    title_hash,
    tokenize,
)

logger = logging.getLogger(__name__)

_CACHE_LOCK = threading.Lock()
_QUERY_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_CACHE_MAX_SIZE = 128

_TRAILING_SOURCE_RE = re.compile(r"\s+-\s+[^-]{2,80}$")
_SLUG_BAD_RE = re.compile(r"[^a-z0-9]+")


@dataclass
class DiscoveredItem:
    title: str
    url: str
    canonical_url: str
    summary: str
    publisher_name: str
    publisher_domain: str
    published_at: datetime
    provider: str  # bing_news | google_news
    is_direct_url: bool


def clear_live_search_cache() -> None:
    with _CACHE_LOCK:
        _QUERY_CACHE.clear()


def _unwrap_bing_url(raw_url: str) -> tuple[str, bool]:
    """Extract the real publisher URL from Bing News apiclick redirects."""
    if not raw_url:
        return "", False
    parsed = urlparse(raw_url)
    if "bing.com" in (parsed.netloc or "").lower() and "apiclick" in (parsed.path or "").lower():
        qs = parse_qs(parsed.query)
        target = (qs.get("url") or [""])[0].strip()
        if target and is_safe_http_url(target):
            return target, True
    return raw_url, "bing.com" not in (parsed.netloc or "").lower()


def _domain_of(url: str) -> str:
    try:
        host = (urlparse(url).hostname or "").lower()
    except ValueError:
        return ""
    if host.startswith("www."):
        host = host[4:]
    return host


def _slugify_publisher(name: str) -> str:
    base = _SLUG_BAD_RE.sub("-", (name or "web-source").lower()).strip("-")
    return f"web-{base[:68]}" if base else "web-source"


def _matches_query_meaningfully(query: str, title: str, summary: str) -> bool:
    q_tokens = list(dict.fromkeys(tokenize(query)))
    if not q_tokens:
        return True
    haystack = f"{title} {summary}".lower()
    q_lower = normalize_whitespace(query.lower())
    if len(q_tokens) >= 2 and q_lower in haystack:
        return True
    tokens = set(tokenize(haystack))
    matched = sum(1 for t in q_tokens if t in tokens)
    if len(q_tokens) == 1:
        return matched == 1
    if len(q_tokens) == 2:
        return matched == 2
    return matched >= max(2, len(q_tokens) - 1)


def _fetch_bing_news(query: str, timeout: float, user_agent: str, limit: int) -> list[DiscoveredItem]:
    url = f"https://www.bing.com/news/search?q={quote_plus(query)}&format=rss&setlang=en"
    headers = {
        "User-Agent": user_agent,
        "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
    }
    try:
        with httpx.Client(timeout=httpx.Timeout(timeout), follow_redirects=True, headers=headers) as client:
            resp = client.get(url)
        if resp.status_code != 200:
            logger.debug("Bing News RSS returned HTTP %s for %r", resp.status_code, query)
            return []
        parsed = feedparser.parse(resp.content)
    except Exception as exc:
        logger.debug("Bing News RSS failed for %r: %s", query, exc)
        return []

    items: list[DiscoveredItem] = []
    now = datetime.now(timezone.utc)
    for entry in parsed.entries[: limit * 2]:
        title = normalize_whitespace(strip_html(str(entry.get("title") or "")))
        raw_link = str(entry.get("link") or "").strip()
        if not title or not is_safe_http_url(raw_link):
            continue
        link, is_direct = _unwrap_bing_url(raw_link)
        if "#publisher=newsstand" in link:
            link = link.split("#publisher=newsstand", 1)[0]
        if not is_safe_http_url(link):
            continue
        summary = clean_summary(str(entry.get("summary") or entry.get("description") or ""), max_chars=1200)
        publisher = normalize_whitespace(str(entry.get("news_source") or ""))
        if not publisher:
            publisher = _domain_of(link) or "Web News"
        # Clean "Hindustan Times on MSN" -> keep concise publisher name
        publisher = re.sub(r"\s+on\s+MSN$", "", publisher, flags=re.I).strip()[:110]
        published_at = (
            parse_struct_time(entry.get("published_parsed"))
            or parse_struct_time(entry.get("updated_parsed"))
            or now
        )
        if not _matches_query_meaningfully(query, title, summary):
            continue
        items.append(
            DiscoveredItem(
                title=title[:900],
                url=link,
                canonical_url=canonicalize_url(link),
                summary=summary,
                publisher_name=publisher,
                publisher_domain=_domain_of(link),
                published_at=published_at,
                provider="bing_news",
                is_direct_url=is_direct,
            )
        )
        if len(items) >= limit:
            break
    return items


def _fetch_google_news(query: str, timeout: float, user_agent: str, limit: int) -> list[DiscoveredItem]:
    url = f"https://news.google.com/rss/search?q={quote_plus(query)}&hl=en-US&gl=US&ceid=US:en"
    headers = {
        "User-Agent": user_agent,
        "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
    }
    try:
        with httpx.Client(timeout=httpx.Timeout(timeout), follow_redirects=True, headers=headers) as client:
            resp = client.get(url)
        if resp.status_code != 200:
            logger.debug("Google News RSS returned HTTP %s for %r", resp.status_code, query)
            return []
        parsed = feedparser.parse(resp.content)
    except Exception as exc:
        logger.debug("Google News RSS failed for %r: %s", query, exc)
        return []

    items: list[DiscoveredItem] = []
    now = datetime.now(timezone.utc)
    for entry in parsed.entries[: limit * 2]:
        raw_title = normalize_whitespace(strip_html(str(entry.get("title") or "")))
        link = str(entry.get("link") or "").strip()
        if not raw_title or not is_safe_http_url(link):
            continue
        source_meta = entry.get("source")
        publisher = ""
        publisher_domain = ""
        if isinstance(source_meta, dict):
            publisher = normalize_whitespace(str(source_meta.get("title") or ""))
            publisher_domain = _domain_of(str(source_meta.get("href") or ""))
        if not publisher and " - " in raw_title:
            publisher = raw_title.rsplit(" - ", 1)[-1].strip()
        title = _TRAILING_SOURCE_RE.sub("", raw_title).strip() if publisher and raw_title.endswith(f" - {publisher}") else raw_title
        # Google News summary is usually just an <a> repeating the headline; strip noise.
        raw_summary = strip_html(str(entry.get("summary") or ""))
        if raw_summary.lower().startswith(title.lower()[:40]):
            summary = ""
        else:
            summary = clean_summary(raw_summary, max_chars=1200)
        published_at = (
            parse_struct_time(entry.get("published_parsed"))
            or parse_struct_time(entry.get("updated_parsed"))
            or now
        )
        if not _matches_query_meaningfully(query, title, summary):
            continue
        items.append(
            DiscoveredItem(
                title=title[:900],
                url=link,
                canonical_url=canonicalize_url(link),
                summary=summary,
                publisher_name=(publisher or "Global Web News")[:110],
                publisher_domain=publisher_domain,
                published_at=published_at,
                provider="google_news",
                is_direct_url=False,
            )
        )
        if len(items) >= limit:
            break
    return items


def _resolve_or_create_source(session: Session, publisher_name: str, publisher_domain: str, cache: dict[str, Source]) -> Source:
    name_clean = normalize_whitespace(publisher_name)[:115] or "Global Web News"
    name_key = name_clean.lower()
    if name_key in cache:
        return cache[name_key]

    # Match existing source by exact name (case-insensitive) or domain.
    existing = session.scalar(select(Source).where(func.lower(Source.name) == name_key))
    if existing is None and publisher_domain:
        for src in cache.values():
            if _domain_of(src.website_url) == publisher_domain:
                existing = src
                break
    if existing is None and publisher_domain:
        all_sources = list(session.scalars(select(Source)))
        for src in all_sources:
            if _domain_of(src.website_url) == publisher_domain:
                existing = src
                break
    if existing is not None:
        cache[name_key] = existing
        return existing

    slug = _slugify_publisher(name_clean)
    by_slug = session.scalar(select(Source).where(Source.slug == slug))
    if by_slug is not None:
        cache[name_key] = by_slug
        return by_slug

    website = f"https://{publisher_domain}" if publisher_domain else "https://news.google.com"
    source = Source(
        name=name_clean,
        slug=slug,
        website_url=website,
        feed_url=None,
        country="International",
        region="global",
        source_type="live_search",
        integration_type="live_search",
        enabled=False,
        status="active",
        notes="Discovered dynamically via NewsScope AI live global web news search.",
        last_successful_collection=datetime.now(timezone.utc),
    )
    try:
        with session.begin_nested():
            session.add(source)
            session.flush()
    except IntegrityError:
        source = session.scalar(select(Source).where(Source.slug == slug)) or session.scalar(
            select(Source).where(func.lower(Source.name) == name_key)
        )
        if source is None:
            raise
    cache[name_key] = source
    return source


def discover_live_articles(
    session: Session,
    query: str,
    *,
    force: bool = False,
    enrich: bool = True,
) -> dict[str, Any]:
    """Search global public news RSS feeds for ``query``, store, enrich and embed hits."""
    settings = get_settings()
    norm_q = normalize_whitespace(query).lower()
    if not norm_q or len(norm_q) < 2:
        return {"used": False, "added": 0, "enriched": 0, "sources": [], "note": None}

    if not settings.live_search_enabled:
        return {"used": False, "added": 0, "enriched": 0, "sources": [], "note": None}

    # Respect TTL cache so pagination/filter changes don't re-hit external feeds.
    now_ts = time.monotonic()
    if not force:
        with _CACHE_LOCK:
            cached = _QUERY_CACHE.get(norm_q)
            if cached and cached[0] > now_ts:
                return {**cached[1], "cached": True}

    timeout = settings.live_search_timeout_seconds
    ua = settings.collection_user_agent
    max_results = max(6, int(settings.live_search_max_results))

    # Query Bing News (direct URLs + rich summaries) and Google News (wide global coverage) concurrently.
    with ThreadPoolExecutor(max_workers=2) as pool:
        f_bing = pool.submit(_fetch_bing_news, query, timeout, ua, max_results)
        f_google = pool.submit(_fetch_google_news, query, timeout, ua, max_results)
        bing_items = f_bing.result()
        google_items = f_google.result()

    providers_used: list[str] = []
    if bing_items:
        providers_used.append("Bing News")
    if google_items:
        providers_used.append("Google News")

    # Prefer direct URLs from Bing first, then unique headlines from Google News.
    combined: list[DiscoveredItem] = []
    seen_canonical: set[str] = set()
    seen_titles: set[str] = set()
    for item in [*bing_items, *google_items]:
        t_key = title_hash(item.title)
        if item.canonical_url in seen_canonical or t_key in seen_titles:
            continue
        seen_canonical.add(item.canonical_url)
        seen_titles.add(t_key)
        combined.append(item)
        if len(combined) >= max_results:
            break

    source_cache: dict[str, Source] = {}
    new_articles: list[Article] = []
    direct_article_ids: list[int] = []
    now = datetime.now(timezone.utc)

    for item in combined:
        # Skip if exact URL already in DB.
        exists = session.scalar(select(Article.id).where(Article.canonical_url == item.canonical_url))
        if exists is not None:
            continue
        source = _resolve_or_create_source(session, item.publisher_name, item.publisher_domain, source_cache)
        category, tags = classify_article(item.title, item.summary)
        article = Article(
            title=item.title,
            summary=item.summary or None,
            content=None,
            source_id=source.id,
            url=item.url,
            canonical_url=item.canonical_url,
            author=None,
            category=category,
            language="en",
            tags=tags,
            thumbnail_url=None,
            published_at=item.published_at,
            collected_at=now,
            title_hash=title_hash(item.title),
            content_hash=content_hash(item.title, item.summary),
        )
        try:
            with session.begin_nested():
                session.add(article)
                session.flush()
            new_articles.append(article)
            if item.is_direct_url:
                direct_article_ids.append(article.id)
        except IntegrityError:
            continue
    if new_articles:
        session.commit()

    enriched_count = 0
    if enrich and settings.content_enrichment_enabled and direct_article_ids:
        enrich_limit = max(0, min(int(settings.live_search_enrich_limit), len(direct_article_ids)))
        if enrich_limit > 0:
            try:
                extractor = ArticleContentExtractor(
                    user_agent=settings.collection_user_agent,
                    timeout=8.0,
                    request_delay=0.3,
                    max_content_chars=settings.content_max_chars,
                    min_content_chars=settings.content_min_chars,
                )
                extraction = enrich_articles(
                    session,
                    article_ids=direct_article_ids[:enrich_limit],
                    limit=enrich_limit,
                    max_age_hours=0,
                    force=True,
                    extractor=extractor,
                    settings=settings,
                )
                enriched_count = int(extraction.get("extracted", 0))
            except Exception as exc:
                logger.debug("Live search content enrichment skipped for %r: %s", query, exc)
                session.rollback()

    # Embed all newly added articles so hybrid & semantic scoring work immediately.
    if new_articles:
        try:
            ids = [a.id for a in new_articles]
            fresh = list(session.scalars(select(Article).where(Article.id.in_(ids))))
            service = get_embedding_service()
            vectors = service.embed_texts([article_embedding_text(a) for a in fresh])
            for article, vec in zip(fresh, vectors):
                article.embedding = vec
            session.commit()
        except Exception as exc:
            logger.debug("Live search embedding failed for %r: %s", query, exc)
            session.rollback()

    note = None
    if new_articles:
        src_text = " & ".join(providers_used)
        note = (
            f"Fetched {len(new_articles)} fresh global article{'s' if len(new_articles) != 1 else ''} "
            f"from {src_text}"
            + (f" and extracted full text for {enriched_count}." if enriched_count else ".")
        )
    elif providers_used:
        note = f"Checked {', '.join(providers_used)} live; all matching stories are already indexed."

    result = {
        "used": True,
        "added": len(new_articles),
        "enriched": enriched_count,
        "sources": providers_used,
        "note": note,
        "cached": False,
    }
    with _CACHE_LOCK:
        if len(_QUERY_CACHE) >= _CACHE_MAX_SIZE:
            _QUERY_CACHE.pop(next(iter(_QUERY_CACHE)), None)
        _QUERY_CACHE[norm_q] = (now_ts + max(30, int(settings.live_search_cache_ttl_seconds)), result)
    return result
