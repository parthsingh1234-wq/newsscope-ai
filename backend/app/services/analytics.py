"""Dashboard analytics and source status aggregation."""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.models import Article, Event, Source
from app.processing.entities import get_entity_extractor
from app.processing.text import ensure_utc, strip_html
from app.schemas.schemas import (
    AnalyticsResponse,
    SourceStatusItem,
    SourceStatusResponse,
)


def latest_collection_timestamp(session: Session) -> datetime | None:
    latest_article_collected = session.scalar(select(func.max(Article.collected_at)))
    latest_source_collected = session.scalar(select(func.max(Source.last_successful_collection)))
    values = [ensure_utc(v) for v in (latest_article_collected, latest_source_collected) if v is not None]
    return max(values) if values else None


def get_analytics(session: Session) -> AnalyticsResponse:
    now = datetime.now(timezone.utc)
    total_articles = int(session.scalar(select(func.count(Article.id))) or 0)
    articles_with_content = int(
        session.scalar(
            select(func.count(Article.id)).where(
                Article.content.is_not(None), func.length(Article.content) > 0
            )
        )
        or 0
    )
    articles_last_24h = int(
        session.scalar(
            select(func.count(Article.id)).where(
                Article.published_at >= now - timedelta(hours=24)
            )
        )
        or 0
    )
    total_events = int(session.scalar(select(func.count(Event.id))) or 0)
    curated_filter = Source.integration_type != "live_search"
    total_sources = int(session.scalar(select(func.count(Source.id)).where(curated_filter)) or 0)
    active_sources = int(
        session.scalar(select(func.count(Source.id)).where(curated_filter, Source.status == "active")) or 0
    )
    unavailable_sources = int(
        session.scalar(
            select(func.count(Source.id)).where(curated_filter, Source.status.in_(["unavailable", "error"]))
        )
        or 0
    )

    by_source_rows = session.execute(
        select(Source.id, Source.name, Source.region, Source.country, func.count(Article.id))
        .outerjoin(Article, Article.source_id == Source.id)
        .where(curated_filter)
        .group_by(Source.id, Source.name, Source.region, Source.country)
        .order_by(func.count(Article.id).desc())
    ).all()
    by_source = [
        {
            "source_id": row[0],
            "name": row[1],
            "region": row[2],
            "country": row[3],
            "count": int(row[4]),
        }
        for row in by_source_rows
    ]

    by_category_rows = session.execute(
        select(Article.category, func.count(Article.id))
        .group_by(Article.category)
        .order_by(func.count(Article.id).desc())
    ).all()
    by_category = [{"category": row[0] or "General", "count": int(row[1])} for row in by_category_rows]

    # Daily timeline for the last 7 days (portable across SQLite/Postgres)
    timeline_start = (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
    published_rows = session.execute(
        select(Article.published_at).where(Article.published_at >= timeline_start)
    ).all()
    counts: Counter[str] = Counter()
    for (published_at,) in published_rows:
        if published_at is None:
            continue
        day = ensure_utc(published_at).strftime("%Y-%m-%d")
        counts[day] += 1
    timeline: list[dict[str, Any]] = []
    for offset in range(6, -1, -1):
        day = (now - timedelta(days=offset)).strftime("%Y-%m-%d")
        timeline.append({"date": day, "count": counts.get(day, 0)})

    # Only transfer the slices used for entity extraction; selecting full Article
    # objects pulled every stored article body again and made /analytics slow
    # against a remote database.
    recent_rows = session.execute(
        select(
            Article.title,
            func.substr(Article.summary, 1, 800),
            func.substr(Article.content, 1, 1600),
        )
        .where(Article.duplicate_of_id.is_(None))
        .order_by(Article.published_at.desc())
        .limit(150)
    ).all()
    extractor = get_entity_extractor()
    entity_counter: Counter[str] = Counter()
    for title, summary, content in recent_rows:
        text = (
            f"{title}. {strip_html(summary or '')[:400]}. "
            f"{strip_html(content or '')[:800]}"
        )
        for entity in set(extractor.extract(text, limit=8)):
            entity_counter[entity] += 1
    top_entities = [
        {"entity": name, "count": count} for name, count in entity_counter.most_common(12)
    ]

    latest_published_at = session.scalar(select(func.max(Article.published_at)))
    return AnalyticsResponse(
        total_articles=total_articles,
        articles_last_24h=articles_last_24h,
        total_events=total_events,
        total_sources=total_sources,
        active_sources=active_sources,
        unavailable_sources=unavailable_sources,
        by_source=by_source,
        by_category=by_category,
        timeline=timeline,
        latest_collected_at=latest_collection_timestamp(session),
        latest_published_at=ensure_utc(latest_published_at) if latest_published_at else None,
        articles_with_content=articles_with_content,
        top_entities=top_entities,
    )


def get_source_status(session: Session) -> SourceStatusResponse:
    rows = session.execute(
        select(Source, func.count(Article.id))
        .outerjoin(Article, Article.source_id == Source.id)
        .where(Source.integration_type != "live_search")
        .group_by(Source.id)
        .order_by(Source.region.desc(), Source.name.asc())
    ).all()
    items: list[SourceStatusItem] = []
    for source, count in rows:
        item = SourceStatusItem.model_validate(source)
        item.article_count = int(count)
        items.append(item)
    summary = {
        "total": len(items),
        "active": sum(1 for i in items if i.status == "active"),
        "unavailable": sum(1 for i in items if i.status == "unavailable" or not i.enabled),
        "error": sum(1 for i in items if i.status == "error"),
        "unknown": sum(1 for i in items if i.status == "unknown"),
    }
    return SourceStatusResponse(
        sources=items,
        summary=summary,
        latest_collection_at=latest_collection_timestamp(session),
    )
