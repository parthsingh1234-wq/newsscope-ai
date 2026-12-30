"""Lightweight NLP-based article classification and tagging."""
from __future__ import annotations

import re
from collections import Counter

from app.processing.text import strip_html, tokenize

CATEGORY_KEYWORDS: dict[str, list[str]] = {
    "Artificial Intelligence": [
        "artificial intelligence", "ai", "ai model", "ai models", "ai agent", "ai agents",
        "ai chip", "ai chips", "ai safety", "ai regulation", "ai startup", "ai tool",
        "generative ai", "genai", "machine learning", "deep learning", "neural network",
        "llm", "llms", "large language model", "foundation model", "chatgpt", "openai",
        "gpt", "gpt-4", "gpt-5", "claude", "anthropic", "gemini", "deepmind", "grok",
        "mistral", "llama", "huggingface", "hugging face", "copilot", "perplexity",
        "midjourney", "sora", "deepfake", "deepfakes", "agi", "open-weight", "open weight",
        "rag", "fine-tuning", "fine tuning", "inference", "ai video", "ai image",
        "chatbot", "chatbots", "superintelligence", "prompt injection", "humanoid",
        "data center", "data centre", "datacenter", "gpu", "gpus", "nvidia",
    ],
    "Conflict & Security": [
        "war", "wars", "military", "army", "missile", "missiles", "strike", "strikes",
        "airstrike", "airstrikes", "attack", "attacks", "troops", "border", "ceasefire",
        "conflict", "terror", "terrorist", "militant", "militants",
        "drone", "drones", "nuclear", "nato", "hostage", "hostages", "invasion",
        "offensive", "shelling", "bombing", "explosion", "insurgent", "insurgents",
        "security forces", "gunmen", "shooting", "militia", "rebel", "rebels",
        "navy", "air force", "soldier", "soldiers", "weapons", "ammunition", "stabbed",
        "murder", "police", "arrest", "arrested", "crime", "kidnap", "blast",
    ],
    "Defence": [
        "defence", "defense", "defence ministry", "defense ministry", "ministry of defence",
        "pentagon", "drdo", "hal", "tejas", "rafale", "amca", "brahmos", "astra missile",
        "uttam radar", "fighter jet", "fighter jets", "fighter aircraft", "combat aircraft",
        "combat jet", "stealth fighter", "fifth-generation", "squadron", "warship", "warships",
        "submarine", "submarines", "aircraft carrier", "destroyer", "frigates", "frigate",
        "naval", "armed forces", "defence forces", "defense forces", "chief of defence staff",
        "chief of army staff", "chief of naval staff", "chief of air staff", "theatre commands",
        "arms deal", "arms sales", "arms export", "arms industry", "defence deal", "defense deal",
        "defence budget", "defense budget", "defence spending", "defense spending",
        "military budget", "military procurement", "defence procurement", "defense procurement",
        "defence production", "defence exports", "defence research", "defence technology",
        "defense technology", "defence industry", "defense industry", "defence cooperation",
        "defense cooperation", "defence pact", "defence acquisition", "defense acquisition",
        "defence corridor", "defence startup", "military aid", "weapons system", "weapons systems",
        "missile test", "missile tests", "ballistic missile", "cruise missile", "hypersonic",
        "air defence", "air defense", "missile defence", "missile defense", "loitering munition",
        "loitering munitions", "armed drone", "armed drones", "military exercise",
        "military exercises", "joint exercise", "joint exercises", "naval exercise",
        "war games", "wargames", "s-400",
    ],
    "Politics": [
        "election", "elections", "president", "presidential", "prime minister", "parliament",
        "minister", "ministers", "government", "policy", "vote", "votes", "voters",
        "campaign", "senate", "congress", "supreme court", "ruling party", "bjp",
        "white house", "kremlin", "sanctions", "diplomat", "diplomacy", "diplomatic",
        "summit", "coalition", "opposition", "legislation", "bill", "governor", "cabinet",
        "mla", "mp", "assembly", "referendum", "impeachment", "protest", "protests",
        "lawmaker", "lawmakers", "party", "court", "judge", "verdict", "democrat", "republican",
        "trump", "biden", "modi", "starmer", "macron", "putin", "xi jinping", "hasina",
        "lok sabha", "rajya sabha", "vidhan sabha", "chief minister", "state assembly",
        "assembly election", "assembly elections", "assembly polls", "bypoll", "bypolls",
        "by-election", "by-elections", "election commission", "evm", "vvpat", "constituency",
        "seat sharing", "seat-sharing", "manifesto", "exit poll", "exit polls", "voter turnout",
        "polling booth", "model code of conduct", "poll panel", "vote counting", "counting day",
        "congress", "aap", "aam aadmi", "trinamool", "tmc", "dmk", "aiadmk", "samajwadi",
        "bsp", "rjd", "jdu", "shiv sena", "ncp", "tdp", "ysrcp", "brs", "aimim", "jan suraj",
        "rahul gandhi", "mallikarjun kharge", "amit shah", "yogi adityanath", "adityanath",
        "kejriwal", "mamata banerjee", "mk stalin", "nitish kumar", "tejashwi", "akhilesh yadav",
        "uddhav thackeray", "eknath shinde", "chandrababu naidu", "jagan mohan reddy",
        "pawan kalyan", "hemant soren", "siddaramaiah", "dk shivakumar", "bhagwant mann",
        "devendra fadnavis", "omar abdullah", "mehbooba mufti", "naveen patnaik",
        "pinarayi vijayan", "k chandrashekar rao", "revanth reddy", "bjp-led", "nda alliance",
        "india bloc", "mahayuti", "maha vikas aghadi",
    ],
    "Business & Economy": [
        "economy", "economic", "market", "markets", "stock", "stocks", "shares", "sensex",
        "nifty", "inflation", "gdp", "rupee", "dollar", "bank", "rbi", "trade", "tariff",
        "tariffs", "company", "profit", "revenue", "ipo", "startup", "business", "budget",
        "tax", "taxes", "investment", "investors", "exports", "imports", "earnings",
        "merger", "acquisition", "unemployment", "interest rate", "repo rate", "oil prices",
        "crude", "gold price", "manufacturing", "services sector", "fiscal", "monetary",
        "funding", "valuation", "ceo", "layoffs", "quarterly", "billion", "million", "recession",
    ],
    "Technology": [
        "technology", "tech", "software", "chip", "chips", "semiconductor", "semiconductors",
        "app", "apps", "cyber", "cybersecurity", "internet", "google", "microsoft", "apple",
        "meta", "robot", "robots", "robotics", "data breach", "smartphone", "smartphones",
        "quantum computing", "algorithm", "algorithms", "digital", "electronics", "gadget",
        "gadgets", "cloud", "iphone", "android", "windows", "linux", "laptop", "browser",
        "hardware", "processor", "5g", "telecom", "hack", "hacker", "hackers", "ransomware",
        "privacy", "social media", "tiktok", "instagram", "youtube", "tesla", "ev", "electric vehicle",
    ],
    "Science & Space": [
        "science", "scientists", "space", "nasa", "isro", "satellite", "rocket", "launch",
        "mission", "moon", "lunar", "mars", "research", "study", "studies", "discovery",
        "quantum", "physics", "biology", "asteroid", "telescope", "spacecraft", "orbit",
        "scientist", "experiment", "genome", "dna", "fossil", "astronomy", "planet", "galaxy",
        "spacex", "esa", "black hole", "archaeology", "chemistry",
    ],
    "Health": [
        "health", "hospital", "hospitals", "disease", "diseases", "virus", "covid",
        "vaccine", "vaccines", "cancer", "doctor", "doctors", "medical", "medicine",
        "outbreak", "who", "mental health", "drug", "drugs", "fda", "surgery", "patients",
        "infection", "diabetes", "healthcare", "nurse", "nurses", "who warns", "heart",
        "flu", "epidemic", "pandemic", "treatment", "therapy", "clinical trial",
    ],
    "Climate & Environment": [
        "climate", "environment", "environmental", "emission", "emissions", "carbon",
        "global warming", "pollution", "flood", "floods", "cyclone", "heatwave", "drought",
        "wildlife", "biodiversity", "renewable", "solar", "wind energy", "deforestation",
        "earthquake", "disaster", "weather", "monsoon", "rainfall", "air quality",
        "conservation", "species", "glacier", "wildfire", "wildfires", "snow", "storm",
        "hurricane", "typhoon", "heat wave", "cold wave", "smog", "aqi",
    ],
    "Sports": [
        "cricket", "football", "soccer", "match", "matches", "tournament", "world cup",
        "olympics", "tennis", "ipl", "psl", "bbl", "ecb", "bcci", "icc", "wicket", "wickets",
        "goal", "goals", "fifa", "champion", "champions", "medal", "medals", "athlete",
        "athletes", "coach", "league", "formula one", "f1", "test series", "test match",
        "odi", "t20", "batting", "bowling", "batter", "bowler", "batsman", "innings",
        "century", "sixes", "runs", "overs", "stumps", "list a", "ranji", "ashes",
        "premier league", "la liga", "champions league", "kabaddi", "badminton", "hockey",
        "nba", "nfl", "nhl", "mlb", "celtics", "blazers", "spurs", "hawks", "lakers",
        "warriors", "playoffs", "striker", "midfielder", "transfer", "wimbledon",
        "grand slam", "us open", "french open", "australian open", "golf", "boxing", "ufc", "fide", "chess", "marathon",
    ],
    "Entertainment": [
        "film", "films", "movie", "movies", "actor", "actors", "actress", "bollywood",
        "hollywood", "music", "song", "songs", "album", "celebrity", "box office",
        "series", "tv show", "netflix", "disney", "hbo", "amazon prime", "streaming",
        "oscar", "oscars", "award", "awards", "director", "trailer", "concert", "grammy",
        "emmy", "web series", "theatre", "cinema", "singer", "casting", "review",
        "season", "episode", "harry potter", "comic", "festival", "celebrities",
    ],
    "World": [
        "world", "international", "global", "foreign", "united nations", "g7", "g20",
        "brics", "europe", "asia", "africa", "middle east", "diplomatic ties",
        "bilateral", "foreign minister", "embassy", "visa", "migration", "refugees",
        "christmas", "holiday", "travel", "airline", "airport", "flight", "passenger",
        "tourists", "overseas", "nationwide",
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
            if " " in keyword or "-" in keyword:
                in_title = keyword in title_text
                in_body = keyword in body_text
            else:
                pattern = r"\b" + re.escape(keyword) + r"\b"
                in_title = bool(re.search(pattern, title_text))
                in_body = bool(re.search(pattern, body_text))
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
