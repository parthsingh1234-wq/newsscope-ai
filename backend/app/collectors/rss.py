"""RSS/Atom feed collector using feedparser + httpx."""
from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any

import feedparser
import httpx
from bs4 import BeautifulSoup

from app.processing.classifier import classify_article
from app.processing.text import (
    canonicalize_url,
    clean_summary,
    content_hash,
    is_safe_http_url,
    normalize_whitespace,
    parse_struct_time,
    title_hash,
)

logger = logging.getLogger(__name__)


class FeedFetchError(RuntimeError):
    def __init__(self, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass
class NormalizedEntry:
    title: str
    url: str
    canonical_url: str
    summary: str
    author: str | None
    category: str
    tags: list[str]
    language: str
    thumbnail_url: str | None
    published_at: datetime
    title_hash: str
    content_hash: str


@dataclass
class FeedFetchResult:
    source_slug: str
    ok: bool
    entries: list[dict[str, Any]] = field(default_factory=list)
    error: str | None = None
    http_status: int | None = None


def _extract_thumbnail(entry: Any, raw_summary: str = "") -> str | None:
    # media:content / media:thumbnail
    for key in ("media_content", "media_thumbnail"):
        media = entry.get(key) or []
        for item in media:
            if isinstance(item, dict):
                url = item.get("url")
                medium = (item.get("medium") or "").lower()
                mime = (item.get("type") or "").lower()
                if url and is_safe_http_url(url) and (medium in {"", "image"} or mime.startswith("image") or key == "media_thumbnail"):
                    return url
    for enclosure in entry.get("enclosures") or []:
        if isinstance(enclosure, dict):
            url = enclosure.get("href") or enclosure.get("url")
            mime = (enclosure.get("type") or "").lower()
            if url and is_safe_http_url(url) and (mime.startswith("image") or re.search(r"\.(jpe?g|png|webp|gif)(\?|$)", url, re.I)):
                return url
    for link in entry.get("links") or []:
        if isinstance(link, dict):
            if str(link.get("rel", "")).lower() == "enclosure" and str(link.get("type", "")).startswith("image"):
                href = link.get("href")
                if href and is_safe_http_url(href):
                    return href
    # First <img> inside the feed-provided summary HTML
    if raw_summary and "<img" in raw_summary.lower():
        try:
            soup = BeautifulSoup(raw_summary, "html.parser")
            for img in soup.find_all("img"):
                src = img.get("src") or img.get("data-src")
                if src and is_safe_http_url(src):
                    return src
        except Exception:
            pass
    return None


def _extract_author(entry: Any) -> str | None:
    author = entry.get("author") or entry.get("dc_creator")
    if not author:
        authors = entry.get("authors") or []
        if authors and isinstance(authors[0], dict):
            author = authors[0].get("name")
    if not author:
        return None
    cleaned = normalize_whitespace(str(author))
    cleaned = re.sub(r"^(By|BY)\s+", "", cleaned).strip(" ,;|-")
    return cleaned[:250] if cleaned else None


def normalize_entry(entry: Any, source_name: str = "") -> NormalizedEntry | None:
    """Normalize a feedparser entry into article fields. Returns None if unusable."""
    title = normalize_whitespace(str(entry.get("title") or ""))
    link = str(entry.get("link") or "").strip()
    if not title or len(title) < 5 or not is_safe_http_url(link):
        return None
    # Prefer https upgrade for CNN-style http-only feed links? Keep original URL exactly as published.
    canonical = canonicalize_url(link)
    raw_summary = str(entry.get("summary") or entry.get("description") or "")
    if not raw_summary:
        content = entry.get("content") or []
        if content and isinstance(content[0], dict):
            raw_summary = str(content[0].get("value") or "")
    summary = clean_summary(raw_summary, max_chars=480)
    published_at = (
        parse_struct_time(entry.get("published_parsed"))
        or parse_struct_time(entry.get("updated_parsed"))
        or datetime.now(timezone.utc)
    )
    category, tags = classify_article(title, summary)
    language = normalize_whitespace(str(entry.get("language") or "en")).lower()[:16] or "en"
    if language.startswith("en"):
        language = "en"
    return NormalizedEntry(
        title=title[:900],
        url=link,
        canonical_url=canonical,
        summary=summary,
        author=_extract_author(entry),
        category=category,
        tags=tags,
        language=language,
        thumbnail_url=_extract_thumbnail(entry, raw_summary),
        published_at=published_at,
        title_hash=title_hash(title),
        content_hash=content_hash(title, summary),
    )


def parse_feed_bytes(content: bytes, source_name: str = "", max_entries: int = 40) -> list[NormalizedEntry]:
    parsed = feedparser.parse(content)
    if not parsed.entries:
        if getattr(parsed, "bozo", False) and getattr(parsed, "bozo_exception", None):
            raise FeedFetchError(f"Feed parsing failed: {parsed.bozo_exception}")
        return []
    entries: list[NormalizedEntry] = []
    seen_canonical: set[str] = set()
    for entry in parsed.entries[: max_entries * 2]:
        normalized = normalize_entry(entry, source_name)
        if normalized is None:
            continue
        if normalized.canonical_url in seen_canonical:
            continue
        seen_canonical.add(normalized.canonical_url)
        entries.append(normalized)
        if len(entries) >= max_entries:
            break
    return entries


def fetch_feed(
    url: str,
    source_name: str,
    source_slug: str,
    timeout: float = 15.0,
    retries: int = 2,
    user_agent: str = "NewsScopeAI/1.0",
    max_entries: int = 40,
) -> FeedFetchResult:
    """Fetch and parse one feed with retries, timeout and polite headers."""
    headers = {
        "User-Agent": user_agent,
        "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5",
    }
    last_error: str | None = None
    last_status: int | None = None
    attempts = max(1, retries + 1)
    for attempt in range(attempts):
        try:
            with httpx.Client(timeout=httpx.Timeout(timeout), follow_redirects=True, headers=headers) as client:
                response = client.get(url)
            last_status = response.status_code
            if response.status_code == 200:
                entries = parse_feed_bytes(response.content, source_name, max_entries=max_entries)
                return FeedFetchResult(
                    source_slug=source_slug,
                    ok=True,
                    entries=[e.__dict__ for e in entries],
                    http_status=200,
                )
            last_error = f"HTTP {response.status_code}"
            if response.status_code == 429:
                retry_after = response.headers.get("Retry-After")
                wait = min(float(retry_after), 5.0) if retry_after and retry_after.isdigit() else min(2.0 ** attempt, 5.0)
                if attempt < attempts - 1:
                    time.sleep(wait)
                continue
            if response.status_code >= 500:
                if attempt < attempts - 1:
                    time.sleep(min(1.0 * (attempt + 1), 4.0))
                continue
            # Other 4xx are not retried
            break
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            last_error = f"{type(exc).__name__}: {exc}"
            if attempt < attempts - 1:
                time.sleep(min(1.0 * (attempt + 1), 4.0))
                continue
        except FeedFetchError as exc:
            last_error = str(exc)
            break
        except Exception as exc:  # defensive: never crash the whole collection run
            last_error = f"{type(exc).__name__}: {exc}"
            break
    return FeedFetchResult(source_slug=source_slug, ok=False, error=last_error or "Unknown error", http_status=last_status)
