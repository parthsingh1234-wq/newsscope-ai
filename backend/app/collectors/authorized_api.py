"""Authorized-API adapter for publishers without an accessible public RSS feed.

Reuters, the Associated Press and The Indian Express are registered as
``unavailable`` because their public endpoints returned HTTP 404/403 or do not
exist. This adapter is the single integration point for future licensed access.
It NEVER fabricates articles or bypasses access controls.

To enable a publisher after signing a content agreement:
1. Obtain API credentials and endpoint documentation from the publisher.
2. Set the corresponding environment variable(s):
     REUTERS_API_KEY, REUTERS_API_URL
     AP_API_KEY, AP_API_URL
     INDIAN_EXPRESS_API_KEY, INDIAN_EXPRESS_API_URL
3. Implement the publisher-specific request/response mapping in
   ``_fetch_from_provider`` below (kept intentionally explicit until a contract
   and credentials exist).
4. Mark the source ``enabled=True`` and ``status='active'`` in the database.
"""
from __future__ import annotations

import os

from app.collectors.rss import FeedFetchResult

PROVIDER_ENV_VARS: dict[str, tuple[str, str]] = {
    "reuters": ("REUTERS_API_KEY", "REUTERS_API_URL"),
    "associated-press": ("AP_API_KEY", "AP_API_URL"),
    "indian-express": ("INDIAN_EXPRESS_API_KEY", "INDIAN_EXPRESS_API_URL"),
}


class AuthorizedSourceUnavailableError(RuntimeError):
    pass


class AuthorizedAPICollector:
    """Credential-gated adapter; reports unavailable until a licensed API is configured."""

    def __init__(self, source_slug: str) -> None:
        self.source_slug = source_slug
        if source_slug not in PROVIDER_ENV_VARS:
            raise ValueError(f"No authorized-API adapter mapping for source '{source_slug}'")

    @property
    def env_vars(self) -> tuple[str, str]:
        return PROVIDER_ENV_VARS[self.source_slug]

    def credentials_present(self) -> bool:
        key_var, url_var = self.env_vars
        return bool(os.getenv(key_var) and os.getenv(url_var))

    def collect(self, timeout: float = 15.0, **_: object) -> FeedFetchResult:
        key_var, url_var = self.env_vars
        if not self.credentials_present():
            return FeedFetchResult(
                source_slug=self.source_slug,
                ok=False,
                error=(
                    f"Source unavailable: no public feed and authorized API is not configured "
                    f"(set {key_var} and {url_var} after signing a content agreement)."
                ),
                http_status=None,
            )
        # Credentials exist but the provider contract must be implemented explicitly.
        raise AuthorizedSourceUnavailableError(
            f"Credentials for {self.source_slug} are present, but its licensed API contract "
            "must be implemented in AuthorizedAPICollector.collect before enabling collection."
        )
