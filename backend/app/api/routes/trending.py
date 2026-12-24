"""Trending topics endpoint."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.processing.trending import get_trending
from app.schemas.schemas import TrendingResponse

router = APIRouter(tags=["trending"])


@router.get("/trending", response_model=TrendingResponse)
def trending(
    window_hours: int | None = Query(None, ge=1, le=168),
    limit: int = Query(12, ge=1, le=30),
    db: Session = Depends(get_db),
) -> TrendingResponse:
    return get_trending(db, window_hours=window_hours, limit=limit)
