"""Lightweight NLP-based article classification and tagging."""
from __future__ import annotations

from collections import Counter

from app.processing.text import strip_html, tokenize

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "Conflict & Security": [
        "war", "wars", "military", "army", "missile", "missiles", "strike", "strikes",
        "airstrike", "airstrikes", "attack", "attacks", "troops", "border", "ceasefire",
        "conflict", "defence", "defense", "terror", "terrorist", "militant", "militants",
        "drone", "drones", "nuclear", "nato", "hostage", "hostages", "invasion",
        "offensive", "shelling", "bombing", "explosion", "insurgent", "insurgents",
        "security forces", "gunmen", "shooting", "militia", "rebel", "rebels",
    ],
    "Politics": [
        "election", "elections", "president", "presidential", "prime minister", "parliament",
        "minister", "ministers", "government", "policy", "vote", "votes", "voters",
        "campaign", "senate", "congress", "supreme court", "ruling party", "bjp",
        "white house", "kremlin", "sanctions", "diplomat", "diplomacy", "diplomatic",
        "summit", "coalition", "opposition", "legislation", "bill", "governor", "cabinet",
        "mla", "mp", "assembly", "referendum", "impeachment", "protest", "protests",
    ],
    "Business & Economy": [
        "economy", "economic", "market", "markets", "stock", "stocks", "shares", "sensex",
        "nifty", "inflation", "gdp", "rupee", "dollar", "bank", "rbi", "trade", "tariff",
        "tariffs", "company", "profit", "revenue", "ipo", "startup", "business", "budget",
        "tax", "taxes", "investment", "investors", "exports", "imports", "earnings",
        "merger", "acquisition", "unemployment", "interest rate", "repo rate", "oil prices",
        "crude", "gold price", "manufacturing", "services sector", "fiscal", "monetary",
    ],
    "Technology": [
        "technology", "tech", "artificial intelligence", "ai", "software", "chip", "chips",
        "semiconductor", "semiconductors", "app", "apps", "cyber", "cybersecurity",
        "internet", "google", "microsoft", "apple", "openai", "meta", "robot", "robots",
        "data breach", "smartphone", "smartphones", "quantum computing", "chatgpt",
        "algorithm", "algorithms", "digital", "electronics", "gadget", "gadgets", "cloud",
    ],
    "Science & Space": [
        "science", "scientists", "space", "nasa", "isro", "satellite", "rocket", "launch",
        "mission", "moon", "lunar", "mars", "research", "study", "studies", "discovery",
        "quantum", "physics", "biology", "asteroid", "telescope", "spacecraft", "orbit",
        "scientist", "experiment", "genome", "dna", "fossil", "astronomy",
    ],
    "Health": [
        "health", "hospital", "hospitals", "disease", "diseases", "virus", "covid",
        "vaccine", "vaccines", "cancer", "doctor", "doctors", "medical", "medicine",
        "outbreak", "who", "mental health", "drug", "drugs", "fda", "surgery", "patients",
        "infection", "diabetes", "healthcare", "nurse", "nurses", "who warns",
    ],
    "Climate & Environment": [
        "climate", "environment", "environmental", "emission", "emissions", "carbon",
        "global warming", "pollution", "flood", "floods", "cyclone", "heatwave", "drought",
        "wildlife", "biodiversity", "renewable", "solar", "wind energy", "deforestation",
        "earthquake", "disaster", "weather", "monsoon", "rainfall", "air quality",
        "conservation", "species", "glacier", "wildfire", "wildfires",
    ],
    "Sports": [
        "cricket", "football", "soccer", "match", "matches", "tournament", "world cup",
        "olympics", "tennis", "ipl", "wicket", "wickets", "goal", "goals", "fifa",
        "champion", "champions", "medal", "medals", "athlete", "athletes", "coach",
        "league", "formula one", "f1", "test series", "odi", "t20", "batting", "bowling",
        "bcci", "icc", "premier league", "la liga", "kabaddi", "badminton", "hockey",
    ],
    "Entertainment": [
        "film", "films", "movie", "movies", "actor", "actors", "actress", "bollywood",
        "hollywood", "music", "song", "songs", "album", "celebrity", "box office",
        "series", "netflix", "oscar", "oscars", "award", "awards", "director", "trailer",
        "concert", "grammy", "emmy", "web series", "theatre", "cinema", "singer",
    ],
    "World": [
        "world", "international", "global", "foreign", "united nations", "g7", "g20",
        "brics", "europe", "asia", "africa", "middle east", "diplomatic ties",
        "bilateral", "foreign minister", "embassy", "visa", "migration", "refugees",
    ],
}

CATEGORY_ORDER = list(CATEGORY_KEYWORDS.keys()) + ["General"]


def classify_article(title: str, summary: str | None = None) -> tuple[str, list[str]]:
    """Return (category, tags) using weighted keyword scoring.

    Title matches carry double weight. Ties resolve to the earlier category.
    """
    title_text = strip_html(title).lower()
    body_text = strip_html(summary or "").lower()
    combined = f"{title_text} {body_text}"

    scores: Counter[str] = Counter()
    matched_tags: list[str] = []
    for category, keywords in CATEGORY_KEYWORDS.items():
        for keyword in keywords:
            if " " in keyword:
                in_title = keyword in title_text
                in_body = keyword in body_text
            else:
                pattern = r"\b" + keyword.replace("+", r"\+") + r"\b"
                in_title = bool(__import__("re").search(pattern, title_text))
                in_body = bool(__import__("re").search(pattern, body_text))
            if in_title:
                scores[category] += 2
                matched_tags.append(keyword)
            elif in_body:
                scores[category] += 1
                matched_tags.append(keyword)

    if not scores:
        return "General", []

    top_score = max(scores.values())
    for category in CATEGORY_KEYWORDS:
        if scores.get(category, 0) == top_score:
            best_category = category
            break

    # Tags: matched keywords belonging to winning category, then other strong matches.
    tags: list[str] = []
    for keyword in matched_tags:
        if keyword in CATEGORY_KEYWORDS[best_category] and keyword not in tags:
            tags.append(keyword)
        if len(tags) >= 5:
            break
    if len(tags) < 5:
        for token in tokenize(combined):
            if len(token) > 4 and token not in tags and any(token in k.split() for k in matched_tags):
                tags.append(token)
            if len(tags) >= 5:
                break
    return best_category, tags[:5]
