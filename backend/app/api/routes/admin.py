"""Protected administrative endpoints for collection and reprocessing."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import require_admin
from app.collectors.service import collect_all, reprocess_articles
from app.database.session import get_db
from app.schemas.schemas import CollectRequest, ReprocessRequest

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.post("/collect")
def admin_collect(
    payload: CollectRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    slugs = payload.source_slugs if payload else None
    return collect_all(db, source_slugs=slugs)


@router.post("/reprocess")
def admin_reprocess(
    payload: ReprocessRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    payload = payload or ReprocessRequest()
    return reprocess_articles(
        db,
        recompute_embeddings=payload.recompute_embeddings,
        detect_duplicates=payload.detect_duplicates,
        rebuild_events=payload.rebuild_events,
        enrich_content=payload.enrich_content,
    )
