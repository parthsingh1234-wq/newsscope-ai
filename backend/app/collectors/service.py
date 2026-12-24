"""Collection orchestration: fetch feeds concurrently, persist with dedupe,
embed new articles, flag near-duplicates and rebuild event clusters."""
from __future__ import annotations

import logging
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.collectors.authorized_api import AuthorizedAPICollector, AuthorizedSourceUnavailableError
from app.collectors.registry import SOURCE_BY_SLUG, SourceConfig
from app.collectors.rss import FeedFetchResult, fetch_feed
from app.core.config import get_settings
from app.models.models import Article, Source
from app.processing.clustering import rebuild_event_clusters
from app.processing.dedup import find_existing_duplicate, mark_near_duplicates
from app.processing.embeddings import get_embedding_service
from app.processing.text import canonicalize_url, clean_summary

logger = logging.getLogger(__name__)


def _fetch_for_source(cfg: SourceConfig, settings: Any) -> FeedFetchResult:
    if cfg.integration_type == "authorized_api" or not cfg.feed_url:
        try:
            return AuthorizedAPICollector(cfg.slug).collect(timeout=settings.collection_timeout_seconds)
        except AuthorizedSourceUnavailableError as exc:
            return FeedFetchResult(source_slug=cfg.slug, ok=False, error=str(exc))
        except Exception as exc:  # pragma: no cover - defensive
            return FeedFetchResult(source_slug=cfg.slug, ok=False, error=f"{type(exc).__name__}: {exc}")
    return fetch_feed(
        url=cfg.feed_url,
        source_name=cfg.name,
        source_slug=cfg.slug,
        timeout=settings.collection_timeout_seconds,
        retries=settings.collection_retries,
        user_agent=settings.collection_user_agent,
        max_entries=settings.max_articles_per_feed,
    )


def store_feed_entries(
    session: Session, source: Source, entries: list[dict[str, Any]], now: datetime | None = None
) -> dict[str, int]:
    """Persist normalized feed entries with exact + syndication dedupe."""
    now = now or datetime.now(timezone.utc)
    inserted = 0
    skipped = 0
    for raw in entries:
        canonical_url = canonicalize_url(raw.get("url") or raw.get("canonical_url") or "")
        title = (raw.get("title") or "").strip()
        if not title or not canonical_url:
            skipped += 1
            continue
        summary = clean_summary(raw.get("summary"), max_chars=480)
        existing = find_existing_duplicate(session, canonical_url, title, summary)
        duplicate_of_id: int | None = None
        if existing is not None:
            # Exact URL or same publisher's identical title/content -> skip outright
            if existing.canonical_url == canonical_url or existing.source_id == source.id:
                skipped += 1
                continue
            # Different publisher with identical title/content -> keep publisher record, flag as syndicated copy
            duplicate_of_id = existing.id
        article = Article(
            title=title[:900],
            summary=summary or None,
            content=None,  # never store full scraped copyrighted text
            source_id=source.id,
            url=raw.get("url") or canonical_url,
            canonical_url=canonical_url,
            author=raw.get("author"),
            category=raw.get("category") or "General",
            language=raw.get("language") or "en",
            tags=raw.get("tags") or [],
            thumbnail_url=raw.get("thumbnail_url"),
            published_at=raw.get("published_at") or now,
            collected_at=now,
            title_hash=raw.get("title_hash"),
            content_hash=raw.get("content_hash"),
            duplicate_of_id=duplicate_of_id,
        )
        try:
            with session.begin_nested():
                session.add(article)
                session.flush()
            inserted += 1
        except IntegrityError:
            skipped += 1
            continue
    session.commit()
    return {"inserted": inserted, "skipped_duplicates": skipped}


def embed_missing_articles(session: Session, limit: int = 500) -> int:
    service = get_embedding_service()
    articles = list(
        session.scalars(
            select(Article)
            .where(Article.embedding.is_(None))
            .order_by(Article.published_at.desc())
            .limit(limit)
        )
    )
    if not articles:
        return 0
    texts = [f"{a.title}. {clean_summary(a.summary, 400)}" for a in articles]
    vectors = service.embed_texts(texts)
    for article, vector in zip(articles, vectors):
        article.embedding = vector
    session.commit()
    return len(articles)


def reprocess_articles(
    session: Session,
    recompute_embeddings: bool = True,
    detect_duplicates: bool = True,
    rebuild_events: bool = True,
) -> dict[str, Any]:
    stats: dict[str, Any] = {"embedding_backend": get_embedding_service().info()}
    if recompute_embeddings:
        service = get_embedding_service()
        articles = list(session.scalars(select(Article).order_by(Article.published_at.desc()).limit(2000)))
        if articles:
            vectors = service.embed_texts([f"{a.title}. {clean_summary(a.summary, 400)}" for a in articles])
            for article, vector in zip(articles, vectors):
                article.embedding = vector
            session.commit()
        stats["articles_embedded"] = len(articles)
    if detect_duplicates:
        stats["near_duplicates_flagged"] = mark_near_duplicates(session)
    if rebuild_events:
        stats["clustering"] = rebuild_event_clusters(session)
    return stats


def collect_all(session: Session, source_slugs: list[str] | None = None) -> dict[str, Any]:
    """Run a full collection cycle. Never raises for individual source failures."""
    settings = get_settings()
    started = datetime.now(timezone.utc)
    t0 = time.perf_counter()

    sources = list(
        session.scalars(select(Source).order_by(Source.id))
    )
    if not sources:
        from app.database.seed import seed_sources

        seed_sources(session)
        sources = list(session.scalars(select(Source).order_by(Source.id)))

    if source_slugs:
        slug_set = set(source_slugs)
        selected = [s for s in sources if s.slug in slug_set]
    else:
        selected = sources

    enabled_sources = [s for s in selected if s.enabled and s.feed_url and s.integration_type == "rss"]
    unavailable_sources = [s for s in selected if s not in enabled_sources]

    fetch_results: dict[int, FeedFetchResult] = {}
    if enabled_sources:
        max_workers = max(1, min(settings.collection_max_workers, len(enabled_sources)))
        with ThreadPoolExecutor(max_workers=max_workers) as pool:
            future_map = {}
            for source in enabled_sources:
                cfg = SOURCE_BY_SLUG.get(source.slug)
                if cfg is None:
                    cfg = SourceConfig(
                        name=source.name,
                        slug=source.slug,
                        website_url=source.website_url,
                        feed_url=source.feed_url,
                        country=source.country,
                        region=source.region,
                        integration_type=source.integration_type,
                    )
                future_map[pool.submit(_fetch_for_source, cfg, settings)] = source.id
            for future in as_completed(future_map):
                source_id = future_map[future]
                try:
                    fetch_results[source_id] = future.result()
                except Exception as exc:  # pragma: no cover - defensive
                    fetch_results[source_id] = FeedFetchResult(
                        source_slug=str(source_id), ok=False, error=f"{type(exc).__name__}: {exc}"
                    )

    channel_results: list[dict[str, Any]] = []
    total_fetched = total_inserted = total_skipped = sources_succeeded = sources_failed = 0
    now = datetime.now(timezone.utc)

    for source in enabled_sources:
        result = fetch_results.get(
            source.id, FeedFetchResult(source_slug=source.slug, ok=False, error="No fetch result")
        )
        source.last_checked = now
        if result.ok:
            stored = store_feed_entries(session, source, result.entries, now=now)
            source.status = "active"
            source.last_error = None
            source.last_successful_collection = now
            sources_succeeded += 1
            total_fetched += len(result.entries)
            total_inserted += stored["inserted"]
            total_skipped += stored["skipped_duplicates"]
            channel_results.append(
                {
                    "source": source.name,
                    "slug": source.slug,
                    "status": "active",
                    "http_status": result.http_status,
                    "articles_fetched": len(result.entries),
                    "articles_inserted": stored["inserted"],
                    "articles_skipped_duplicates": stored["skipped_duplicates"],
                    "error": None,
                }
            )
        else:
            source.status = "error" if result.http_status or "HTTP" in (result.error or "") else "unavailable"
            source.last_error = (result.error or "Unknown collection error")[:500]
            sources_failed += 1
            channel_results.append(
                {
                    "source": source.name,
                    "slug": source.slug,
                    "status": source.status,
                    "http_status": result.http_status,
                    "articles_fetched": 0,
                    "articles_inserted": 0,
                    "articles_skipped_duplicates": 0,
                    "error": source.last_error,
                }
            )
        session.commit()

    for source in unavailable_sources:
        channel_results.append(
            {
                "source": source.name,
                "slug": source.slug,
                "status": "unavailable" if not source.enabled else source.status,
                "http_status": None,
                "articles_fetched": 0,
                "articles_inserted": 0,
                "articles_skipped_duplicates": 0,
                "error": source.notes or source.last_error or "Source disabled or unavailable",
            }
        )

    stats: dict[str, Any] = {}
    try:
        stats["articles_embedded"] = embed_missing_articles(session)
        stats["near_duplicates_flagged"] = mark_near_duplicates(session)
        stats["clustering"] = rebuild_event_clusters(session)
    except Exception as exc:  # processing failure must not lose collected articles
        logger.exception("Post-collection processing failed")
        session.rollback()
        stats["processing_error"] = f"{type(exc).__name__}: {exc}"

    finished = datetime.now(timezone.utc)
    summary = {
        "started_at": started.isoformat(),
        "finished_at": finished.isoformat(),
        "duration_seconds": round(time.perf_counter() - t0, 2),
        "sources_checked": len(enabled_sources),
        "sources_succeeded": sources_succeeded,
        "sources_failed": sources_failed,
        "sources_unavailable": len(unavailable_sources),
        "articles_fetched": total_fetched,
        "articles_inserted": total_inserted,
        "articles_skipped_duplicates": total_skipped,
        "processing": stats,
        "channels": channel_results,
    }
    logger.info(
        "Collection finished: %s sources ok, %s failed, %s inserted, %s skipped",
        sources_succeeded,
        sources_failed,
        total_inserted,
        total_skipped,
    )
    return summary
