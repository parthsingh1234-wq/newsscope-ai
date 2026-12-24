"""Named entity recognition with optional spaCy and a deterministic regex fallback."""
from __future__ import annotations

import logging
import re
from functools import lru_cache

from app.processing.text import strip_html

logger = logging.getLogger(__name__)

COUNTRIES = [
    "India", "China", "United States", "Russia", "Ukraine", "Israel", "Gaza", "Palestine",
    "Iran", "Pakistan", "Bangladesh", "Sri Lanka", "Nepal", "Bhutan", "Maldives", "Japan",
    "South Korea", "North Korea", "United Kingdom", "France", "Germany", "Italy", "Spain",
    "Canada", "Australia", "New Zealand", "Brazil", "Mexico", "Argentina", "Turkey",
    "Syria", "Lebanon", "Yemen", "Saudi Arabia", "Qatar", "United Arab Emirates", "Egypt",
    "South Africa", "Nigeria", "Kenya", "Ethiopia", "Sudan", "Afghanistan", "Taiwan",
    "Philippines", "Indonesia", "Malaysia", "Singapore", "Thailand", "Vietnam", "Myanmar",
    "Poland", "Romania", "Sweden", "Norway", "Denmark", "Finland", "Netherlands",
    "Belgium", "Switzerland", "Austria", "Greece", "Hungary", "Ireland", "Portugal",
    "Iraq", "Libya", "Somalia", "Haiti", "Venezuela", "Colombia", "Chile", "Peru",
    "Cuba", "Belarus", "Georgia", "Armenia", "Azerbaijan", "Kazakhstan", "Mongolia",
]

PLACES = [
    # Indian states and union territories
    "Punjab", "Kerala", "Karnataka", "Tamil Nadu", "Maharashtra", "Gujarat", "Rajasthan",
    "Uttar Pradesh", "Madhya Pradesh", "Bihar", "Jharkhand", "Odisha", "Telangana",
    "Andhra Pradesh", "West Bengal", "Assam", "Haryana", "Himachal Pradesh", "Uttarakhand",
    "Goa", "Tripura", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Sikkim",
    "Arunachal Pradesh", "Chhattisgarh", "Jammu and Kashmir", "Ladakh",
    # Major Indian cities
    "Delhi", "New Delhi", "Mumbai", "Kolkata", "Chennai", "Bengaluru", "Hyderabad",
    "Ahmedabad", "Pune", "Jaipur", "Lucknow", "Patna", "Bhopal", "Chandigarh", "Srinagar",
    "Guwahati", "Kochi", "Thiruvananthapuram", "Amritsar", "Varanasi", "Agra", "Noida",
    "Gurugram", "Khyber", "Tawang",
    # World capitals, cities and regions frequently in the news
    "Washington", "London", "Moscow", "Beijing", "Tokyo", "Paris", "Berlin", "Brussels",
    "Kashmir", "West Bank", "Taipei", "Hong Kong", "Kyiv", "Tehran", "Jerusalem", "Tel Aviv",
    "Seoul", "Pyongyang", "Islamabad", "Dhaka", "Colombo", "Kathmandu", "Kabul", "Riyadh",
    "Dubai", "Abu Dhabi", "Doha", "Cairo", "Lagos", "Nairobi", "Canberra", "Sydney",
    "Toronto", "Ottawa", "Los Angeles", "New York", "Chicago", "California", "Texas",
    "Florida", "Silicon Valley", "Europe", "Asia", "Africa", "Middle East", "Latin America",
    "Arctic", "Antarctica", "Himalayas", "South China Sea", "Red Sea", "Black Sea",
    "Persian Gulf", "Taiwan Strait", "Gaza Strip",
]

ORGANIZATIONS = [
    "European Union", "United Nations", "NATO", "WHO", "IMF", "World Bank", "WTO",
    "UNESCO", "UNICEF", "Interpol", "OPEC", "RBI", "Reserve Bank of India", "SEBI",
    "ISRO", "NASA", "SpaceX", "OpenAI", "Google", "Microsoft", "Apple", "Meta",
    "Amazon", "Tesla", "Nvidia", "BJP", "Congress Party", "Aam Aadmi Party", "TMC",
    "White House", "Kremlin", "Pentagon", "Supreme Court", "Parliament", "Lok Sabha",
    "Rajya Sabha", "Election Commission", "IPL", "BCCI", "ICC", "FIFA", "IOC",
    "Premier League", "Boeing", "Airbus", "Samsung", "Huawei", "TikTok", "ByteDance",
    "Anthropic", "DeepMind", "BBC", "CNN", "Reuters", "NDTV", "PTI", "ANI", "Hamas",
    "Hezbollah", "Houthi", "Taliban", "Islamic State", "Sensex", "Nifty",
]

PERSONS = [
    "Narendra Modi", "Amit Shah", "Rahul Gandhi", "Sonia Gandhi", "Mamata Banerjee",
    "Arvind Kejriwal", "Yogi Adityanath", "S. Jaishankar", "Nirmala Sitharaman",
    "Donald Trump", "Joe Biden", "Kamala Harris", "Barack Obama", "Hillary Clinton",
    "Xi Jinping", "Vladimir Putin", "Volodymyr Zelenskyy", "Volodymyr Zelensky",
    "Keir Starmer", "Rishi Sunak", "Emmanuel Macron", "Olaf Scholz", "Benjamin Netanyahu",
    "Elon Musk", "Sam Altman", "Tim Cook", "Sundar Pichai", "Satya Nadella",
    "Mark Zuckerberg", "Jeff Bezos", "Pope Francis", "Antonio Guterres",
    "Ursula von der Leyen", "Kim Jong Un", "Viktor Orban", "Recep Tayyip Erdogan",
    "Mohammed bin Salman", "Virat Kohli", "Rohit Sharma", "Sachin Tendulkar", "MS Dhoni",
]

ALIASES: dict[str, str] = {
    "us": "United States",
    "u.s.": "United States",
    "usa": "United States",
    "u.s.a.": "United States",
    "america": "United States",
    "uk": "United Kingdom",
    "britain": "United Kingdom",
    "un": "United Nations",
    "uae": "United Arab Emirates",
    "eu": "European Union",
    "pm modi": "Narendra Modi",
    "modi": "Narendra Modi",
    "trump": "Donald Trump",
    "biden": "Joe Biden",
    "putin": "Vladimir Putin",
    "zelensky": "Volodymyr Zelenskyy",
    "zelenskyy": "Volodymyr Zelenskyy",
    "xi jinping": "Xi Jinping",
    "guterres": "Antonio Guterres",
    "rbi": "RBI",
    "isro": "ISRO",
    "nasa": "NASA",
    "nato": "NATO",
    "who": "WHO",
    "upi": "UPI",
}

ACRONYMS = {
    "US", "UK", "UN", "EU", "UAE", "USA", "RBI", "SEBI", "ISRO", "NASA", "NATO", "WHO",
    "IMF", "WTO", "OPEC", "BJP", "TMC", "IPL", "BCCI", "ICC", "FIFA", "IOC", "BBC",
    "CNN", "NDTV", "PTI", "ANI", "UPI", "AI", "G7", "G20", "BRICS", "FBI", "CIA",
}

# canonical entity -> type
GAZETTEER: dict[str, str] = {}
for _name in COUNTRIES:
    GAZETTEER[_name] = "COUNTRY"
for _name in PLACES:
    GAZETTEER.setdefault(_name, "LOCATION")
for _name in ORGANIZATIONS:
    GAZETTEER[_name] = "ORG"
for _name in PERSONS:
    GAZETTEER[_name] = "PERSON"
GAZETTEER.setdefault("UPI", "ORG")

_NOT_ENTITIES = {
    "The", "This", "That", "These", "Those", "A", "An", "In", "On", "At", "For",
    "With", "From", "By", "To", "Of", "And", "But", "As", "After", "Before", "New",
    "More", "Top", "Why", "How", "What", "When", "Where", "Who", "Will", "Can",
    "Could", "Would", "Should", "It", "He", "She", "They", "We", "You", "His", "Her",
    "Their", "Our", "Its", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday",
    "Saturday", "Sunday", "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December", "Breaking",
    "Live", "Watch", "Video", "Opinion", "Analysis", "Explained", "Update", "Updates",
    "Exclusive", "First", "Last", "One", "Two", "Three", "Four", "Five", "Six", "Seven",
    "Eight", "Nine", "Ten", "Here", "Now", "Today", "Yesterday", "Tomorrow", "Meanwhile",
    "However", "Also", "Still", "Just", "Even", "Not", "No", "Yes", "If", "So",
    "Union", "Budget", "Government", "Police", "Court", "Prime", "Minister", "President",
    "Indian", "World", "Global", "National", "International", "Security", "Health",
    "Sports", "Business", "Technology", "Climate", "Weather", "Energy", "Finance",
}

# Capitalized-phrase heuristic. Tokens cannot end with a period, so phrases never
# span sentence boundaries (e.g. "Narendra Modi. The government" -> "Narendra Modi").
_PHRASE_TOKEN = r"(?:[A-Z][a-zA-Z0-9&'-]*[A-Za-z0-9&']|[A-Z]{2,})"
_CAPPED_PHRASE_RE = re.compile(
    rf"(?<![A-Za-z0-9]){_PHRASE_TOKEN}(?:\s+(?:of|the|and|for|de|bin|von|al)\s+{_PHRASE_TOKEN}|\s+{_PHRASE_TOKEN})*"
)


def _contains_token(clean: str, lower_text: str, name: str) -> bool:
    """Phrase match using alphanumeric boundaries (handles names ending in punctuation like U.S.)."""
    if name in ACRONYMS or (name.isupper() and len(name) <= 6):
        boundary = r"(?<![A-Za-z0-9])" + re.escape(name) + r"(?![A-Za-z0-9])"
        return re.search(boundary, clean) is not None
    boundary = r"(?<![A-Za-z0-9])" + re.escape(name.lower()) + r"(?![A-Za-z0-9])"
    return re.search(boundary, lower_text) is not None


class EntityExtractor:
    """Extract named entities.

    Uses spaCy when ``spacy`` and ``en_core_web_sm`` are installed; otherwise a
    deterministic gazetteer plus capitalized-phrase heuristic. Both paths return
    canonical entity strings and typed details.
    """

    def __init__(self) -> None:
        self._nlp = None
        self.backend = "regex_gazetteer"
        try:
            import spacy  # type: ignore

            self._nlp = spacy.load("en_core_web_sm")
            self._nlp.max_length = 200_000
            self.backend = "spacy:en_core_web_sm"
        except Exception:  # spaCy/model not installed - expected in lightweight mode
            self._nlp = None

    def extract_detailed(self, text: str | None, limit: int = 25) -> list[dict[str, str]]:
        clean = strip_html(text or "")
        if not clean:
            return []
        found: dict[str, str] = {}
        if self._nlp is not None:
            try:
                doc = self._nlp(clean[:20_000])
                for ent in doc.ents:
                    if ent.label_ in {"GPE", "LOC", "ORG", "PERSON", "NORP", "FAC"}:
                        value = ent.text.strip(" .,'\"")
                        if not value or value.lower() in _NOT_ENTITIES or len(value) < 2:
                            continue
                        canonical = ALIASES.get(value.lower(), value)
                        found.setdefault(canonical, _label_to_type(ent.label_))
            except Exception:
                logger.exception("spaCy NER failed; using fallback")
        for name, label in self._fallback_extract(clean).items():
            found.setdefault(name, label)
        # Collapse abbreviations whose canonical name is already present ("US" + "United States").
        for key in list(found):
            canonical = ALIASES.get(key.lower())
            if canonical and canonical != key and canonical in found:
                found.pop(key, None)
        ordered = [{"text": k, "label": v} for k, v in found.items()]
        ordered.sort(key=lambda item: _first_position(clean, item["text"], item["label"]))
        return ordered[:limit]

    def extract(self, text: str | None, limit: int = 25) -> list[str]:
        return [e["text"] for e in self.extract_detailed(text, limit=limit)]

    def _fallback_extract(self, clean: str) -> dict[str, str]:
        found: dict[str, str] = {}
        lower_text = clean.lower()

        for canonical, label in GAZETTEER.items():
            if _contains_token(clean, lower_text, canonical):
                found.setdefault(canonical, label)

        for alias, canonical in ALIASES.items():
            if alias == canonical.lower():
                continue
            if _contains_token(clean, lower_text, alias if alias in ACRONYMS or alias.isupper() else alias):
                # For lowercase aliases like "modi", require capitalized form to avoid false hits.
                if alias.islower() and len(alias) > 3:
                    if re.search(r"\b" + re.escape(alias.capitalize()) + r"\b", clean) or re.search(
                        r"\b" + re.escape(alias.upper()) + r"\b", clean
                    ):
                        found.setdefault(canonical, GAZETTEER.get(canonical, "PERSON"))
                else:
                    found.setdefault(canonical, GAZETTEER.get(canonical, "ENTITY"))

        connectors = {"of", "the", "and", "for", "de", "bin", "von", "al"}
        for match in _CAPPED_PHRASE_RE.finditer(clean):
            phrase = match.group(0).strip(" .,'\"")
            if not phrase or phrase in _NOT_ENTITIES:
                continue
            words = phrase.split()
            # Trim leading/trailing stop words and lower-case connectors. This happens
            # before length checks so "Tuesday for India and China" becomes "India and China".
            while words and (words[0] in _NOT_ENTITIES or words[0].lower() in connectors):
                words.pop(0)
            while words and words[-1].lower() in connectors:
                words.pop()
            if not words:
                continue
            phrase = " ".join(words)
            if len(words) > 5:
                continue
            if len(words) == 1:
                word = words[0]
                if word in ACRONYMS or (word.isupper() and 2 <= len(word) <= 6 and word.isalpha()):
                    found.setdefault(word, GAZETTEER.get(word, "ORG"))
                continue
            meaningful = [
                w for w in words if w.lower() not in connectors and w not in _NOT_ENTITIES
            ]
            if len(meaningful) < 2:
                # A single meaningful word after trimming ("Pakistan At", "India Today"
                # where "Today" is a stop word) adds nothing over the gazetteer pass.
                continue

            # Possessives glue unrelated capitalized words together in headlines
            # ("Anupam Kher's Mumbai school"). Drop long chains, and normalise short
            # ones ("Rahul Gandhi's" -> "Rahul Gandhi") so they de-duplicate.
            if any(w.endswith(("'s", "’s")) for w in meaningful):
                if len(meaningful) > 2:
                    continue
                words = [re.sub(r"(?:'s|’s)$", "", w) for w in words]
                meaningful = [re.sub(r"(?:'s|’s)$", "", w) for w in meaningful]
                if len(meaningful) < 2:
                    continue
                phrase = " ".join(words)

            canonical = ALIASES.get(phrase.lower(), phrase)
            known_phrase_label = GAZETTEER.get(canonical) or GAZETTEER.get(phrase)
            if known_phrase_label:
                # The whole phrase is a known entity ("New Delhi", "Saudi Arabia", "Narendra Modi").
                if canonical.lower() not in {k.lower() for k in found}:
                    found.setdefault(canonical, known_phrase_label)
                continue

            # Phrases that merely glue a known entity to ordinary title-cased headline
            # words ("Pakistan Suicide", "Pakistan's Khyber") are noise — the known
            # entity itself is already recorded. Possessives are stripped for the check.
            stripped = [re.sub(r"(?:'s|’s)$", "", w) for w in meaningful]
            known_words = [
                w for w in stripped
                if w in GAZETTEER or w in ACRONYMS or w.upper() in ACRONYMS
            ]
            if len(known_words) == len(stripped):
                # Lists of already-recognised entities ("India and China", "NASA and ISRO")
                continue
            if known_words and len(stripped) <= 2 and (stripped[0] in GAZETTEER or stripped[0] in ACRONYMS):
                continue
            if canonical.lower() in {k.lower() for k in found}:
                continue
            found.setdefault(canonical, "Entity")
        return found


def _first_position(text: str, entity: str, label: str = "ENTITY") -> int:
    candidates = [entity, entity.lower(), entity.upper()]
    for alias, canonical in ALIASES.items():
        if canonical == entity:
            candidates.extend([alias, alias.upper(), alias.capitalize()])
    positions = [text.find(c) for c in candidates if text.find(c) >= 0]
    return min(positions) if positions else 10_000


def _label_to_type(label: str) -> str:
    return {
        "GPE": "COUNTRY",
        "LOC": "LOCATION",
        "ORG": "ORG",
        "PERSON": "PERSON",
        "NORP": "GROUP",
        "FAC": "FACILITY",
    }.get(label, "ENTITY")


@lru_cache(maxsize=1)
def get_entity_extractor() -> EntityExtractor:
    return EntityExtractor()
