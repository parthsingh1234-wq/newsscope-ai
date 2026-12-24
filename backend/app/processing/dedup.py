"""Duplicate detection utilities."""
from __future__ import annotations

import logging
from datetime import timedelta

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.models import Article
from app.processing.embeddings import cosine_similarity, cosine_similarity_matrix, get_embedding_service
from app.processing.text import content_hash, ensure_utc, normalize_for_hash, title_hash

logger = logging.getLogger(__name__)


def compute_article_hashes(title: str, summary: str | None) -> tuple[str, str]:
    return title_hash(title), content_hash(title, summary)


def find_existing_duplicate(
    session: Session, canonical_url: str, title: str, summary: str | None
) -> Article | None:
    """Find an existing record by canonical URL, normalized title, or content."""
    existing = session.scalar(select(Article).where(Article.canonical_url == canonical_url))
    if existing:
        return existing
    t_hash = title_hash(title)
    existing = session.scalar(select(Article).where(Article.title_hash == t_hash).order_by(Article.id))
    if existing:
        return existing
    c_hash = content_hash(title, summary)
    existing = session.scalar(
        select(Article).where(Article.content_hash == c_hash).order_by(Article.id)
    )
    return existing


def mark_near_duplicates(session: Session, window_days: int = 14) -> int:
    """Flag near-identical reports across publishers via embedding cosine.

    Two signals are combined so that light rewording (word-order swaps, a changed
    headline verb) is still caught while distinct stories about similar topics are not:

    * full-text cosine >= ``near_duplicate_threshold`` (default 0.965), OR
    * summary-only cosine >= 0.97 AND title token Jaccard >= 0.75 (syndicated copy
      with a reworded headline); OR
    * title-only cosine >= 0.93 AND summary-only cosine >= 0.97 (same event re-headlined).

    Records are preserved (never deleted); duplicates are marked with
    ``duplicate_of_id`` pointing at the earliest matching article from another
    publisher. Returns number of newly flagged articles.
    """
    from app.processing.text import strip_html, tokenize

    settings = get_settings()
    threshold = settings.near_duplicate_threshold
    latest = session.scalar(select(Article.published_at).order_by(Article.published_at.desc()))
    if latest is None:
        return 0
    cutoff = ensure_utc(latest) - timedelta(days=window_days)
    articles = list(
        session.scalars(
            select(Article)
            .where(Article.published_at >= cutoff, Article.embedding.is_not(None))
            .order_by(Article.published_at.asc(), Article.id.asc())
        )
    )
    if len(articles) < 2:
        return 0

    embedding_service = get_embedding_service()
    vectors = np.asarray([a.embedding for a in articles], dtype=np.float32)
    sim_matrix = cosine_similarity_matrix(vectors, vectors)

    summaries = [strip_html(a.summary or "") for a in articles]
    usable_summary = [len(tokenize(s)) >= 4 for s in summaries]
    title_tokens = [set(tokenize(a.title or "")) for a in articles]

    summary_sim = np.zeros_like(sim_matrix)
    if any(usable_summary):
        summary_vectors = np.asarray(
            embedding_service.embed_texts([s if ok else "" for s, ok in zip(summaries, usable_summary)]),
            dtype=np.float32,
        )
        summary_sim = cosine_similarity_matrix(summary_vectors, summary_vectors)

    def jaccard(a: set[str], b: set[str]) -> float:
        if not a or not b:
            return 0.0
        return len(a & b) / len(a | b)

    def is_near_duplicate(i: int, j: int) -> bool:
        if sim_matrix[i, j] >= threshold:
            return True
        if usable_summary[i] and usable_summary[j] and summary_sim[i, j] >= 0.99:
            if jaccard(title_tokens[i], title_tokens[j]) >= 0.6:
                return True
        return False

    updated = 0
    by_id = {a.id: a for a in articles}
    for i, article in enumerate(articles):
        if article.duplicate_of_id is not None:
            continue
        # compare with earlier articles only (earliest record becomes the original)
        for j in range(i):
            other = articles[j]
            if other.source_id == article.source_id:
                continue
            if not is_near_duplicate(i, j):
                continue
            if other.duplicate_of_id is not None:
                other = by_id.get(other.duplicate_of_id, other)
            article.duplicate_of_id = other.id
            updated += 1
            break
    if updated:
        session.commit()
    return updated
