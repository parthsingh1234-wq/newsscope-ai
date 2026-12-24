"""Seed the sources table from the verified publisher registry."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.collectors.registry import SOURCES
from app.models.models import Source


def seed_sources(session: Session) -> dict[str, int]:
    created = 0
    updated = 0
    for cfg in SOURCES:
        source = session.scalar(select(Source).where(Source.slug == cfg.slug))
        if source is None:
            source = Source(
                name=cfg.name,
                slug=cfg.slug,
                website_url=cfg.website_url,
                feed_url=cfg.feed_url,
                country=cfg.country,
                region=cfg.region,
                source_type=cfg.integration_type,
                integration_type=cfg.integration_type,
                enabled=cfg.enabled,
                status=cfg.initial_status,
                notes=cfg.notes,
            )
            session.add(source)
            created += 1
        else:
            # Refresh static metadata but preserve runtime collection state.
            source.name = cfg.name
            source.website_url = cfg.website_url
            source.feed_url = cfg.feed_url
            source.country = cfg.country
            source.region = cfg.region
            source.source_type = cfg.integration_type
            source.integration_type = cfg.integration_type
            source.enabled = cfg.enabled
            source.notes = cfg.notes
            if not cfg.enabled and source.status in {"unknown", "pending"}:
                source.status = cfg.initial_status
            updated += 1
    session.commit()
    return {"created": created, "updated": updated}
