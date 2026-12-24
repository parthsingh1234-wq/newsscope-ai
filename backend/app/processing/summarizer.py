"""AI-powered / local-extractive summarization with source citations."""
from __future__ import annotations

import logging
from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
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
    "facts from allegations. When publishers disagree, say so explicitly. Refer to "
    "publishers by name and include the numbered source citations like [1], [2] for "
    "every factual sentence. Keep the summary under 170 words in plain text."
)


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
    prompt = (
        f"Publisher: {article.source.name}\nTitle: {article.title}\n"
        f"Published: {format_dt(article.published_at)}\n"
        f"Publisher summary: {clean_summary(article.summary, 1200) or '(none)'}\n\n"
        "Summarize this single article in at most 2 sentences (max 55 words), strictly "
        "using the text above. Do not add facts."
    )
    try:
        text = generate_text(SYSTEM_PROMPT, prompt, max_tokens=180)
        settings = get_settings()
        return text, f"ai:{settings.ai_provider}:{settings.ai_model}"
    except AIProviderError as exc:
        logger.warning("AI article summary failed, using local fallback: %s", exc)
        return fallback, "local_extractive"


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
    if use_ai and ai_is_configured() and articles:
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
            "If any details conflict, state that explicitly and cite the relevant numbers. "
            "End with a one-line note on what is not confirmed."
        )
        try:
            settings = get_settings()
            overview = generate_text(SYSTEM_PROMPT, prompt, max_tokens=420)
            generated_by = f"ai:{settings.ai_provider}:{settings.ai_model}"
        except AIProviderError as exc:
            logger.warning("AI event summary failed, using local fallback: %s", exc)
            overview = local_overview
            generated_by = "local_extractive"

    return EventSummaryOut(
        event_id=event.id,
        generated_by=generated_by,
        overview=overview,
        key_developments=local_devs,
        entities=entities,
        caveats=SUMMARY_CAVEAT,
        sources=sources,
    )
