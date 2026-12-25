"""AI-powered / local-extractive summarization with source citations."""
from __future__ import annotations

import hashlib
import logging
import threading
import time
from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings, get_settings
from app.models.models import Article, Event, EventArticle
from app.processing.entities import get_entity_extractor
from app.processing.text import clean_summary, ensure_utc, format_dt, split_sentences, strip_html, tokenize
from app.schemas.schemas import EventSummaryOut, KeyDevelopment, SummarySource
from app.services.ai_provider import AIProviderError, ai_is_configured, generate_text

logger = logging.getLogger(__name__)

SUMMARY_CAVEAT = (
    "Automatically generated from collected headlines and publisher-provided summaries. "
    "It may be incomplete or reflect reporting delays. Single-source claims are not "
    "independently verified and conflicting reports are possible — follow the linked "
    "sources before drawing conclusions."
)

SYSTEM_PROMPT = (
    "You are a careful news analysis assistant for NewsScope AI. Summarize ONLY the "
    "provided source snippets. Never invent facts, numbers, names or quotes. Preserve "
    "uncertainty (use words like 'reportedly' when sources do). Distinguish confirmed "
    "facts from allegations. When publishers disagree, say so explicitly and attribute "
    "each version to its publisher; never present a disputed figure as confirmed. Refer "
    "to publishers by name and include numbered source citations like [1], [2] for "
    "every factual sentence. Keep the summary under 110 words in plain text."
)

# In-process caches keep local LLM summaries (which can take tens of seconds on CPU)
# from being regenerated on every page view. Keys include the source text and the
# provider/model configuration, so new articles or a config change invalidate them.
# Disabled under pytest so tests always exercise the live code path.
_CACHE_SCHEMA_VERSION = "v4"
_CACHE_MAX_ENTRIES = 128
_AI_CACHE_TTL_SECONDS = 3600.0
_AI_FAILURE_CACHE_TTL_SECONDS = 120.0
_CACHE_LOCK = threading.Lock()
_EVENT_CACHE: dict[str, tuple[float, EventSummaryOut]] = {}
_ARTICLE_CACHE: dict[str, tuple[float, tuple[str, str]]] = {}


def clear_ai_caches() -> None:
    with _CACHE_LOCK:
        _EVENT_CACHE.clear()
        _ARTICLE_CACHE.clear()


def _cache_enabled() -> bool:
    return get_settings().environment.lower() not in {"test", "testing"}


def _cache_get(cache: dict, key: str):
    if not _cache_enabled():
        return None
    now = time.time()
    with _CACHE_LOCK:
        entry = cache.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if expires_at <= now:
            cache.pop(key, None)
            return None
        return value


def _cache_set(cache: dict, key: str, value, ttl_seconds: float) -> None:
    if not _cache_enabled():
        return
    with _CACHE_LOCK:
        if key not in cache and len(cache) >= _CACHE_MAX_ENTRIES:
            cache.pop(next(iter(cache)), None)
        cache[key] = (time.time() + ttl_seconds, value)


def _provider_fingerprint(settings: Settings) -> str:
    return (
        f"{_CACHE_SCHEMA_VERSION}|{settings.ai_provider.lower()}|{settings.ai_model}|"
        f"{(settings.ai_base_url or '').rstrip('/')}"
    )


def _event_cache_key(event: Event, articles: list[Article], settings: Settings) -> str:
    digest = hashlib.sha256()
    digest.update(_provider_fingerprint(settings).encode("utf-8"))
    digest.update(f"|event:{event.id}|{event.title}".encode("utf-8"))
    for article in sorted(articles, key=lambda a: a.id):
        digest.update(
            (
                f"|{article.id}|{article.source.name}|{format_dt(article.published_at)}|"
                f"{article.title}|{clean_summary(article.summary, 400)}"
            ).encode("utf-8")
        )
    return digest.hexdigest()


def _article_cache_key(article: Article, settings: Settings) -> str:
    digest = hashlib.sha256()
    digest.update(_provider_fingerprint(settings).encode("utf-8"))
    digest.update(
        (
            f"|article:{article.id}|{format_dt(article.published_at)}|{article.title}|"
            f"{clean_summary(article.summary, 1200)}"
        ).encode("utf-8")
    )
    return digest.hexdigest()


def load_event_articles(session: Session, event_id: int) -> list[tuple[EventArticle, Article]]:
    links = list(
        session.scalars(
            select(EventArticle)
            .options(selectinload(EventArticle.article).selectinload(Article.source))
            .where(EventArticle.event_id == event_id)
        )
    )
    links = [l for l in links if l.article is not None]
    links.sort(key=lambda l: ensure_utc(l.article.published_at))
    return [(l, l.article) for l in links]


def local_article_summary(article: Article, max_sentences: int = 2, max_chars: int = 360) -> str:
    sentences = split_sentences(article.summary)
    if sentences:
        text = " ".join(sentences[:max_sentences])
        return clean_summary(text, max_chars=max_chars)
    snippet = clean_summary(article.summary, max_chars=max_chars)
    return snippet or article.title


def summarize_article_ai(article: Article) -> tuple[str, str]:
    """Return (summary, generated_by). Falls back to extractive summary on any error."""
    fallback = local_article_summary(article)
    if not ai_is_configured():
        return fallback, "local_extractive"
    snippet = clean_summary(article.summary, 1200)
    if not snippet:
        # Nothing beyond the headline was provided by the feed; an LLM has no text
        # to ground a brief in, so keep the deterministic local fallback.
        return fallback, "local_extractive"
    settings = get_settings()
    cache_key = _article_cache_key(article, settings)
    cached = _cache_get(_ARTICLE_CACHE, cache_key)
    if cached is not None:
        return cached
    prompt = (
        f"Publisher: {article.source.name}\nTitle: {article.title}\n"
        f"Published: {format_dt(article.published_at)}\n"
        f"Publisher summary: {snippet}\n\n"
        "Summarize this single article in at most 2 sentences (max 55 words), strictly "
        "using the text above. Do not add facts."
    )
    try:
        # Generous limit: reasoning-capable cloud models (e.g. Nemotron Super VL)
        # spend part of max_tokens on hidden reasoning before writing the answer.
        text = generate_text(SYSTEM_PROMPT, prompt, max_tokens=700)
        result = (text, f"ai:{settings.ai_provider}:{settings.ai_model}")
    except AIProviderError as exc:
        logger.warning("AI article summary failed, using local fallback: %s", exc)
        result = (fallback, "local_extractive")
    ttl = _AI_CACHE_TTL_SECONDS if result[1] != "local_extractive" else _AI_FAILURE_CACHE_TTL_SECONDS
    _cache_set(_ARTICLE_CACHE, cache_key, result, ttl)
    return result


def _dedupe_developments(items: list[KeyDevelopment]) -> list[KeyDevelopment]:
    seen: set[str] = set()
    result: list[KeyDevelopment] = []
    for item in items:
        norm = " ".join(tokenize(item.text)[:8])
        if not norm or norm in seen:
            continue
        seen.add(norm)
        result.append(item)
    return result


def local_event_summary(articles: list[Article]) -> tuple[str, list[KeyDevelopment], list[str]]:
    publishers = {a.source_id for a in articles}
    ordered = sorted(articles, key=lambda a: ensure_utc(a.published_at))
    first = ordered[0].published_at
    last = ordered[-1].published_at

    combined_text = " ".join(f"{a.title} {strip_html(a.summary or '')}" for a in ordered)
    entities = get_entity_extractor().extract(combined_text, limit=10)

    # Key developments: prefer distinct publishers, pick a representative sentence per publisher.
    developments: list[KeyDevelopment] = []
    by_publisher: dict[int, list[Article]] = {}
    for article in ordered:
        by_publisher.setdefault(article.source_id, []).append(article)
    # Round-robin across publishers so coverage is balanced
    queues = list(by_publisher.values())
    idx = 0
    while any(queues) and len(developments) < 6 and idx < 30:
        for queue in queues:
            if not queue:
                continue
            article = queue.pop(0)
            sentences = split_sentences(article.summary)
            text = sentences[0] if sentences else local_article_summary(article, max_sentences=1)
            text = clean_summary(text, max_chars=240) or article.title
            developments.append(
                KeyDevelopment(
                    text=text,
                    publisher=article.source.name,
                    article_id=article.id,
                    url=article.url,
                    published_at=article.published_at,
                )
            )
            if len(developments) >= 6:
                break
        idx += 1
    developments = _dedupe_developments(developments)[:5]

    dates = (
        f"{format_dt(first)} to {format_dt(last)}"
        if format_dt(first) != format_dt(last)
        else format_dt(first)
    )
    entity_phrase = f" Key entities include {', '.join(entities[:5])}." if entities else ""
    overview = (
        f"{len(articles)} collected articles from {len(publishers)} publisher"
        f"{'s' if len(publishers) != 1 else ''} reported on this event between {dates}."
        f"{entity_phrase} The points below are drawn from publisher-provided summaries; "
        "see the cited sources for full context."
    )
    return overview, developments, entities


def generate_event_summary(session: Session, event: Event, use_ai: bool = True) -> EventSummaryOut:
    links = load_event_articles(session, event.id)
    articles = [article for _, article in links]

    local_overview, local_devs, entities = local_event_summary(articles)

    sources = [
        SummarySource(
            article_id=a.id,
            title=a.title,
            publisher=a.source.name,
            url=a.url,
            published_at=a.published_at,
        )
        for a in sorted(articles, key=lambda a: ensure_utc(a.published_at))
    ]

    generated_by = "local_extractive"
    overview = local_overview
    cache_key = None
    cache_ttl = _AI_FAILURE_CACHE_TTL_SECONDS
    if use_ai and ai_is_configured() and articles:
        settings = get_settings()
        cache_key = _event_cache_key(event, articles, settings)
        cached = _cache_get(_EVENT_CACHE, cache_key)
        if cached is not None:
            return cached.model_copy(deep=True)
        summary_by_id = {x.id: x.summary for x in articles}
        numbered = []
        for i, a in enumerate(sources, start=1):
            numbered.append(
                f"[{i}] {a.publisher} | {format_dt(a.published_at)} | {a.title} | "
                f"{clean_summary(summary_by_id.get(a.article_id), 400) or '(no summary)'}"
            )
        prompt = (
            "Event: "
            + event.title
            + "\n\nSources:\n"
            + "\n".join(numbered)
            + "\n\nWrite a balanced summary of how these publishers report the event. "
            "Compare the numbers reported by each source. If any details conflict, list "
            "each publisher's figure with its citation instead of choosing one as "
            "confirmed. End with a one-line note on what is not confirmed."
        )
        try:
            overview = generate_text(SYSTEM_PROMPT, prompt, max_tokens=900)
            generated_by = f"ai:{settings.ai_provider}:{settings.ai_model}"
            cache_ttl = _AI_CACHE_TTL_SECONDS
        except AIProviderError as exc:
            logger.warning("AI event summary failed, using local fallback: %s", exc)
            overview = local_overview
            generated_by = "local_extractive"

    result = EventSummaryOut(
        event_id=event.id,
        generated_by=generated_by,
        overview=overview,
        key_developments=local_devs,
        entities=entities,
        caveats=SUMMARY_CAVEAT,
        sources=sources,
    )
    if cache_key:
        _cache_set(_EVENT_CACHE, cache_key, result.model_copy(deep=True), cache_ttl)
    return result
