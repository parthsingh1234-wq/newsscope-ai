"""News event clustering using embeddings + agglomerative clustering.

Pipeline:
1. Ensure recent articles have embeddings.
2. Group primary (non-syndicated) articles with average-linkage agglomerative
   clustering on cosine distance.
3. Split raw clusters by publication-time window, named-entity compatibility and
   centroid similarity to avoid merging unrelated events that merely share words.
4. Keep clusters that span at least two publishers; attach flagged syndicated
   copies to the event of their original article.
"""
from __future__ import annotations

import logging
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.models.models import Article, Event, EventArticle, utcnow
from app.processing.embeddings import cosine_similarity, cosine_similarity_matrix, get_embedding_service
from app.processing.entities import get_entity_extractor
from app.processing.summarizer import local_article_summary
from app.processing.text import clean_summary, ensure_utc, strip_html, tokenize

logger = logging.getLogger(__name__)


def _normalize_rows(matrix: np.ndarray) -> np.ndarray:
    matrix = np.atleast_2d(np.asarray(matrix, dtype=np.float32))
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    norms[norms == 0] = 1.0
    return matrix / norms


# High-frequency acronyms that carry little disambiguating power on their own.
# Two stories about different companies can both mention "AI" or "US" — that overlap
# must not be treated as evidence they describe the same event.
_GENERIC_CLUSTER_ENTITIES = {
    "ai", "us", "usa", "uk", "un", "eu", "uae", "pm", "cm", "ceo", "gdp", "ipo", "api",
    "it", "pc", "tv", "pdf", "gst", "upi", "new", "today", "annual", "update", "live",
}


def _article_tokens(article: Article) -> set[str]:
    return set(tokenize(f"{article.title} {strip_html(article.summary or '')[:600]}"))


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _article_entities(article: Article) -> set[str]:
    extractor = get_entity_extractor()
    text = f"{article.title}. {strip_html(article.summary or '')[:800]}"
    entities = {e.lower() for e in extractor.extract(text, limit=12)}
    distinctive = entities - _GENERIC_CLUSTER_ENTITIES
    return distinctive or entities


def _fit_agglomerative(vectors: np.ndarray, threshold: float) -> list[list[int]]:
    from sklearn.cluster import AgglomerativeClustering

    try:
        model = AgglomerativeClustering(
            n_clusters=None,
            metric="cosine",
            linkage="average",
            distance_threshold=threshold,
        )
    except TypeError:  # pragma: no cover - older scikit-learn
        model = AgglomerativeClustering(
            n_clusters=None,
            affinity="cosine",
            linkage="average",
            distance_threshold=threshold,
        )
    labels = model.fit_predict(vectors)
    clusters: dict[int, list[int]] = defaultdict(list)
    for idx, label in enumerate(labels):
        clusters[int(label)].append(idx)
    return list(clusters.values())


def rebuild_event_clusters(
    session: Session,
    window_days: int | None = None,
    threshold: float | None = None,
    time_window_hours: int | None = None,
    min_articles: int | None = None,
    min_publishers: int | None = None,
    anchor: datetime | None = None,
) -> dict[str, int]:
    settings = get_settings()
    window_days = window_days or settings.cluster_window_days
    threshold = threshold if threshold is not None else settings.cluster_distance_threshold
    time_window_hours = time_window_hours or settings.cluster_time_window_hours
    min_articles = min_articles or settings.cluster_min_articles
    min_publishers = min_publishers or settings.cluster_min_publishers

    # Remove previous clusters entirely; clustering is deterministic and cheap on free-tier data sizes.
    deleted_events = 0
    for event in list(session.scalars(select(Event))):
        session.delete(event)
        deleted_events += 1
    session.flush()

    anchor_dt = ensure_utc(anchor) if anchor else datetime.now(timezone.utc)
    cutoff = anchor_dt - timedelta(days=window_days)
    articles = list(
        session.scalars(
            select(Article)
            .options(selectinload(Article.source))
            .where(Article.published_at >= cutoff)
            .order_by(Article.published_at.asc(), Article.id.asc())
        )
    )
    stats = {
        "events_deleted": deleted_events,
        "events_created": 0,
        "articles_clustered": 0,
        "duplicates_attached": 0,
        "candidate_articles": len(articles),
    }
    if not articles:
        session.commit()
        return stats

    # Backfill missing embeddings in one batch.
    embedding_service = get_embedding_service()
    missing = [a for a in articles if not a.embedding]
    if missing:
        vectors = embedding_service.embed_texts(
            [f"{a.title}. {clean_summary(a.summary, 400)}" for a in missing]
        )
        for article, vector in zip(missing, vectors):
            article.embedding = vector
        session.flush()

    primary = [a for a in articles if a.duplicate_of_id is None]
    if len(primary) < min_articles:
        session.commit()
        return stats

    dims = {len(a.embedding) for a in primary}
    if len(dims) != 1:
        # Mixed embedding dimensions (e.g., model switched mid-database): re-embed uniformly.
        vectors = embedding_service.embed_texts(
            [f"{a.title}. {clean_summary(a.summary, 400)}" for a in primary]
        )
        for article, vector in zip(primary, vectors):
            article.embedding = vector
        session.flush()

    matrix = _normalize_rows(np.asarray([a.embedding for a in primary], dtype=np.float32))
    raw_clusters = _fit_agglomerative(matrix, threshold)

    entity_cache = {a.id: _article_entities(a) for a in primary}
    token_cache = {a.id: _article_tokens(a) for a in primary}
    article_by_id = {a.id: a for a in articles}
    # The lightweight hashing backend is lexical at heart; its 384-d space suffers hash
    # collisions that can push unrelated stories above the cosine threshold. Requiring a
    # small lexical overlap alongside the entity gate removes those false merges. With
    # real sentence-transformer embeddings we rely on semantics + entities only.
    lightweight_backend = getattr(embedding_service, "backend", "") == "lightweight_hashing"
    min_lexical_overlap = 0.07

    valid_groups: list[list[Article]] = []
    for member_indices in raw_clusters:
        if len(member_indices) < min_articles:
            continue
        members = sorted(
            (primary[i] for i in member_indices), key=lambda a: ensure_utc(a.published_at)
        )
        # Greedy validation split
        subgroups: list[dict] = []
        for article in members:
            vec = np.asarray(article.embedding, dtype=np.float32)
            ents = entity_cache.get(article.id, set())
            pub = ensure_utc(article.published_at)
            best_group = None
            best_sim = -1.0
            for group in subgroups:
                time_ok = any(
                    abs((pub - t).total_seconds()) <= time_window_hours * 3600 for t in group["times"]
                )
                if not time_ok:
                    continue
                group_ents: set[str] = group["entities"]
                if ents and group_ents and not (ents & group_ents):
                    continue
                if lightweight_backend:
                    article_tokens = token_cache.get(article.id, set())
                    best_overlap = max(
                        (_jaccard(article_tokens, token_cache.get(m.id, set())) for m in group["members"]),
                        default=0.0,
                    )
                    if best_overlap < min_lexical_overlap:
                        continue
                sim = cosine_similarity(vec, group["centroid"])
                if sim < threshold * 0.9:
                    continue
                if sim > best_sim:
                    best_sim = sim
                    best_group = group
            if best_group is None:
                subgroups.append(
                    {
                        "members": [article],
                        "times": [pub],
                        "entities": set(ents),
                        "centroid": vec.copy(),
                    }
                )
            else:
                best_group["members"].append(article)
                best_group["times"].append(pub)
                best_group["entities"] |= set(ents)
                best_group["centroid"] = _normalize_rows(
                    best_group["centroid"] + vec
                )[0]
        for group in subgroups:
            members_g = group["members"]
            publishers = {a.source_id for a in members_g}
            if len(members_g) >= min_articles and len(publishers) >= min_publishers:
                valid_groups.append(members_g)

    event_for_article: dict[int, Event] = {}
    event_publishers: dict[int, set[int]] = {}
    event_counts: dict[int, int] = defaultdict(int)
    event_context: dict[int, dict] = {}

    for members in valid_groups:
        vecs = _normalize_rows(np.asarray([a.embedding for a in members], dtype=np.float32))
        centroid = _normalize_rows(vecs.mean(axis=0, keepdims=True))[0]
        sims = cosine_similarity_matrix(vecs, centroid.reshape(1, -1)).ravel()
        representative = members[int(np.argmax(sims))]

        category_counts = Counter(a.category for a in members)
        category = category_counts.most_common(1)[0][0]
        description_parts: list[str] = []
        used_sources: set[int] = set()
        for article in sorted(
            members, key=lambda a: (-float(np.dot(a.embedding, centroid)), ensure_utc(a.published_at))
        ):
            if article.source_id in used_sources:
                continue
            used_sources.add(article.source_id)
            part = local_article_summary(article, max_sentences=1, max_chars=220)
            if part:
                description_parts.append(f"{article.source.name}: {part}")
            if len(description_parts) >= 3:
                break

        published = [ensure_utc(a.published_at) for a in members]
        event = Event(
            title=clean_summary(representative.title, max_chars=300) or representative.title,
            description=clean_summary(" · ".join(description_parts), max_chars=700) or None,
            category=category,
            first_reported_at=min(published),
            last_updated_at=max(published),
            article_count=len(members),
            publisher_count=len({a.source_id for a in members}),
        )
        session.add(event)
        session.flush()

        for article, sim in zip(members, sims):
            score = float(max(0.0, min(1.0, sim)))
            session.add(
                EventArticle(event_id=event.id, article_id=article.id, similarity_score=score)
            )
            event_for_article[article.id] = event
            event_publishers.setdefault(event.id, set()).add(article.source_id)
            event_counts[event.id] += 1
        event_context[event.id] = {"vectors": vecs, "article_ids": [a.id for a in members]}
        stats["events_created"] += 1
        stats["articles_clustered"] += len(members)

    # Attach flagged syndicated duplicates to the event of their original article.
    for article in articles:
        if article.duplicate_of_id is None:
            continue
        original_event = event_for_article.get(article.duplicate_of_id)
        if original_event is None:
            continue
        exists = session.scalar(
            select(EventArticle).where(
                EventArticle.event_id == original_event.id,
                EventArticle.article_id == article.id,
            )
        )
        if exists:
            continue
        ctx = event_context[original_event.id]
        centroid = _normalize_rows(ctx["vectors"].mean(axis=0, keepdims=True))[0]
        sim = cosine_similarity(article.embedding, centroid) if article.embedding else 0.5
        session.add(
            EventArticle(
                event_id=original_event.id,
                article_id=article.id,
                similarity_score=float(max(0.0, min(1.0, sim))),
            )
        )
        event_publishers[original_event.id].add(article.source_id)
        event_counts[original_event.id] += 1
        event_for_article[article.id] = original_event
        stats["duplicates_attached"] += 1

    for event_id, event in [(e.id, e) for e in session.scalars(select(Event))]:
        if event_id in event_counts:
            event.article_count = event_counts[event_id]
            event.publisher_count = len(event_publishers.get(event_id, set()))

    session.commit()
    logger.info("Event clustering complete: %s", stats)
    return stats
