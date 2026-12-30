"""Trending topic detection from recent articles and entities."""
from __future__ import annotations

import math
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.models import Article, Source
from app.processing.entities import get_entity_extractor
from app.processing.text import ensure_utc, strip_html, tokenize
from app.schemas.schemas import TrendingArticle, TrendingResponse, TrendingTopic

GENERIC_TRENDING = {
    "news", "latest", "update", "updates", "live", "video", "watch", "today", "world",
    "india", "indian", "government", "police", "court", "minister", "prime", "president",
    "year", "years", "time", "people", "report", "reports", "said", "says", "told",
    "after", "before", "amid", "over", "into", "from", "with", "that", "this", "will",
    "would", "could", "should", "have", "has", "had", "been", "being", "were", "was",
    "are", "its", "their", "they", "them", "also", "more", "most", "than", "then",
    "about", "first", "new", "top", "big", "may", "might", "can", "not", "but", "for",
    "and", "the", "breaking", "explained", "opinion", "analysis", "exclusive",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "january", "february", "march", "april", "june", "july", "august", "september",
    "october", "november", "december", "ht", "ndtv", "pti", "ani", "bbc", "cnn",
    "reuters", "asian", "news", "the", "hindu", "times", "express", "today", "india today",
    "mission", "scheme", "yojana", "budget", "session", "talks", "deal", "plan", "plans",
    "report", "review", "case", "row", "row", "crisis", "meeting", "visit", "tour",
    # Common headline adjectives/adverbs/verbs that are not topics on their own.
    "high", "higher", "across", "amid", "ahead", "back", "death", "deaths", "dead",
    "dies", "die", "died", "killed", "kills", "kill", "injured", "hurt", "held", "hold",
    "holds", "meet", "meets", "met", "visits", "visited", "announces", "announced",
    "launch", "launches", "launched", "wins", "win", "won", "loses", "loses", "lost",
    "beats", "beat", "rise", "rises", "rose", "fall", "falls", "fell", "drop", "drops",
    "dropped", "gain", "gains", "gained", "hike", "hikes", "cut", "cuts", "calls",
    "call", "calls", "claims", "claim", "set", "gets", "get", "got", "make", "makes",
    "made", "take", "takes", "took", "see", "seen", "say", "year", "years", "day",
    "days", "week", "weeks", "month", "months", "tonight", "photos", "video", "live",
    "new", "next", "many", "much", "some", "all", "any", "both", "each", "few",
    "other", "such", "only", "own", "same", "too", "very", "just", "even", "still",
    "also", "again", "once", "now", "out", "off", "down", "during", "between",
    "against", "around", "about", "into", "onto", "from", "with", "without", "within",
    "while", "when", "where", "what", "which", "who", "whom", "whose", "why", "how",
    "these", "those", "there", "here", "than", "then", "them", "they", "their", "its",
    "his", "her", "our", "your", "he", "she", "we", "you", "it",
    "last", "next", "city", "cities", "move", "moves", "move", "rules", "rule", "challenge",
    "challenges", "state", "states", "country", "countries", "leader", "leaders", "chief",
    "official", "officials", "leader", "members", "member", "party", "group", "body",
}

# Curated evergreen topics that are not named entities but are meaningful trends.
# Plain tokens outside this list are ignored: unigram sweeps mostly surface headline
# filler ("Found", "Including", "Order") rather than subjects.
TOPIC_KEYWORDS: dict[str, str] = {
    "christmas": "Christmas",
    "christmas eve": "Christmas Eve",
    "new year": "New Year",
    "diwali": "Diwali",
    "eid": "Eid",
    "holi": "Holi",
    "navratri": "Navratri",
    "ramadan": "Ramadan",
    "elections": "Elections",
    "election": "Elections",
    "inflation": "Inflation",
    "rupee": "Rupee",
    "sensex": "Sensex",
    "nifty": "Nifty",
    "monsoon": "Monsoon",
    "olympics": "Olympics",
    "world cup": "World Cup",
    "cricket": "Cricket",
    "football": "Football",
    "tennis": "Tennis",
    "bollywood": "Bollywood",
    "tariffs": "Tariffs",
    "sanctions": "Sanctions",
    "immigration": "Immigration",
    "interest rates": "Interest Rates",
    "stock market": "Stock Market",
    "bitcoin": "Bitcoin",
    "cryptocurrency": "Cryptocurrency",
    "layoffs": "Layoffs",
    "earthquake": "Earthquake",
    "floods": "Floods",
    "cyclone": "Cyclone",
    "heatwave": "Heatwave",
    "pollution": "Pollution",
    "cybersecurity": "Cybersecurity",
    "semiconductors": "Semiconductors",
    "renewable energy": "Renewable Energy",
    "ceasefire": "Ceasefire",
    "peace talks": "Peace Talks",
    "refugees": "Refugees",
    "trade deal": "Trade Deal",
    "tourism": "Tourism",
    "aviation": "Aviation",
    "railways": "Railways",
    "kumbh mela": "Kumbh Mela",
}


def get_trending(session: Session, window_hours: int | None = None, limit: int = 12) -> TrendingResponse:
    settings = get_settings()
    window_hours = window_hours or settings.trending_window_hours
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=window_hours)

    # Trending only needs headlines, summaries and source names. Loading whole
    # Article rows (including full content) made the first request after a
    # free-tier cold start slow enough to time out in the browser.
    rows = session.execute(
        select(
            Article.id,
            Article.title,
            Article.url,
            Article.summary,
            Article.published_at,
            Article.category,
            Source.name.label("source_name"),
        )
        .join(Source, Source.id == Article.source_id)
        .where(Article.published_at >= cutoff, Article.duplicate_of_id.is_(None))
        .order_by(Article.published_at.desc())
    ).all()
    if not rows:
        return TrendingResponse(window_hours=window_hours, generated_at=now, topics=[])

    extractor = get_entity_extractor()
    term_articles: dict[str, set[int]] = defaultdict(set)
    term_publishers: dict[str, set[str]] = defaultdict(set)
    term_categories: dict[str, Counter[str]] = defaultdict(Counter)
    term_latest: dict[str, datetime] = {}
    display_names: dict[str, str] = {}
    article_map = {row.id: row for row in rows}

    for article in rows:
        title_and_summary = f"{article.title} {strip_html(article.summary or '')}"
        lower_text = title_and_summary.lower()
        pub_dt = ensure_utc(article.published_at)
        found_terms: set[str] = set()
        for entity in extractor.extract(title_and_summary, limit=14):
            if entity.lower() in GENERIC_TRENDING or len(entity) < 3:
                continue
            found_terms.add(entity.lower())
            display_names.setdefault(entity.lower(), entity)
        tokens = set(tokenize(title_and_summary))
        for keyword, display in TOPIC_KEYWORDS.items():
            if keyword in GENERIC_TRENDING:
                continue
            matched = (keyword in lower_text) if " " in keyword else (keyword in tokens)
            if matched:
                found_terms.add(keyword)
                display_names.setdefault(keyword, display)
        for term in found_terms:
            term_articles[term].add(article.id)
            term_publishers[term].add(article.source_name)
            term_categories[term][article.category] += 1
            if term not in term_latest or pub_dt > term_latest[term]:
                term_latest[term] = pub_dt

    total_articles = len(rows)
    topics: list[TrendingTopic] = []
    for term, article_ids in term_articles.items():
        pub_count = len(term_publishers[term])
        art_count = len(article_ids)
        # Require corroboration: multi-source or repeated coverage in the window.
        if art_count < 2:
            continue
        if pub_count < 2 and art_count < 3:
            continue
        # Note: we intentionally do NOT drop terms just because they cover most of the
        # window — the dominant story of a quiet news cycle should still rank first.
        # Generic noise is filtered by the stopword list above and the subset-dedupe below.
        latest = term_latest[term]
        recency = max(0.0, 1.0 - (now - latest).total_seconds() / (window_hours * 3600))
        category = term_categories[term].most_common(1)[0][0]
        score = 3.0 * pub_count + 1.5 * math.log1p(art_count) + 1.2 * recency
        # Entity-style display (multiword / capitalized) gets a small boost over plain tokens.
        display = display_names[term]
        if " " in display or display.isupper():
            score += 0.4
        sample_ids = sorted(
            article_ids,
            key=lambda aid: ensure_utc(article_map[aid].published_at),
            reverse=True,
        )[:3]
        topics.append(
            TrendingTopic(
                topic=display,
                article_count=art_count,
                publisher_count=pub_count,
                score=round(score, 3),
                category=category,
                latest_at=latest,
                publishers=sorted(term_publishers[term]),
                articles=[
                    TrendingArticle(
                        id=article_map[aid].id,
                        title=article_map[aid].title,
                        publisher=article_map[aid].source_name,
                        url=article_map[aid].url,
                        published_at=article_map[aid].published_at,
                        category=article_map[aid].category,
                    )
                    for aid in sample_ids
                ],
            )
        )

    # Deduplicate overlapping lowercase/display variants, then rank.
    topics.sort(key=lambda t: (t.score, t.publisher_count, t.article_count), reverse=True)
    selected: list[TrendingTopic] = []
    seen: set[str] = set()
    for topic in topics:
        key = topic.topic.lower().strip()
        if key in seen:
            continue
        # Avoid both "X" and "X Y" dominating if one is a strict subset of another
        if any(key != s and (key in s or s in key) and len(key) > 3 for s in seen):
            continue
        seen.add(key)
        selected.append(topic)
        if len(selected) >= limit:
            break

    return TrendingResponse(window_hours=window_hours, generated_at=now, topics=selected)
