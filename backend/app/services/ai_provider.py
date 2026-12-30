"""Configurable AI text-generation provider (optional).

Supported providers: ``openrouter``, ``ollama``, ``openai_compatible``, ``openai``,
``gemini``, ``none``. When no provider/key is configured, callers fall back to
local extractive NLP.

``openrouter`` uses OpenRouter's OpenAI-compatible API
(``https://openrouter.ai/api/v1``) with an OpenRouter key, e.g. the free model
``nvidia/nemotron-3.5-super-vl:free``.

``ollama`` uses the OpenAI-compatible endpoint exposed by Ollama:
- local Ollama: ``AI_BASE_URL=http://127.0.0.1:11434/v1`` (key optional)
- Ollama Cloud (paid usage credits): ``AI_BASE_URL=https://ollama.com/v1`` + API key
"""
from __future__ import annotations

import logging
import threading
import time
from urllib.parse import urlparse

import httpx

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434/v1"
DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
SUPPORTED_PROVIDERS = {"openrouter", "ollama", "openai", "openai_compatible", "gemini"}

_STATUS_LOCK = threading.Lock()
_LAST_ERROR: str | None = None
_LAST_ERROR_AT: float | None = None
_LAST_SUCCESS_AT: float | None = None


class AIProviderError(RuntimeError):
    pass


def _provider_name(s: Settings) -> str:
    return (s.ai_provider or "none").strip().lower()


def _effective_base_url(s: Settings, provider: str) -> str:
    base = (s.ai_base_url or "").strip().rstrip("/")
    if provider == "ollama" and (not base or base == "https://api.openai.com/v1"):
        return DEFAULT_OLLAMA_BASE_URL
    if provider == "openrouter" and not base:
        return DEFAULT_OPENROUTER_BASE_URL
    return base


def _is_local_url(url: str) -> bool:
    try:
        host = (urlparse(url).hostname or "").lower()
    except ValueError:
        return False
    return host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"}


def ai_is_configured() -> bool:
    s = get_settings()
    provider = _provider_name(s)
    if provider == "none" or provider not in SUPPORTED_PROVIDERS:
        return False
    if provider == "ollama":
        # Ollama ignores API keys for local models; a key is only needed for cloud.
        base = _effective_base_url(s, provider)
        return bool(base) and (_is_local_url(base) or bool(s.ai_api_key))
    return bool(s.ai_api_key)


def _record_success() -> None:
    global _LAST_SUCCESS_AT, _LAST_ERROR, _LAST_ERROR_AT
    with _STATUS_LOCK:
        _LAST_SUCCESS_AT = time.time()
        _LAST_ERROR = None
        _LAST_ERROR_AT = None


def _record_error(message: str) -> None:
    global _LAST_ERROR, _LAST_ERROR_AT
    with _STATUS_LOCK:
        _LAST_ERROR = message[:400]
        _LAST_ERROR_AT = time.time()


def reset_ai_status() -> None:
    """Reset provider telemetry (used by tests)."""
    global _LAST_ERROR, _LAST_ERROR_AT, _LAST_SUCCESS_AT
    with _STATUS_LOCK:
        _LAST_ERROR = None
        _LAST_ERROR_AT = None
        _LAST_SUCCESS_AT = None


def ai_status() -> dict:
    """Safe provider summary for ``/health`` (never exposes the API key)."""
    s = get_settings()
    provider = _provider_name(s)
    configured = ai_is_configured()
    base = _effective_base_url(s, provider) if provider in SUPPORTED_PROVIDERS else ""
    with _STATUS_LOCK:
        last_error, last_error_at, last_success_at = _LAST_ERROR, _LAST_ERROR_AT, _LAST_SUCCESS_AT
    mode = "local_extractive_fallback"
    if configured:
        mode = "local_llm" if _is_local_url(base) else "remote_ai"
    return {
        "configured": configured,
        "provider": provider,
        "model": s.ai_model if configured else None,
        "mode": mode,
        "local": bool(configured and _is_local_url(base)),
        "last_error": last_error,
        "last_error_at": last_error_at,
        "last_success_at": last_success_at,
    }


def _provider_error_detail(resp: httpx.Response) -> str:
    """Extract a short, safe error message from a provider response (never the key)."""
    detail = ""
    try:
        data = resp.json()
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict):
                detail = str(err.get("message") or err.get("code") or "")
            elif isinstance(err, str):
                detail = err
            if not detail:
                detail = str(data.get("detail") or data.get("message") or "")
    except Exception:
        detail = (resp.text or "").strip()
    detail = " ".join(detail.split())
    return detail[:280]


def _check_response(resp: httpx.Response) -> None:
    if resp.status_code < 400:
        return
    detail = _provider_error_detail(resp)
    message = f"AI provider returned HTTP {resp.status_code}"
    if detail:
        message = f"{message}: {detail}"
    raise AIProviderError(message)


def generate_text(system_prompt: str, user_prompt: str, max_tokens: int = 700) -> str:
    """Generate text with the configured provider. Raises AIProviderError on failure."""
    s = get_settings()
    provider = _provider_name(s)
    if not ai_is_configured():
        raise AIProviderError("No AI provider configured")
    timeout = httpx.Timeout(s.ai_timeout_seconds)
    try:
        if provider == "gemini":
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{s.ai_model}:generateContent"
            )
            payload = {
                "system_instruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                "generationConfig": {"temperature": 0.2, "maxOutputTokens": max_tokens},
            }
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(url, params={"key": s.ai_api_key}, json=payload)
            _check_response(resp)
            data = resp.json()
            parts = data["candidates"][0]["content"]["parts"]
            text = "".join(p.get("text", "") for p in parts).strip()
        else:
            base = _effective_base_url(s, provider)
            if not base:
                raise AIProviderError("AI_BASE_URL is not configured")
            url = f"{base}/chat/completions"
            payload = {
                "model": s.ai_model,
                "temperature": 0.2,
                "max_tokens": max_tokens,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            }
            if provider == "openrouter":
                # Grounded summaries do not need hidden reasoning, and reasoning
                # models would otherwise spend the whole token budget thinking
                # before writing the answer. OpenRouter accepts this toggle.
                payload["reasoning"] = {"enabled": False}
            api_key = s.ai_api_key or ("ollama" if provider == "ollama" else "")
            headers = {"Authorization": f"Bearer {api_key}"}
            if provider == "openrouter":
                headers["X-Title"] = "NewsScope AI"
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(url, headers=headers, json=payload)
            _check_response(resp)
            data = resp.json()
            choice = (data.get("choices") or [{}])[0]
            text = ((choice.get("message") or {}).get("content") or "").strip()
            if choice.get("finish_reason") == "length":
                raise AIProviderError(
                    "AI provider response was cut off by the token limit"
                )
        if not text:
            raise AIProviderError("AI provider returned an empty response")
        _record_success()
        return text
    except AIProviderError as exc:
        _record_error(str(exc))
        raise
    except Exception as exc:
        message = f"{type(exc).__name__}: {exc}"
        _record_error(message)
        raise AIProviderError(message) from exc


def generate_web_grounded_text(
    system_prompt: str,
    user_prompt: str,
    *,
    search_prompt: str,
    max_results: int = 8,
    max_tokens: int = 1800,
    timeout_seconds: float | None = None,
) -> dict:
    """Generate a live-web-grounded answer through OpenRouter's web search plugin.

    The plugin runs a real web search (Exa for non-native models such as
    Nemotron), injects the results into the model's context and returns
    ``url_citation`` annotations alongside the answer. Only ``openrouter`` is
    supported because other providers have no equivalent web-search plugin in
    this app. Raises ``AIProviderError`` on any failure; callers must surface
    the error rather than inventing an answer.
    """
    s = get_settings()
    provider = _provider_name(s)
    if provider != "openrouter":
        raise AIProviderError(
            "Live internet search is only available with AI_PROVIDER=openrouter"
        )
    if not ai_is_configured():
        raise AIProviderError("OpenRouter is not configured")
    base = _effective_base_url(s, provider) or DEFAULT_OPENROUTER_BASE_URL
    url = f"{base}/chat/completions"
    timeout = httpx.Timeout(timeout_seconds if timeout_seconds is not None else s.ai_timeout_seconds)
    payload = {
        "model": s.ai_model,
        "temperature": 0.2,
        "max_tokens": max_tokens,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "plugins": [
            {
                "id": "web",
                "max_results": max_results,
                "search_prompt": search_prompt,
            }
        ],
        # Same reason as generate_text: keep hidden reasoning from consuming the
        # token budget before the model writes its cited answer.
        "reasoning": {"enabled": False},
    }
    headers = {
        "Authorization": f"Bearer {s.ai_api_key}",
        "X-Title": "NewsScope AI",
    }
    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(url, headers=headers, json=payload)
        _check_response(resp)
        data = resp.json()
        choice = (data.get("choices") or [{}])[0]
        message = choice.get("message") or {}
        text = (message.get("content") or "").strip()
        if choice.get("finish_reason") == "length":
            raise AIProviderError("AI provider response was cut off by the token limit")
        if not text:
            raise AIProviderError("AI provider returned an empty response")
        _record_success()
        annotations = message.get("annotations")
        usage = data.get("usage")
        return {
            "text": text,
            "annotations": annotations if isinstance(annotations, list) else [],
            "usage": usage if isinstance(usage, dict) else {},
            "finish_reason": choice.get("finish_reason"),
            "model": str(data.get("model") or s.ai_model),
        }
    except AIProviderError as exc:
        _record_error(str(exc))
        raise
    except Exception as exc:
        message = f"{type(exc).__name__}: {exc}"
        _record_error(message)
        raise AIProviderError(message) from exc
