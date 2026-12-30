"""On-demand refresh: run the regular collection sweep in the background.

The web app calls ``POST /feed/refresh`` when it is opened or reloaded so the
first page view already asks for the latest articles instead of only showing
what was stored by the previous sweep. The endpoint is public, so it is
guarded by an in-process lock (only one refresh at a time) and a cooldown
derived from both in-memory state and the latest persisted source check time.
"""
from __future__ import annotations

import logging
import math
import threading
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select

from app.collectors.service import collect_all
from app.core.config import get_settings
from app.database.session import SessionLocal
from app.models.models import Source
from app.processing.text import ensure_utc

logger = logging.getLogger(__name__)

_STATE_LOCK = threading.Lock()
_STATE: dict[str, Any] = {
    "running": False,
    "started_at": None,
    "finished_at": None,
    "last_status": "idle",  # idle | running | completed | failed
    "last_error": None,
    "last_result": None,
}
_THREAD: threading.Thread | None = None


def _iso(value: datetime | None) -> str | None:
    return ensure_utc(value).isoformat() if value is not None else None


def _latest_source_check() -> datetime | None:
    """Most recent persisted collection timestamp, if the database is readable."""
    try:
        with SessionLocal() as db:
            value = db.scalar(select(func.max(Source.last_checked)))
    except Exception:  # pragma: no cover - defensive; DB outage is reported elsewhere
        logger.debug("Could not read latest source check time", exc_info=True)
        return None
    return ensure_utc(value) if value is not None else None


def _run_collection() -> dict[str, Any]:
    """Run one full collection sweep with its own database session."""
    with SessionLocal() as db:
        return collect_all(db)


def _cooldown_remaining(now: datetime, reference: datetime | None) -> int:
    if reference is None:
        return 0
    cooldown = max(0, int(get_settings().refresh_cooldown_seconds))
    elapsed = (now - ensure_utc(reference)).total_seconds()
    return max(0, int(math.ceil(cooldown - elapsed)))


def _snapshot_locked(now: datetime, last_attempt: datetime | None) -> dict[str, Any]:
    running = bool(_STATE["running"])
    result = _STATE["last_result"] or {}
    last_refresh_at = _STATE["finished_at"] or last_attempt
    return {
        "status": "running" if running else _STATE["last_status"],
        "running": running,
        "started_at": _iso(_STATE["started_at"]),
        "finished_at": _iso(_STATE["finished_at"]),
        "last_refresh_at": _iso(last_refresh_at),
        "cooldown_remaining_seconds": _cooldown_remaining(now, last_attempt),
        "articles_inserted": result.get("articles_inserted"),
        "articles_fetched": result.get("articles_fetched"),
        "sources_checked": result.get("sources_checked"),
        "sources_succeeded": result.get("sources_succeeded"),
        "sources_failed": result.get("sources_failed"),
        "duration_seconds": result.get("duration_seconds"),
        "error": _STATE["last_error"],
    }


def _memory_latest_locked() -> datetime | None:
    values = [value for value in (_STATE["started_at"], _STATE["finished_at"]) if value is not None]
    return max(values) if values else None


def _refresh_worker() -> None:
    global _THREAD
    try:
        result = _run_collection()
        summary = {
            "articles_inserted": int(result.get("articles_inserted") or 0),
            "articles_fetched": int(result.get("articles_fetched") or 0),
            "sources_checked": int(result.get("sources_checked") or 0),
            "sources_succeeded": int(result.get("sources_succeeded") or 0),
            "sources_failed": int(result.get("sources_failed") or 0),
            "duration_seconds": result.get("duration_seconds"),
        }
        with _STATE_LOCK:
            _STATE.update(
                running=False,
                finished_at=datetime.now(timezone.utc),
                last_status="completed",
                last_error=None,
                last_result=summary,
            )
            _THREAD = None
    except Exception as exc:  # pragma: no cover - defensive; reported to the client
        logger.exception("Background feed refresh failed")
        with _STATE_LOCK:
            _STATE.update(
                running=False,
                finished_at=datetime.now(timezone.utc),
                last_status="failed",
                last_error=f"{type(exc).__name__}: {exc}"[:300],
                last_result=None,
            )
            _THREAD = None


def request_refresh() -> dict[str, Any]:
    """Start a background collection sweep unless one is running or recent.

    Returns a status payload. ``status`` is one of:
    ``started`` (a new sweep was launched), ``running`` (one is in flight),
    ``fresh`` (a sweep ran within the cooldown window).
    """
    global _THREAD
    now = datetime.now(timezone.utc)
    db_latest = _latest_source_check()
    with _STATE_LOCK:
        if _STATE["running"]:
            return _snapshot_locked(now, _STATE["started_at"] or db_latest)

        memory_latest = _memory_latest_locked()
        candidates = [value for value in (memory_latest, db_latest) if value is not None]
        last_attempt = max(candidates) if candidates else None
        cooldown = max(0, int(get_settings().refresh_cooldown_seconds))
        if last_attempt is not None and cooldown > 0:
            elapsed = (now - last_attempt).total_seconds()
            if elapsed < cooldown:
                payload = _snapshot_locked(now, last_attempt)
                payload["status"] = "fresh"
                payload["running"] = False
                return payload

        _STATE.update(
            running=True,
            started_at=now,
            finished_at=None,
            last_status="running",
            last_error=None,
            last_result=None,
        )
        _THREAD = threading.Thread(target=_refresh_worker, name="newsscope-refresh", daemon=True)
        _THREAD.start()
        payload = _snapshot_locked(now, now)
        payload["status"] = "started"
        return payload


def get_refresh_status() -> dict[str, Any]:
    """Return the current/last refresh state without starting any work."""
    now = datetime.now(timezone.utc)
    db_latest = _latest_source_check()
    with _STATE_LOCK:
        memory_latest = _memory_latest_locked()
        candidates = [value for value in (memory_latest, db_latest) if value is not None]
        last_attempt = max(candidates) if candidates else None
        if _STATE["running"]:
            return _snapshot_locked(now, _STATE["started_at"] or last_attempt)
        return _snapshot_locked(now, last_attempt)


def wait_for_refresh(timeout: float = 5.0) -> bool:
    """Wait for an in-flight background refresh to finish (used by tests)."""
    thread = _THREAD
    if thread is None:
        return True
    thread.join(timeout=timeout)
    return not thread.is_alive()


def reset_refresh_state(wait: bool = True, timeout: float = 5.0) -> None:
    """Clear in-memory refresh state (used by tests and local tooling)."""
    global _THREAD
    if wait:
        wait_for_refresh(timeout=timeout)
    with _STATE_LOCK:
        if _STATE["running"]:
            return
        _STATE.update(
            running=False,
            started_at=None,
            finished_at=None,
            last_status="idle",
            last_error=None,
            last_result=None,
        )
        _THREAD = None
