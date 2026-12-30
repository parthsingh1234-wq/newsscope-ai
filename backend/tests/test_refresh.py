"""On-demand feed refresh endpoint tests (background sweep + cooldown)."""
from __future__ import annotations

import threading
import time
from datetime import datetime, timedelta, timezone

import pytest

from app.core.config import get_settings
from app.services import refresh as refresh_service


@pytest.fixture(autouse=True)
def _reset_refresh():
    refresh_service.reset_refresh_state()
    yield
    refresh_service.reset_refresh_state()


def _poll_status(client, wanted: set[str], timeout: float = 3.0) -> dict:
    deadline = time.time() + timeout
    status: dict = {}
    while time.time() < deadline:
        status = client.get("/feed/refresh/status").json()
        if status["status"] in wanted:
            return status
        time.sleep(0.01)
    raise AssertionError(f"refresh did not reach {wanted}; last status: {status}")


def test_root_advertises_refresh_endpoints(client):
    body = client.get("/").json()
    assert "/feed/refresh" in body["endpoints"]
    assert "/feed/refresh/status" in body["endpoints"]


def test_refresh_starts_background_collection_reports_completion_and_honours_cooldown(
    client, monkeypatch
):
    gate = threading.Event()
    calls: list[int] = []

    def fake_run():
        calls.append(1)
        gate.wait(3)
        return {
            "articles_inserted": 4,
            "articles_fetched": 10,
            "sources_checked": 25,
            "sources_succeeded": 22,
            "sources_failed": 3,
            "duration_seconds": 1.25,
        }

    monkeypatch.setattr(refresh_service, "_run_collection", fake_run)
    monkeypatch.setattr(refresh_service, "_latest_source_check", lambda: None)

    first = client.post("/feed/refresh")
    assert first.status_code == 200
    body = first.json()
    assert body["status"] == "started"
    assert body["running"] is True
    assert body["started_at"]

    # A second page reload while the sweep is running piggybacks on it.
    again = client.post("/feed/refresh").json()
    assert again["status"] == "running"
    assert again["running"] is True
    assert len(calls) == 1

    running = client.get("/feed/refresh/status").json()
    assert running["status"] == "running"

    gate.set()
    done = _poll_status(client, {"completed", "failed"})
    assert done["status"] == "completed"
    assert done["running"] is False
    assert done["articles_inserted"] == 4
    assert done["articles_fetched"] == 10
    assert done["sources_checked"] == 25
    assert done["sources_succeeded"] == 22
    assert done["sources_failed"] == 3
    assert done["last_refresh_at"]
    assert done["finished_at"]
    assert done["error"] is None
    assert done["cooldown_remaining_seconds"] > 0

    # Reloading again inside the cooldown window does not launch another sweep.
    fresh = client.post("/feed/refresh").json()
    assert fresh["status"] == "fresh"
    assert fresh["running"] is False
    assert fresh["articles_inserted"] == 4
    assert fresh["cooldown_remaining_seconds"] > 0
    assert len(calls) == 1


def test_refresh_failure_is_reported_and_also_respects_cooldown(client, monkeypatch):
    def failing_run():
        raise RuntimeError("feed backend exploded")

    monkeypatch.setattr(refresh_service, "_run_collection", failing_run)
    monkeypatch.setattr(refresh_service, "_latest_source_check", lambda: None)

    assert client.post("/feed/refresh").json()["status"] == "started"
    failed = _poll_status(client, {"completed", "failed"})
    assert failed["status"] == "failed"
    assert failed["running"] is False
    assert "feed backend exploded" in failed["error"]

    fresh = client.post("/feed/refresh").json()
    assert fresh["status"] == "fresh"
    assert fresh["error"] and "feed backend exploded" in fresh["error"]


def test_recent_database_collection_prevents_duplicate_sweep_on_reload(
    client, db, seeded_sources, monkeypatch
):
    now = datetime.now(timezone.utc)
    for source in seeded_sources[:4]:
        source.last_checked = now - timedelta(seconds=20)
        source.last_successful_collection = now - timedelta(seconds=20)
    db.commit()

    called: list[int] = []
    monkeypatch.setattr(
        refresh_service, "_run_collection", lambda: called.append(1) or {}
    )

    fresh = client.post("/feed/refresh").json()
    assert fresh["status"] == "fresh"
    assert fresh["running"] is False
    assert 0 < fresh["cooldown_remaining_seconds"] <= get_settings().refresh_cooldown_seconds
    assert fresh["last_refresh_at"]
    assert called == []

    status = client.get("/feed/refresh/status").json()
    assert status["status"] == "idle"
    assert status["cooldown_remaining_seconds"] > 0


def test_stale_database_collection_allows_a_new_sweep(
    client, db, seeded_sources, monkeypatch
):
    old = datetime.now(timezone.utc) - timedelta(minutes=30)
    for source in seeded_sources[:4]:
        source.last_checked = old
    db.commit()

    calls: list[int] = []

    def fake_run():
        calls.append(1)
        return {"articles_inserted": 1, "sources_checked": 25}

    monkeypatch.setattr(refresh_service, "_run_collection", fake_run)

    started = client.post("/feed/refresh").json()
    assert started["status"] == "started"
    done = _poll_status(client, {"completed", "failed"})
    assert done["status"] == "completed"
    assert done["articles_inserted"] == 1
    assert calls == [1]
