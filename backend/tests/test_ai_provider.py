"""Tests for the configurable AI provider (Ollama local/cloud and error handling)."""
from __future__ import annotations

from types import SimpleNamespace

import pytest

from app.services import ai_provider
from app.services.ai_provider import (
    AIProviderError,
    ai_is_configured,
    ai_status,
    generate_text,
    reset_ai_status,
)


@pytest.fixture(autouse=True)
def _clean_status():
    reset_ai_status()
    yield
    reset_ai_status()


def _settings(**overrides):
    values = {
        "ai_provider": "ollama",
        "ai_api_key": "",
        "ai_model": "llama3.1:8b",
        "ai_base_url": "http://127.0.0.1:11434/v1",
        "ai_timeout_seconds": 5.0,
    }
    values.update(overrides)
    return SimpleNamespace(**values)


class FakeResponse:
    def __init__(self, status_code: int, payload: dict):
        self.status_code = status_code
        self._payload = payload
        self.text = str(payload)

    def json(self):
        return self._payload


class FakeClient:
    calls: list[dict] = []
    response: FakeResponse

    def __init__(self, timeout=None):
        self.timeout = timeout

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def post(self, url, headers=None, json=None, params=None):
        FakeClient.calls.append(
            {"url": url, "headers": headers or {}, "json": json, "params": params}
        )
        return FakeClient.response


def test_ollama_local_is_free_and_uses_openai_compatible_endpoint(monkeypatch):
    monkeypatch.setattr(ai_provider, "get_settings", lambda: _settings(ai_api_key=""))
    FakeClient.calls = []
    FakeClient.response = FakeResponse(
        200, {"choices": [{"message": {"content": "  OK  "}}]}
    )
    monkeypatch.setattr(ai_provider.httpx, "Client", FakeClient)

    assert ai_is_configured() is True
    status = ai_status()
    assert status["mode"] == "local_llm"
    assert status["local"] is True
    assert status["model"] == "llama3.1:8b"
    assert "api_key" not in status

    text = generate_text("system", "user", max_tokens=40)
    assert text == "OK"
    call = FakeClient.calls[0]
    assert call["url"] == "http://127.0.0.1:11434/v1/chat/completions"
    # Local Ollama ignores the bearer token, but the client requires a non-empty value.
    assert call["headers"]["Authorization"] == "Bearer ollama"
    assert call["json"]["model"] == "llama3.1:8b"
    assert call["json"]["max_tokens"] == 40
    assert ai_status()["last_success_at"] is not None
    assert ai_status()["last_error"] is None


def test_ollama_cloud_402_surfaces_provider_message_without_leaking_key(monkeypatch):
    secret = "super-secret-cloud-key"
    monkeypatch.setattr(
        ai_provider,
        "get_settings",
        lambda: _settings(
            ai_api_key=secret,
            ai_model="gpt-oss:120b",
            ai_base_url="https://ollama.com/v1",
        ),
    )
    FakeClient.calls = []
    FakeClient.response = FakeResponse(
        402,
        {
            "error": {
                "message": "Add usage credits or subscribe and save up to 66%: https://ollama.com/plans",
                "type": "api_error",
            }
        },
    )
    monkeypatch.setattr(ai_provider.httpx, "Client", FakeClient)

    assert ai_is_configured() is True
    status = ai_status()
    assert status["mode"] == "remote_ai"
    assert status["local"] is False

    with pytest.raises(AIProviderError) as excinfo:
        generate_text("system", "user")
    message = str(excinfo.value)
    assert "HTTP 402" in message
    assert "Add usage credits or subscribe" in message
    assert secret not in message

    after = ai_status()
    assert "HTTP 402" in after["last_error"]
    assert secret not in after["last_error"]
    assert after["last_error_at"] is not None
    assert after["last_success_at"] is None


def test_ollama_cloud_requires_key_but_local_default_base_url_does_not(monkeypatch):
    monkeypatch.setattr(
        ai_provider,
        "get_settings",
        lambda: _settings(
            ai_api_key="", ai_base_url="https://ollama.com/v1"
        ),
    )
    assert ai_is_configured() is False
    assert ai_status()["mode"] == "local_extractive_fallback"

    # "ollama" with the generic OpenAI default URL is treated as local Ollama.
    monkeypatch.setattr(
        ai_provider,
        "get_settings",
        lambda: _settings(
            ai_api_key="", ai_base_url="https://api.openai.com/v1"
        ),
    )
    assert ai_is_configured() is True
    assert ai_status()["local"] is True


def test_openrouter_defaults_to_cloud_endpoint_and_flags_truncated_responses(monkeypatch):
    secret = "sk-or-v1-test-key"
    monkeypatch.setattr(
        ai_provider,
        "get_settings",
        lambda: _settings(
            ai_provider="openrouter",
            ai_api_key=secret,
            ai_model="nvidia/nemotron-3.5-super-vl:free",
            ai_base_url="",
        ),
    )
    FakeClient.calls = []
    FakeClient.response = FakeResponse(
        200,
        {
            "choices": [
                {
                    "finish_reason": "stop",
                    "message": {"content": "Summary [1]", "reasoning": "hidden"},
                }
            ]
        },
    )
    monkeypatch.setattr(ai_provider.httpx, "Client", FakeClient)

    status = ai_status()
    assert status["configured"] is True
    assert status["provider"] == "openrouter"
    assert status["mode"] == "remote_ai"
    assert status["local"] is False
    assert status["model"] == "nvidia/nemotron-3.5-super-vl:free"

    assert generate_text("system", "user", max_tokens=900) == "Summary [1]"
    call = FakeClient.calls[0]
    assert call["url"] == "https://openrouter.ai/api/v1/chat/completions"
    assert call["headers"]["Authorization"] == f"Bearer {secret}"
    assert call["headers"]["X-Title"] == "NewsScope AI"
    assert call["json"]["model"] == "nvidia/nemotron-3.5-super-vl:free"
    assert call["json"]["max_tokens"] == 900
    assert call["json"]["reasoning"] == {"enabled": False}

    # A response cut off by the token limit (e.g. reasoning used up max_tokens)
    # must raise so the caller falls back instead of showing a partial summary.
    FakeClient.response = FakeResponse(
        200,
        {
            "choices": [
                {
                    "finish_reason": "length",
                    "message": {"content": "At least", "reasoning": "long reasoning"},
                }
            ]
        },
    )
    with pytest.raises(AIProviderError) as excinfo:
        generate_text("system", "user", max_tokens=100)
    assert "cut off by the token limit" in str(excinfo.value)
    after = ai_status()
    assert "cut off by the token limit" in after["last_error"]
    assert secret not in after["last_error"]


def test_openrouter_without_key_is_not_configured(monkeypatch):
    monkeypatch.setattr(
        ai_provider,
        "get_settings",
        lambda: _settings(ai_provider="openrouter", ai_api_key="", ai_base_url=""),
    )
    assert ai_is_configured() is False
    assert ai_status()["mode"] == "local_extractive_fallback"
