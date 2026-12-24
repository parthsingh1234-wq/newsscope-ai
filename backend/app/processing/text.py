"""Text cleaning, URL canonicalization, hashing and sentence helpers."""
from __future__ import annotations

import hashlib
import html
import re
from datetime import datetime, timezone
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from bs4 import BeautifulSoup

TRACKING_PARAM_PREFIXES = ("utm_", "pk_", "mc_", "hsa_", "at_", "__")
TRACKING_PARAMS = {
    "fbclid",
    "gclid",
    "dclid",
    "msclkid",
    "igshid",
    "mc_cid",
    "mc_eid",
    "ref",
    "ref_src",
    "ref_url",
    "cmpid",
    "cmp",
    "output",
    "ns_mchannel",
    "ns_source",
    "ns_campaign",
    "ns_linkname",
    "ito",
    "partner",
    "smid",
    "sr_share",
    "share",
    "rss",
    "flipboard",
    "guccounter",
    "CMP",
    "ocid",
}

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
    "for", "from", "had", "has", "have", "he", "her", "hers", "him", "his",
    "how", "i", "if", "in", "into", "is", "it", "its", "itself", "me", "more",
    "most", "my", "no", "nor", "not", "of", "off", "on", "once", "only", "or",
    "other", "our", "ours", "out", "over", "own", "same", "she", "should", "so",
    "some", "such", "than", "that", "the", "their", "theirs", "them", "then",
    "there", "these", "they", "this", "those", "through", "to", "too", "under",
    "until", "up", "very", "was", "we", "were", "what", "when", "where", "which",
    "while", "who", "whom", "why", "will", "with", "would", "you", "your", "yours",
    "said", "says", "say", "also", "after", "before", "about", "against", "amid",
    "between", "during", "new", "news", "latest", "live", "watch", "video", "read",
}

WORD_RE = re.compile(r"[a-z0-9]+(?:['’][a-z]+)?", re.IGNORECASE)
SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'])")


def strip_html(value: str | None) -> str:
    if not value:
        return ""
    text = html.unescape(str(value))
    if "<" in text and ">" in text:
        try:
            text = BeautifulSoup(text, "html.parser").get_text(" ", strip=True)
        except Exception:
            text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def clean_summary(value: str | None, max_chars: int = 480) -> str:
    text = strip_html(value)
    if len(text) <= max_chars:
        return text
    cut = text[:max_chars]
    last_space = cut.rfind(" ")
    if last_space > max_chars * 0.6:
        cut = cut[:last_space]
    return cut.rstrip(" ,;:-") + "…"


def normalize_whitespace(value: str) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def is_safe_http_url(url: str | None) -> bool:
    if not url:
        return False
    try:
        parsed = urlparse(url.strip())
        return parsed.scheme in {"http", "https"} and bool(parsed.netloc)
    except ValueError:
        return False


def canonicalize_url(url: str) -> str:
    """Canonicalize an article URL for duplicate prevention.

    Lowercases scheme/host, strips 'www.', fragments, default ports and known
    tracking parameters, sorts query parameters and removes trailing slashes.
    """
    if not url:
        return ""
    raw = html.unescape(url.strip())
    try:
        parsed = urlparse(raw)
    except ValueError:
        return raw
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return raw

    scheme = parsed.scheme.lower()
    netloc = parsed.netloc.lower()
    host = parsed.hostname or ""
    if host.startswith("www."):
        host = host[4:]
    port = parsed.port
    if port and not ((scheme == "http" and port == 80) or (scheme == "https" and port == 443)):
        netloc = f"{host}:{port}"
    else:
        netloc = host

    path = re.sub(r"/{2,}", "/", parsed.path or "/")
    if len(path) > 1:
        path = path.rstrip("/")

    kept_params = []
    for key, value in parse_qsl(parsed.query, keep_blank_values=False):
        key_lower = key.lower()
        if key_lower in TRACKING_PARAMS or key_lower.startswith(TRACKING_PARAM_PREFIXES):
            continue
        kept_params.append((key, value))
    kept_params.sort(key=lambda kv: (kv[0].lower(), kv[1]))
    query = urlencode(kept_params, doseq=True)

    return urlunparse((scheme, netloc, path or "/", "", query, ""))


def normalize_for_hash(text: str) -> str:
    return " ".join(WORD_RE.findall(strip_html(text).lower()))


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def title_hash(title: str) -> str:
    return sha256_text(normalize_for_hash(title))[:48]


def content_hash(title: str, summary: str | None) -> str:
    return sha256_text(f"{normalize_for_hash(title)}|{normalize_for_hash(summary or '')}")[:48]


def tokenize(text: str | None, remove_stopwords: bool = True) -> list[str]:
    if not text:
        return []
    tokens = [m.group(0).lower().strip("'’") for m in WORD_RE.finditer(strip_html(text))]
    tokens = [t for t in tokens if len(t) > 1 and not t.isdigit()]
    if remove_stopwords:
        tokens = [t for t in tokens if t not in STOPWORDS]
    return tokens


def split_sentences(text: str | None) -> list[str]:
    clean = strip_html(text)
    if not clean:
        return []
    parts = SENTENCE_SPLIT_RE.split(clean)
    result: list[str] = []
    for part in parts:
        sentence = part.strip(" -–—•")
        if len(sentence) >= 25:
            result.append(sentence)
    return result


def ensure_utc(value: datetime | None) -> datetime:
    if value is None:
        return datetime.now(timezone.utc)
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def format_dt(value: datetime | None) -> str:
    if value is None:
        return ""
    return ensure_utc(value).strftime("%b %d, %Y %H:%M UTC")


def parse_struct_time(struct: Any) -> datetime | None:
    if not struct:
        return None
    try:
        return datetime(*struct[:6], tzinfo=timezone.utc)
    except (TypeError, ValueError):
        return None
