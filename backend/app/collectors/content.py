"""Polite public article-page extraction for richer text and AI grounding.

Design rules:
- Only pages linked from collected publisher feeds are fetched.
- ``robots.txt`` is checked and respected; disallowed pages are never fetched.
- Requests identify the app, are rate-limited per host, have bounded timeouts
  and response sizes, and never bypass paywalls, logins or bot challenges.
- Failures (403, robots, timeouts, paywalls, too-short pages) are recorded
  honestly and the collector keeps the publisher-provided RSS summary.
- Extracted text is capped and stored for embeddings/AI grounding; the API
  exposes only a short attributed preview.

The pure extraction/validation helpers are independent of the network so they
can be unit-tested. ``enrich_articles`` orchestrates concurrent fetching without
holding a database transaction open during network I/O.
"""
from __future__ import annotations

import ipaddress
import logging
import re
import threading
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Callable
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx
import trafilatura
from bs4 import BeautifulSoup
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.collectors.registry import SOURCES
from app.core.config import Settings, get_settings
from app.models.models import Article, Source
from app.processing.text import is_safe_http_url, normalize_whitespace, tokenize

logger = logging.getLogger(__name__)

CONTENT_STATUSES = {
    "extracted",       # body text extracted politely from a linked public article page
    "feed_content",    # body text supplied by the publisher in its own RSS feed
    "robots_blocked",
    "http_error",
    "fetch_error",
    "unsupported_content",
    "no_content",
    "unsafe_url",
}

_REDIRECT_STATUSES = {301, 302, 303, 307, 308}
_PAYWALL_MARKERS = (
    "enable javascript",
    "subscribe to continue",
    "subscribe to read",
    "already a subscriber",
    "sign in to continue",
    "log in to continue",
    "verify you are human",
    "are you a robot",
    "captcha",
    "access denied",
)
_ROBOTS_TTL_SECONDS = 3600.0
_ROBOTS_FAILURE_TTL_SECONDS = 300.0
_MAX_REDIRECTS = 4


DEFAULT_CONTENT_MAX_CHARS = 60000


@dataclass
class ContentResult:
    status: str
    content: str | None = None
    error: str | None = None

    @property
    def ok(self) -> bool:
        return self.status == "extracted" and bool(self.content)


@dataclass
class _Download:
    kind: str = "fetch_error"  # ok | unsafe_url | http_error | fetch_error | unsupported_content | too_large
    status_code: int | None = None
    html: str | None = None
    error: str | None = None


@dataclass
class _RobotsPolicy:
    parser: RobotFileParser | None
    allow_all: bool
    reason: str | None
    expires_at: float


@dataclass
class _Snapshot:
    id: int
    url: str
    title: str
    summary: str


# ---------------------------------------------------------------------------
# Pure extraction helpers
# ---------------------------------------------------------------------------


def _normalize_lines(text: str) -> str:
    lines = [normalize_whitespace(line) for line in (text or "").replace("\r", "\n").split("\n")]
    return "\n\n".join(line for line in lines if line)


def _fallback_extract(html: str) -> str:
    """Readable-paragraph fallback when trafilatura cannot extract the page."""
    soup = BeautifulSoup(html or "", "html.parser")
    for tag in soup(
        ["script", "style", "noscript", "template", "nav", "header", "footer", "aside", "form", "button", "svg", "iframe"]
    ):
        tag.decompose()

    def paragraph_text(container: Any) -> list[str]:
        paragraphs = [
            normalize_whitespace(p.get_text(" ", strip=True)) for p in container.find_all("p")
        ]
        return [p for p in paragraphs if len(p) >= 40]

    best: list[str] = []
    best_len = 0
    for candidate in soup.find_all(["article", "main"]):
        paragraphs = paragraph_text(candidate)
        length = sum(len(p) for p in paragraphs)
        if length > best_len:
            best, best_len = paragraphs, length
    if not best:
        for candidate in soup.find_all(["div", "section"]):
            paragraphs = paragraph_text(candidate)
            length = sum(len(p) for p in paragraphs)
            if length > best_len:
                best, best_len = paragraphs, length
    if not best:
        best = paragraph_text(soup)
    if best:
        return "\n\n".join(best)
    remaining = normalize_whitespace(soup.get_text(" ", strip=True))
    return remaining if len(remaining) >= 80 else ""


def extract_article_text(html: str, url: str = "") -> str | None:
    """Extract the main article body as clean, paragraph-separated plain text."""
    if not html or not html.strip():
        return None
    primary = ""
    try:
        extracted = trafilatura.extract(
            html,
            url=url or None,
            output_format="txt",
            include_comments=False,
            include_tables=False,
            favor_recall=True,
        )
        primary = _normalize_lines(extracted or "")
    except Exception:  # pragma: no cover - defensive against parser bugs
        logger.debug("trafilatura extraction failed for %s", url, exc_info=True)
        primary = ""

    fallback = ""
    if len(primary) < 500:
        try:
            fallback = _fallback_extract(html)
        except Exception:  # pragma: no cover - defensive against parser bugs
            logger.debug("BeautifulSoup fallback extraction failed for %s", url, exc_info=True)
            fallback = ""
    if len(fallback) > len(primary):
        primary = fallback
    return primary or None


def validate_extracted_text(
    text: str | None,
    title: str,
    feed_summary: str = "",
    min_chars: int = 300,
) -> tuple[bool, str | None]:
    """Reject short, off-topic, boilerplate or paywall/challenge pages."""
    if not text or len(text.strip()) < min_chars:
        return False, "Extracted text was too short to be a full article"
    lowered = text.lower()
    if len(text) < 1500 and any(marker in lowered[:2500] for marker in _PAYWALL_MARKERS):
        return False, "Page appears to be a paywall or bot challenge; not used"

    title_tokens = {token for token in tokenize(title) if len(token) >= 4}
    if title_tokens:
        body_tokens = set(tokenize(text[:8000]))
        if not (title_tokens & body_tokens):
            return False, "Extracted page did not match the feed headline"

    summary = normalize_whitespace(feed_summary or "")
    if summary and len(text) < len(summary) + 80:
        return False, "Extracted page did not add content beyond the feed summary"
    return True, None


def cap_content_text(text: str, max_chars: int = DEFAULT_CONTENT_MAX_CHARS) -> str:
    """Cap stored article text at a paragraph/sentence/word boundary."""
    cleaned = _normalize_lines(text)
    if len(cleaned) <= max_chars:
        return cleaned
    cut = cleaned[:max_chars]
    paragraph_break = cut.rfind("\n\n")
    if paragraph_break >= max_chars * 0.65:
        return cut[:paragraph_break].rstrip()
    sentence_break = max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "))
    if sentence_break >= max_chars * 0.65:
        return cut[: sentence_break + 1].rstrip()
    word_break = cut.rfind(" ")
    if word_break > 0:
        cut = cut[:word_break]
    return cut.rstrip(" ,;:-")


# ---------------------------------------------------------------------------
# Network extraction
# ---------------------------------------------------------------------------


def _is_public_http_url(url: str | None) -> bool:
    """Allow public http(s) hosts only; block localhost/private literal IPs."""
    if not is_safe_http_url(url):
        return False
    try:
        parsed = urlparse(url or "")
    except ValueError:
        return False
    if parsed.username or parsed.password:
        return False
    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        return False
    if host in {"localhost", "localhost.localdomain"} or host.endswith((".local", ".internal")):
        return False
    try:
        address = ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        return True
    return address.is_global


class ArticleContentExtractor:
    """Thread-safe, polite page fetcher with robots.txt and per-host rate limits."""

    def __init__(
        self,
        user_agent: str,
        *,
        timeout: float = 25.0,
        request_delay: float = 1.0,
        max_response_bytes: int = 12_000_000,
        max_content_chars: int = DEFAULT_CONTENT_MAX_CHARS,
        min_content_chars: int = 300,
        robots_ttl_seconds: float = _ROBOTS_TTL_SECONDS,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.user_agent = user_agent
        self.timeout = max(1.0, float(timeout))
        self.request_delay = max(0.0, float(request_delay))
        self.max_response_bytes = max(50_000, int(max_response_bytes))
        self.max_content_chars = max(500, int(max_content_chars))
        self.min_content_chars = max(50, int(min_content_chars))
        self.robots_ttl_seconds = max(1.0, float(robots_ttl_seconds))
        self.transport = transport

        self._clock = time.monotonic
        self._sleep = time.sleep
        self._robots_lock = threading.Lock()
        self._robots_cache: dict[str, _RobotsPolicy] = {}
        self._robots_fetch_locks: dict[str, threading.Lock] = {}
        self._host_locks_guard = threading.Lock()
        self._host_locks: dict[str, threading.Lock] = {}
        self._host_next_allowed: dict[str, float] = {}
        self._host_delays: dict[str, float] = {}

    # -- politeness ---------------------------------------------------------

    def _wait_for_host(self, host: str) -> None:
        host = host.lower()
        with self._host_locks_guard:
            lock = self._host_locks.setdefault(host, threading.Lock())
        with lock:
            delay = self._host_delays.get(host, self.request_delay)
            now = self._clock()
            wait = self._host_next_allowed.get(host, 0.0) - now
            if wait > 0:
                self._sleep(wait)
            self._host_next_allowed[host] = self._clock() + max(0.0, delay)

    def _robots_policy(self, client: httpx.Client, scheme: str, netloc: str) -> _RobotsPolicy:
        origin = f"{scheme}://{netloc}".lower()
        now = self._clock()
        with self._robots_lock:
            cached = self._robots_cache.get(origin)
            if cached and cached.expires_at > now:
                return cached

        with self._host_locks_guard:
            fetch_lock = self._robots_fetch_locks.setdefault(origin, threading.Lock())
        with fetch_lock:
            now = self._clock()
            with self._robots_lock:
                cached = self._robots_cache.get(origin)
                if cached and cached.expires_at > now:
                    return cached

            robots_url = f"{origin}/robots.txt"
            self._wait_for_host(netloc)
            policy: _RobotsPolicy
            try:
                response = client.get(
                    robots_url,
                    headers={
                        "User-Agent": self.user_agent,
                        "Accept": "text/plain, */*;q=0.5",
                    },
                    follow_redirects=True,
                )
            except httpx.HTTPError as exc:
                policy = _RobotsPolicy(
                    parser=None,
                    allow_all=False,
                    reason=f"robots.txt could not be checked ({type(exc).__name__})",
                    expires_at=now + _ROBOTS_FAILURE_TTL_SECONDS,
                )
            else:
                status = response.status_code
                if status == 200:
                    parser = RobotFileParser()
                    parser.set_url(robots_url)
                    try:
                        parser.parse((response.text or "").splitlines())
                    except Exception:  # pragma: no cover - malformed robots.txt
                        policy = _RobotsPolicy(
                            parser=None,
                            allow_all=False,
                            reason="robots.txt could not be parsed",
                            expires_at=now + _ROBOTS_FAILURE_TTL_SECONDS,
                        )
                    else:
                        policy = _RobotsPolicy(
                            parser=parser,
                            allow_all=False,
                            reason=None,
                            expires_at=now + self.robots_ttl_seconds,
                        )
                        try:
                            crawl_delay = parser.crawl_delay(self.user_agent)
                        except Exception:
                            crawl_delay = None
                        if crawl_delay:
                            delay = max(self.request_delay, min(float(crawl_delay), 10.0))
                            with self._host_locks_guard:
                                self._host_delays[netloc] = delay
                                # The robots.txt fetch itself is a request to the host;
                                # keep the advertised gap before the next page fetch.
                                self._host_next_allowed[netloc] = max(
                                    self._host_next_allowed.get(netloc, 0.0),
                                    self._clock() + delay,
                                )
                elif 400 <= status < 500 and status not in {401, 403}:
                    # Standard robots behaviour: missing/4xx robots.txt means no restrictions.
                    policy = _RobotsPolicy(
                        parser=None,
                        allow_all=True,
                        reason=None,
                        expires_at=now + self.robots_ttl_seconds,
                    )
                else:
                    policy = _RobotsPolicy(
                        parser=None,
                        allow_all=False,
                        reason=f"robots.txt unavailable (HTTP {status})",
                        expires_at=now + _ROBOTS_FAILURE_TTL_SECONDS,
                    )
            with self._robots_lock:
                self._robots_cache[origin] = policy
            return policy

    def _robots_decision(self, client: httpx.Client, url: str) -> tuple[bool, str | None]:
        parsed = urlparse(url)
        policy = self._robots_policy(client, parsed.scheme, parsed.netloc)
        if policy.allow_all:
            return True, None
        if policy.parser is None:
            return False, policy.reason or "robots.txt disallows automated access"
        try:
            allowed = policy.parser.can_fetch(self.user_agent, url)
        except Exception:
            return False, "robots.txt could not be evaluated"
        if not allowed:
            return False, "robots.txt disallows this URL for NewsScopeAI"
        return True, None

    # -- fetching -----------------------------------------------------------

    def _download(self, client: httpx.Client, url: str) -> _Download:
        current = url
        host = ""
        for _ in range(_MAX_REDIRECTS + 1):
            if not _is_public_http_url(current):
                return _Download(kind="unsafe_url", error="URL is not a public http(s) address")
            parsed = urlparse(current)
            host = parsed.netloc.lower()
            self._wait_for_host(host)
            deadline = time.monotonic() + self.timeout
            try:
                with client.stream(
                    "GET",
                    current,
                    headers={
                        "User-Agent": self.user_agent,
                        "Accept": "text/html, application/xhtml+xml;q=0.9, */*;q=0.5",
                    },
                    follow_redirects=False,
                ) as response:
                    status = response.status_code
                    if status in _REDIRECT_STATUSES:
                        location = response.headers.get("location")
                        if not location:
                            return _Download(
                                status_code=status,
                                kind="http_error",
                                error=f"HTTP {status} redirect without Location header",
                            )
                        next_url = urljoin(current, location)
                        if not _is_public_http_url(next_url):
                            return _Download(
                                status_code=status,
                                kind="unsafe_url",
                                error="Redirect target is not a public http(s) address",
                            )
                        current = next_url
                        continue
                    if status != 200:
                        return _Download(
                            status_code=status, kind="http_error", error=f"HTTP {status}"
                        )
                    content_type = (response.headers.get("content-type") or "").lower()
                    if content_type and not (
                        "text/html" in content_type or "application/xhtml+xml" in content_type
                    ):
                        return _Download(
                            status_code=status,
                            kind="unsupported_content",
                            error=f"Unsupported content type: {content_type.split(';')[0][:60]}",
                        )
                    chunks = bytearray()
                    for chunk in response.iter_bytes():
                        chunks.extend(chunk)
                        if len(chunks) > self.max_response_bytes:
                            return _Download(
                                status_code=status,
                                kind="unsupported_content",
                                error="Article page exceeded the size limit",
                            )
                        if time.monotonic() > deadline:
                            return _Download(
                                status_code=status,
                                kind="fetch_error",
                                error="Article page took too long to download",
                            )
                    encoding = response.encoding or "utf-8"
                    try:
                        html = bytes(chunks).decode(encoding, errors="replace")
                    except LookupError:
                        html = bytes(chunks).decode("utf-8", errors="replace")
                    return _Download(kind="ok", status_code=status, html=html)
            except httpx.TimeoutException:
                return _Download(kind="fetch_error", error="Timed out fetching the article page")
            except httpx.HTTPError as exc:
                return _Download(kind="fetch_error", error=f"{type(exc).__name__}: {exc}")
        return _Download(kind="http_error", error="Too many redirects")

    def extract(self, url: str, title: str = "", feed_summary: str = "") -> ContentResult:
        """Fetch one public article page (if robots allows) and extract its body text."""
        url = (url or "").split("#", 1)[0].strip()
        if not _is_public_http_url(url):
            return ContentResult(status="unsafe_url", error="URL is not a public http(s) address")

        client_kwargs: dict[str, Any] = {
            "timeout": httpx.Timeout(self.timeout),
            "follow_redirects": False,
        }
        if self.transport is not None:
            client_kwargs["transport"] = self.transport
        with httpx.Client(**client_kwargs) as client:
            try:
                allowed, reason = self._robots_decision(client, url)
            except Exception as exc:  # pragma: no cover - defensive
                logger.debug("robots check failed for %s: %s", url, exc)
                return ContentResult(
                    status="robots_blocked", error=f"robots.txt could not be checked: {exc}"
                )
            if not allowed:
                return ContentResult(status="robots_blocked", error=reason)

            download = self._download(client, url)
            if download.kind != "ok" or not download.html:
                status = download.kind if download.kind in CONTENT_STATUSES else "fetch_error"
                return ContentResult(status=status, error=download.error or "Article page fetch failed")

        text = extract_article_text(download.html, url)
        valid, validation_error = validate_extracted_text(
            text, title, feed_summary, min_chars=self.min_content_chars
        )
        if not valid or not text:
            return ContentResult(status="no_content", error=validation_error or "No article text found")
        capped = cap_content_text(text, max_chars=self.max_content_chars)
        if len(capped) < self.min_content_chars:
            return ContentResult(status="no_content", error="Extracted text was too short after capping")
        return ContentResult(status="extracted", content=capped)


def build_content_extractor(settings: Settings | None = None) -> ArticleContentExtractor:
    s = settings or get_settings()
    return ArticleContentExtractor(
        user_agent=s.collection_user_agent,
        timeout=s.content_timeout_seconds,
        request_delay=s.content_request_delay_seconds,
        max_response_bytes=s.content_max_response_bytes,
        max_content_chars=s.content_max_chars,
        min_content_chars=s.content_min_chars,
    )


# ---------------------------------------------------------------------------
# Persistence / orchestration
# ---------------------------------------------------------------------------


def _select_candidates(
    session: Session,
    *,
    source_ids: list[int] | None,
    article_ids: list[int] | None,
    limit: int,
    max_age_hours: int,
    retry_failed_hours: float,
    force: bool,
    now: datetime,
) -> list[Article]:
    stmt = select(Article).options(selectinload(Article.source)).where(Article.content.is_(None))
    if article_ids:
        stmt = stmt.where(Article.id.in_(article_ids))
    elif source_ids:
        stmt = stmt.where(Article.source_id.in_(source_ids))

    if article_ids is None and max_age_hours and max_age_hours > 0:
        stmt = stmt.where(Article.published_at >= now - timedelta(hours=max_age_hours))
    if not article_ids and not force and retry_failed_hours and retry_failed_hours > 0:
        cutoff = now - timedelta(hours=retry_failed_hours)
        stmt = stmt.where(
            or_(Article.content_fetched_at.is_(None), Article.content_fetched_at <= cutoff)
        )
    return list(
        session.scalars(stmt.order_by(Article.published_at.desc(), Article.id.desc()).limit(limit))
    )


def enrich_articles(
    session: Session,
    *,
    source_ids: list[int] | None = None,
    source_slugs: list[str] | None = None,
    article_ids: list[int] | None = None,
    limit: int = 50,
    max_age_hours: int = 72,
    force: bool = False,
    extractor: ArticleContentExtractor | None = None,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Fetch public pages for stored articles missing extracted text.

    Failed attempts are timestamped and skipped for ``content_retry_failed_hours``
    unless ``force=True``. Returns counts, per-status counts, short error samples
    and the IDs of articles that gained text so the caller can re-embed them.
    """
    s = settings or get_settings()
    limit = max(0, int(limit))
    empty: dict[str, Any] = {
        "attempted": 0,
        "extracted": 0,
        "failed": 0,
        "status_counts": {},
        "errors": [],
        "extracted_article_ids": [],
    }
    if limit == 0:
        return empty

    if source_slugs and not source_ids:
        slugs = {slug.strip() for slug in source_slugs if slug.strip()}
        source_ids = list(session.scalars(select(Source.id).where(Source.slug.in_(slugs)))) if slugs else []

    now = datetime.now(timezone.utc)
    articles = _select_candidates(
        session,
        source_ids=source_ids,
        article_ids=article_ids,
        limit=limit,
        max_age_hours=max_age_hours,
        retry_failed_hours=s.content_retry_failed_hours,
        force=force,
        now=now,
    )
    if not articles:
        return empty

    snapshots = [
        _Snapshot(
            id=article.id,
            url=article.url,
            title=article.title,
            summary=article.summary or "",
        )
        for article in articles
    ]
    extractor = extractor or build_content_extractor(s)

    def run(snapshot: _Snapshot) -> ContentResult:
        try:
            return extractor.extract(snapshot.url, snapshot.title, snapshot.summary)
        except Exception as exc:  # defensive: one page must not break the batch
            return ContentResult(status="fetch_error", error=f"{type(exc).__name__}: {exc}")

    workers = max(1, min(int(getattr(s, "content_max_workers", 4) or 4), len(snapshots)))
    if workers == 1:
        results = [run(snapshot) for snapshot in snapshots]
    else:
        with ThreadPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(run, snapshots))

    finished_at = datetime.now(timezone.utc)
    status_counter: Counter[str] = Counter()
    extracted_ids: list[int] = []
    errors: list[dict[str, Any]] = []
    for article, result in zip(articles, results):
        status = result.status if result.status in CONTENT_STATUSES else "fetch_error"
        article.content_status = status
        article.content_fetched_at = finished_at
        if status == "extracted" and result.content:
            stored = cap_content_text(result.content, max_chars=s.content_max_chars)
            if stored:
                article.content = stored
                article.content_error = None
                extracted_ids.append(article.id)
            else:
                article.content = None
                article.content_status = "no_content"
                article.content_error = "Extracted text was empty after capping"
        else:
            article.content = None
            error_message = (result.error or "Extraction failed")[:500]
            article.content_error = error_message
            if len(errors) < 8:
                errors.append(
                    {
                        "article_id": article.id,
                        "source": article.source.name if article.source else None,
                        "status": status,
                        "error": error_message,
                    }
                )
        status_counter[status] += 1
    session.commit()

    extracted_count = len(extracted_ids)
    attempted = len(articles)
    logger.info(
        "Content enrichment: %s attempted, %s extracted, statuses=%s",
        attempted,
        extracted_count,
        dict(status_counter),
    )
    return {
        "attempted": attempted,
        "extracted": extracted_count,
        "failed": attempted - extracted_count,
        "status_counts": dict(status_counter),
        "errors": errors,
        "extracted_article_ids": extracted_ids,
    }


__all__ = [
    "CONTENT_STATUSES",
    "ArticleContentExtractor",
    "ContentResult",
    "build_content_extractor",
    "cap_content_text",
    "enrich_articles",
    "extract_article_text",
    "validate_extracted_text",
]
