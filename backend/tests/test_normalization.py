"""Tests for text cleaning, URL canonicalization, hashing and classification."""
from datetime import datetime, timezone

from app.processing.classifier import classify_article
from app.processing.text import (
    canonicalize_url,
    clean_summary,
    content_hash,
    ensure_utc,
    is_safe_http_url,
    split_sentences,
    strip_html,
    title_hash,
    tokenize,
)


def test_canonicalize_url_strips_tracking_and_normalizes():
    variants = [
        "https://www.Example.com/news/story/?utm_source=x&utm_medium=rss&id=5&fbclid=abc#top",
        "https://example.com/news/story?id=5&utm_campaign=y",
        "https://example.com/news/story/?id=5",
        "https://example.com:443/news/story?id=5",
    ]
    results = {canonicalize_url(u) for u in variants}
    assert results == {"https://example.com/news/story?id=5"}


def test_canonicalize_url_keeps_meaningful_params_sorted():
    url = canonicalize_url("https://example.com/item?b=2&a=1&utm_source=rss")
    assert url == "https://example.com/item?a=1&b=2"


def test_canonicalize_url_rejects_non_http_schemes():
    assert is_safe_http_url("javascript:alert(1)") is False
    assert is_safe_http_url("file:///etc/passwd") is False
    assert is_safe_http_url("https://example.com/a") is True
    assert canonicalize_url("ftp://example.com/x") == "ftp://example.com/x"


def test_strip_html_and_clean_summary():
    raw = "<p>Hello <b>world</b> &amp; friends</p><script>alert(1)</script>"
    assert strip_html(raw).startswith("Hello world & friends")
    assert "alert" not in strip_html(raw)
    long_text = "word " * 200
    cleaned = clean_summary(long_text, max_chars=50)
    assert len(cleaned) <= 51
    assert cleaned.endswith("…")


def test_hashes_are_stable_across_case_and_punctuation():
    assert title_hash("India, China hold talks!") == title_hash("india china hold talks")
    assert title_hash("A different headline") != title_hash("India China hold talks")
    assert content_hash("T", "Summary") == content_hash("t", "summary")


def test_tokenize_removes_stopwords_and_punctuation():
    tokens = tokenize("The quick, brown fox — and the lazy dog's friend!")
    assert "the" not in tokens and "and" not in tokens
    assert "quick" in tokens and "friend" in tokens


def test_split_sentences_and_timezone_helper():
    sentences = split_sentences("First sentence is sufficiently long here. Second sentence is also long enough!")
    assert len(sentences) == 2
    naive = datetime(2026, 1, 1, 12, 0, 0)
    assert ensure_utc(naive).tzinfo == timezone.utc


def test_classification_assigns_expected_categories():
    assert classify_article("India and China hold border talks as troops mass", "Military commanders meet")[0] == "Conflict & Security"
    assert classify_article("Sensex rallies as RBI keeps repo rate unchanged", "Stock markets rose on inflation data")[0] == "Business & Economy"
    assert classify_article("India win cricket world cup final thriller", "Virat Kohli stars in ODI match")[0] == "Sports"
    assert classify_article("ISRO launches lunar mission rocket", "Space agency NASA congratulates")[0] == "Science & Space"
    assert classify_article("Cyclone triggers flood warnings as monsoon worsens", "Weather department issues alert")[0] == "Climate & Environment"
    assert classify_article("A quiet day in the neighbourhood", "Nothing much happened")[0] == "General"
