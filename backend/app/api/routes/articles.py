"""Article listing, detail and article summary endpoints."""
from __future__ import annotations

import math
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.database.session import get_db
from app.models.models import Article, Source
from app.processing.entities import get_entity_extractor
from app.processing.summarizer import article_material, has_full_text, summarize_article_ai
from app.schemas.schemas import ArticleOut, PaginatedArticles
from app.services.search import _apply_filters

router = APIRouter(prefix="/articles", tags=["articles"])


@router.get("", response_model=PaginatedArticles)
def list_articles(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    source_id: int | None = Query(None, ge=1),
    publisher: str | None = Query(None, max_length=120),
    category: str | None = Query(None, max_length=64),
    region: str | None = Query(None, pattern="^(global|india)$"),
    q: str | None = Query(None, max_length=200),
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    include_duplicates: bool = True,
    sort: str = Query("latest", pattern="^(latest|oldest)$"),
    db: Session = Depends(get_db),
) -> PaginatedArticles:
    stmt = select(Article).options(selectinload(Article.source))
    stmt = _apply_filters(
        stmt, source_id, publisher, category, region, date_from, date_to, include_duplicates
    )
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Article.title.ilike(like),
                Article.summary.ilike(like),
                Article.content.ilike(like),
            )
        )
    order = Article.published_at.desc() if sort == "latest" else Article.published_at.asc()
    stmt = stmt.order_by(order, Article.id.desc())

    # Count with the same filters
    count_stmt = select(func.count()).select_from(stmt.order_by(None).subquery())
    total = int(db.scalar(count_stmt) or 0)
    items = list(db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)))
    pages = max(1, math.ceil(total / page_size)) if total else 0
    return PaginatedArticles(
        items=[ArticleOut.model_validate(a) for a in items],
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
    )


@router.get("/{article_id}", response_model=ArticleOut)
def get_article(article_id: int, db: Session = Depends(get_db)) -> Article:
    article = db.scalar(
        select(Article).options(selectinload(Article.source)).where(Article.id == article_id)
    )
    if not article:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found.")
    return article


@router.get("/{article_id}/summary")
def get_article_summary(article_id: int, db: Session = Depends(get_db)) -> dict:
    article = db.scalar(
        select(Article).options(selectinload(Article.source)).where(Article.id == article_id)
    )
    if not article:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Article not found.")
    summary_text, generated_by = summarize_article_ai(article)
    _, basis = article_material(article)
    entity_text = f"{article.title}. {article.summary or ''}. {(article.content or '')[:8000]}"
    entities = get_entity_extractor().extract(entity_text, limit=12)
    if basis == "extracted_article_text" and article.content_status == "feed_content":
        caveats = (
            "Generated from the headline and the article text supplied in this publisher's "
            "own RSS feed. Feed bodies can be truncated or differ from the published page — "
            "follow the original article link for full context."
        )
    elif basis == "extracted_article_text":
        caveats = (
            "Generated from the headline and publicly extracted text of this publisher's "
            "article page (robots.txt respected; no paywall or login bypassed). Extracted "
            "text is capped and may be incomplete — follow the original article link for "
            "full context."
        )
    elif basis == "publisher_summary":
        caveats = (
            "Generated from this publisher's headline and feed summary only; the full "
            "article page was not publicly available for extraction. Follow the original "
            "article link for full context."
        )
    else:
        caveats = (
            "Generated from this publisher's headline only; no summary or full article "
            "text was available. Follow the original article link for full context."
        )
    return {
        "article_id": article.id,
        "summary": summary_text,
        "generated_by": generated_by,
        "entities": entities,
        "content_basis": basis,
        "has_extracted_content": has_full_text(article),
        "content_status": article.content_status,
        "content_word_count": article.content_word_count,
        "content_excerpt": article.content_excerpt,
        "source_url": article.url,
        "publisher": article.source.name,
        "caveats": caveats,
    }
