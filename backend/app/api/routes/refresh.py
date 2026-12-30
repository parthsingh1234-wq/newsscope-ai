"""Public, cooldown-guarded endpoints that pull the latest articles on reload."""
from __future__ import annotations

from fastapi import APIRouter

from app.services.refresh import get_refresh_status, request_refresh

router = APIRouter(prefix="/feed", tags=["refresh"])


@router.post("/refresh")
def trigger_feed_refresh() -> dict:
    """Ask the backend to fetch the latest articles from every enabled feed.

    Returns immediately with ``status`` = ``started``, ``running`` or ``fresh``;
    poll ``GET /feed/refresh/status`` to know when a launched sweep has finished.
    """
    return request_refresh()


@router.get("/refresh/status")
def feed_refresh_status() -> dict:
    """Current state of the background refresh (idle/running/completed/failed)."""
    return get_refresh_status()
