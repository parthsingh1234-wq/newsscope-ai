"""Hybrid keyword + semantic search with relevance scoring and filters."""
from __future__ import annotations

import logging
import math
import time
from datetime import datetime, timezone

import numpy as np
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.models.models import Article, SearchHistory, Source
from app.processing.embeddings import cosine_similarity, get_embedding_service
from app.processing.text import ensure_utc, normalize_whitespace, strip_html, tokenize
from app.schemas.schemas import ArticleOut, SearchResponse, SearchResult

logger = logging.getLogger(__name__)


def normalize_query(query: str) -> str:
    cleaned = normalize_whitespace(strip_html(query or ""))
    cleaned = "".join(ch for ch in cleaned if ch.isprintable())
    return cleaned[:300]


def keyword_match(query: str, article: Article) -> tuple[float, list[str]]:
    """Return (normalized keyword score 0..1, matched terms)."""
    query_tokens = list(dict.fromkeys(tokenize(query)))
    if not query_tokens:
        return 0.0, []
    title_lower = (article.title or "").lower()
    summary_lower = strip_html(article.summary or "").lower()
    title_tokens = set(tokenize(title_lower))
    summary_tokens = set(tokenize(summary_lower))

    raw = 0.0
    matched: list[str] = []
    for term in query_tokens:
        if term in title_tokens:
            raw += 2.0
            matched.append(term)
        elif term in summary_tokens:
            raw += 1.0
            matched.append(term)
    max_raw = 2.0 * len(query_tokens)
    score = raw / max_raw if max_raw else 0.0

    query_lower = normalize_whitespace(query.lower())
    if len(query_tokens) > 1 and len(query_lower) >= 6:
        if query_lower in title_lower:
            score = min(1.0, score + 0.25)
        elif query_lower in summary_lower:
            score = min(1.0, score + 0.1)
    return round(min(1.0, score), 4), matched


def _apply_filters(stmt, source_id, publisher, category, region, date_from, date_to, include_duplicates):
    if source_id:
        stmt = stmt.where(Article.source_id == source_id)
    if publisher:
        stmt = stmt.join(Source, Article.source_id == Source.id).where(
            func.lower(Source.name) == publisher.strip().lower()
        )
    if category:
        stmt = stmt.where(func.lower(Article.category) == category.strip().lower())
    if region:
        if not publisher:
            stmt = stmt.join(Source, Article.source_id == Source.id)
        stmt = stmt.where(func.lower(Source.region) == region.strip().lower())
    if date_from:
        stmt = stmt.where(Article.published_at >= ensure_utc(date_from))
    if date_to:
        stmt = stmt.where(Article.published_at <= ensure_utc(date_to))
    if not include_duplicates:
        stmt = stmt.where(Article.duplicate_of_id.is_(None))
    return stmt


def search_articles(
    session: Session,
    query: str,
    page: int = 1,
    page_size: int = 20,
    threshold: float | None = None,
    mode: str = "hybrid",
    source_id: int | None = None,
    publisher: str | None = None,
    category: str | None = None,
    region: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    include_duplicates: bool = True,
    user_id: int | None = None,
) -> SearchResponse:
    settings = get_settings()
    t0 = time.perf_counter()
    normalized = normalize_query(query)
    if threshold is None:
        threshold = settings.search_default_threshold
    threshold = float(max(0.0, min(1.0, threshold)))
    mode = (mode or settings.search_default_mode).lower()
    if mode not in {"hybrid", "keyword", "semantic"}:
        mode = "hybrid"

    fallback_used = False
    semantic_available = True
    query_vector: list[float] | None = None
    if mode in {"hybrid", "semantic"}:
        try:
            query_vector = get_embedding_service().embed_text(normalized)
        except Exception:
            logger.exception("Query embedding failed; falling back to keyword search")
            semantic_available = False
            fallback_used = True
            query_vector = None

    effective_mode = mode
    if query_vector is None and mode in {"hybrid", "semantic"}:
        effective_mode = "keyword"

    stmt = (
        select(Article)
        .options(selectinload(Article.source))
        .where(
            or_(
                Article.title.ilike(f"%{normalized}%"),
                Article.summary.ilike(f"%{normalized}%"),
                Article.embedding.is_not(None),
            )
        )
    )
    stmt = _apply_filters(
        stmt, source_id, publisher, category, region, date_from, date_to, include_duplicates
    )
    stmt = stmt.order_by(Article.published_at.desc(), Article.id.desc()).limit(
        settings.search_max_candidates
    )

    # For keyword-only mode, push down a coarse SQL keyword predicate on tokens.
    if effective_mode == "keyword":
        terms = tokenize(normalized)[:6] or [normalized]
        clauses = []
        for term in terms:
            clauses.append(Article.title.ilike(f"%{term}%"))
            clauses.append(Article.summary.ilike(f"%{term}%"))
        stmt = stmt.where(or_(*clauses))

    candidates = list(session.scalars(stmt))
    if query_vector is not None:
        query_norm = np.asarray(query_vector, dtype=np.float32)
        q_norm_val = float(np.linalg.norm(query_norm)) or 1.0
        query_norm = query_norm / q_norm_val
    else:
        query_norm = None

    scored: list[tuple[float, SearchResult]] = []
    for article in candidates:
        kw_score, matched = keyword_match(normalized, article)
        sem_score = 0.0
        if query_norm is not None and article.embedding:
            try:
                emb = np.asarray(article.embedding, dtype=np.float32)
                if emb.shape == query_norm.shape:
                    denom = float(np.linalg.norm(emb)) or 1.0
                    sem_score = max(0.0, min(1.0, float(np.dot(query_norm, emb) / denom)))
            except Exception:
                sem_score = 0.0

        if effective_mode == "keyword":
            relevance = kw_score
            passes = kw_score > 0
        elif effective_mode == "semantic":
            relevance = sem_score
            passes = sem_score >= threshold and kw_score > 0 or sem_score >= max(threshold, 0.2)
        else:
            relevance = 0.6 * sem_score + 0.4 * kw_score
            passes = relevance >= threshold and (
                kw_score > 0 or sem_score >= max(threshold, 0.25)
            )
        if not passes:
            continue
        base = ArticleOut.model_validate(article)
        result = SearchResult(
            **base.model_dump(),
            relevance_score=round(float(relevance), 4),
            keyword_score=round(float(kw_score), 4),
            semantic_score=round(float(sem_score), 4),
            matched_terms=matched,
        )
        scored.append((relevance, result))

    scored.sort(
        key=lambda pair: (
            -pair[0],
            -ensure_utc(pair[1].published_at).timestamp(),
        )
    )
    total = len(scored)
    pages = max(1, math.ceil(total / page_size)) if total else 0
    start = (page - 1) * page_size
    page_items = [item for _, item in scored[start : start + page_size]]

    # Record search history (never let logging failure break search).
    if normalized:
        try:
            session.add(SearchHistory(user_id=user_id, query=normalized[:500], searched_at=datetime.now(timezone.utc)))
            session.commit()
        except Exception:
            session.rollback()

    took_ms = round((time.perf_counter() - t0) * 1000, 2)
    return SearchResponse(
        query=query.strip(),
        normalized_query=normalized,
        total=total,
        page=page,
        page_size=page_size,
        pages=pages,
        mode=effective_mode,
        semantic_available=semantic_available,
        fallback_used=fallback_used,
        threshold=threshold,
        took_ms=took_ms,
        results=page_items,
    )
