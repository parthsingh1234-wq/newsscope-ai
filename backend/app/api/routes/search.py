"""Search endpoint."""
from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_optional_user
from app.database.session import get_db
from app.models.models import User
from app.schemas.schemas import SearchModeLiteral, SearchResponse
from app.services.search import search_articles

router = APIRouter(tags=["search"])


@router.get("/search", response_model=SearchResponse)
def search(
    q: str = Query(..., min_length=1, max_length=300, description="Keywords or natural-language query"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    threshold: float | None = Query(None, ge=0.0, le=1.0),
    mode: SearchModeLiteral | None = Query(None),
    source_id: int | None = Query(None, ge=1),
    publisher: str | None = Query(None, max_length=120),
    category: str | None = Query(None, max_length=64),
    region: str | None = Query(None, pattern="^(global|india)$"),
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    include_duplicates: bool = True,
    with_content: bool = False,
    live: bool = True,
    force_live: bool = False,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
) -> SearchResponse:
    return search_articles(
        db,
        query=q,
        page=page,
        page_size=page_size,
        threshold=threshold,
        mode=mode or "hybrid",
        source_id=source_id,
        publisher=publisher,
        category=category,
        region=region,
        date_from=date_from,
        date_to=date_to,
        include_duplicates=include_duplicates,
        with_content=with_content,
        live=live,
        force_live=force_live,
        user_id=user.id if user else None,
    )
