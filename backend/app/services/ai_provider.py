"""Configurable AI text-generation provider (optional).

Supported providers: ``openai``, ``openai_compatible``, ``gemini``, ``none``.
When no provider/key is configured, callers fall back to local extractive NLP.
"""
from __future__ import annotations

import logging

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class AIProviderError(RuntimeError):
    pass


def ai_is_configured() -> bool:
    s = get_settings()
    provider = (s.ai_provider or "none").lower()
    if provider == "none" or not s.ai_api_key:
        return False
    if provider in {"openai", "openai_compatible", "gemini"}:
        return True
    return False


def generate_text(system_prompt: str, user_prompt: str, max_tokens: int = 700) -> str:
    """Generate text with the configured provider. Raises AIProviderError on failure."""
    s = get_settings()
    provider = (s.ai_provider or "none").lower()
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
                resp.raise_for_status()
                data = resp.json()
            parts = data["candidates"][0]["content"]["parts"]
            text = "".join(p.get("text", "") for p in parts).strip()
        else:
            base = s.ai_base_url.rstrip("/")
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
            headers = {"Authorization": f"Bearer {s.ai_api_key}"}
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
            text = (data["choices"][0]["message"]["content"] or "").strip()
        if not text:
            raise AIProviderError("AI provider returned an empty response")
        return text
    except AIProviderError:
        raise
    except Exception as exc:
        raise AIProviderError(f"{type(exc).__name__}: {exc}") from exc
