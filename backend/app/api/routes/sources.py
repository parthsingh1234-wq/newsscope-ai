"""Publisher / source endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.models import Source
from app.schemas.schemas import SourceOut, SourceStatusResponse
from app.services.analytics import get_source_status

router = APIRouter(prefix="/sources", tags=["sources"])


@router.get("", response_model=list[SourceOut])
def list_sources(
    region: str | None = Query(None, pattern="^(global|india)$"),
    enabled: bool | None = Query(None),
    include_discovered: bool = Query(False),
    db: Session = Depends(get_db),
) -> list[Source]:
    stmt = select(Source).order_by(Source.region.desc(), Source.name.asc())
    if not include_discovered:
        stmt = stmt.where(Source.integration_type != "live_search")
    if region:
        stmt = stmt.where(Source.region == region)
    if enabled is not None:
        stmt = stmt.where(Source.enabled == enabled)
    return list(db.scalars(stmt))


@router.get("/status", response_model=SourceStatusResponse)
def source_status(db: Session = Depends(get_db)) -> SourceStatusResponse:
    return get_source_status(db)
