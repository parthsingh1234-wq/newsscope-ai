"""Event cluster endpoints and coverage comparison."""
from __future__ import annotations

import math

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.database.session import get_db
from app.models.models import Article, Event, EventArticle
from app.processing.comparison import analyze_event_coverage
from app.processing.summarizer import generate_event_summary, load_event_articles
from app.schemas.schemas import (
    ArticleOut,
    ComparisonOut,
    EventDetailOut,
    EventListResponse,
    EventOut,
)

router = APIRouter(prefix="/events", tags=["events"])


@router.get("", response_model=EventListResponse)
def list_events(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    category: str | None = Query(None, max_length=64),
    q: str | None = Query(None, max_length=200),
    min_publishers: int = Query(1, ge=1, le=50),
    sort: str = Query("latest", pattern="^(latest|publishers|articles)$"),
    db: Session = Depends(get_db),
) -> EventListResponse:
    stmt = select(Event)
    if category:
        stmt = stmt.where(func.lower(Event.category) == category.strip().lower())
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(Event.title.ilike(like) | Event.description.ilike(like))
    stmt = stmt.where(Event.publisher_count >= min_publishers)
    if sort == "publishers":
        stmt = stmt.order_by(Event.publisher_count.desc(), Event.last_updated_at.desc())
    elif sort == "articles":
        stmt = stmt.order_by(Event.article_count.desc(), Event.last_updated_at.desc())
    else:
        stmt = stmt.order_by(Event.last_updated_at.desc(), Event.id.desc())

    total = int(db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0)
    items = list(db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)))
    pages = max(1, math.ceil(total / page_size)) if total else 0
    return EventListResponse(
        items=[EventOut.model_validate(e) for e in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/{event_id}", response_model=EventDetailOut)
def get_event(event_id: int, db: Session = Depends(get_db)) -> EventDetailOut:
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    links = load_event_articles(db, event_id)
    articles = [ArticleOut.model_validate(article) for _, article in links]
    summary = generate_event_summary(db, event)
    return EventDetailOut(
        **EventOut.model_validate(event).model_dump(),
        articles=articles,
        summary=summary,
        entities=summary.entities,
    )


@router.get("/{event_id}/comparison", response_model=ComparisonOut)
def compare_event(event_id: int, db: Session = Depends(get_db)) -> ComparisonOut:
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found.")
    return analyze_event_coverage(db, event)
