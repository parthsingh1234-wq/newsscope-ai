"""Cross-media coverage comparison for an event cluster.

All outputs are derived from collected article titles and publisher-provided
summaries. The module never labels a publisher as biased; it surfaces shared
claims, single-source claims, differing figures and framing vocabulary with
links to every supporting article.
"""
from __future__ import annotations

import math
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from difflib import SequenceMatcher

from sqlalchemy.orm import Session

from app.models.models import Article, Event
from app.processing.entities import get_entity_extractor
from app.processing.summarizer import load_event_articles
from app.processing.text import clean_summary, ensure_utc, split_sentences, strip_html, tokenize
from app.schemas.schemas import (
    CommonTopic,
    ComparisonOut,
    DifferingAccount,
    ExclusiveClaim,
    KeyDevelopment,
    PublisherCoverage,
    SharedClaim,
    SummarySource,
    TimelineItem,
)

DISCLAIMER = (
    "Automated comparison of the collected sample only. It highlights differences in "
    "what was reported and how it was worded; it does not rate or label any publisher "
    "as biased. Verify every claim with the linked original sources."
)

# Note: uses lookarounds rather than a trailing \b because suffixes like "%" are not
# word characters ("10%" would never end on a word boundary).
NUMBER_RE = re.compile(
    r"(?<![\w])\d[\d,]*(?:\.\d+)?(?:\s?(?:%|percent|per\s?cent|million|billion|thousand|crore|lakh|km|kg))?(?![\w])",
    re.I,
)


def _normalize_number(token: str) -> str:
    value = token.replace(" ", "").lower().replace("percent", "%").replace("percent", "%")
    return value
NEGATION_RE = re.compile(r"\b(not|no|never|denied|denies|deny|refused|rejected|without|failed to|did not|does not|has not|have not|isn't|wasn't|didn't|doesn't|won't|can't|cannot)\b", re.I)

GENERIC_TERMS = {
    "news", "latest", "update", "updates", "live", "video", "watch", "today", "yesterday",
    "tomorrow", "week", "year", "years", "month", "days", "time", "people", "person",
    "world", "india", "indian", "said", "says", "told", "reported", "according", "amid",
    "after", "before", "over", "into", "from", "with", "that", "this", "will", "would",
    "could", "should", "have", "has", "had", "been", "being", "were", "was", "are", "is",
    "its", "their", "his", "her", "they", "them", "also", "more", "most", "than", "then",
    "about", "first", "last", "new", "top", "big", "may", "might", "can", "not", "but",
    "for", "and", "the", "a", "an", "of", "to", "in", "on", "at", "by", "as", "or", "if",
    "breaking", "explained", "opinion", "analysis", "exclusive", "report", "reports",
}


@dataclass
class Claim:
    text: str
    article_id: int
    publisher: str
    source_id: int
    url: str
    published_at: datetime
    tokens: set[str] = field(default_factory=set)
    numbers: set[str] = field(default_factory=set)
    has_negation: bool = False
    from_summary: bool = True

    def __post_init__(self) -> None:
        self.tokens = _significant_tokens(self.text)
        self.numbers = {_normalize_number(m.group(0)) for m in NUMBER_RE.finditer(self.text)}
        self.has_negation = bool(NEGATION_RE.search(self.text))


def _significant_tokens(text: str) -> set[str]:
    return {t for t in tokenize(text) if len(t) >= 3 and t not in GENERIC_TERMS}


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def _text_similarity(a: Claim, b: Claim) -> float:
    jac = _jaccard(a.tokens, b.tokens)
    if jac == 0:
        return 0.0
    seq = SequenceMatcher(None, a.text.lower(), b.text.lower()).ratio()
    return max(jac, seq * 0.9)


def _extract_claims(articles: list[Article]) -> list[Claim]:
    claims: list[Claim] = []
    seen_texts: set[str] = set()
    for article in articles:
        sentences = split_sentences(article.summary)
        picked: list[tuple[str, bool]] = [(s, True) for s in sentences[:3]]
        if not picked:
            picked = [(strip_html(article.title), False)]
        for text, from_summary in picked:
            text = clean_summary(text, max_chars=320)
            # Include numeric tokens in the dedupe key: two sentences that differ only in
            # a figure ("10%" vs "12%") are exactly what differing_accounts must surface.
            norm = " ".join(re.findall(r"[a-z0-9]+", text.lower())[:16])
            if not text or not norm or norm in seen_texts:
                continue
            seen_texts.add(norm)
            claims.append(
                Claim(
                    text=text,
                    article_id=article.id,
                    publisher=article.source.name,
                    source_id=article.source_id,
                    url=article.url,
                    published_at=article.published_at,
                    from_summary=from_summary,
                )
            )
    return claims


def _shared_claims(
    claims: list[Claim],
    title_by_id: dict[int, str],
    threshold: float = 0.46,
    limit: int = 8,
) -> list[SharedClaim]:
    n = len(claims)
    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(x: int, y: int) -> None:
        rx, ry = find(x), find(y)
        if rx != ry:
            parent[ry] = rx

    for i in range(n):
        for j in range(i + 1, n):
            if claims[i].source_id == claims[j].source_id:
                continue
            if len(claims[i].tokens) < 3 or len(claims[j].tokens) < 3:
                continue
            if _text_similarity(claims[i], claims[j]) >= threshold:
                union(i, j)

    groups: dict[int, list[Claim]] = defaultdict(list)
    for i in range(n):
        groups[find(i)].append(claims[i])

    shared: list[SharedClaim] = []
    for group in groups.values():
        sources_by_publisher: dict[str, list[Claim]] = defaultdict(list)
        for claim in group:
            sources_by_publisher[claim.publisher].append(claim)
        if len(sources_by_publisher) < 2:
            continue
        # Representative text: prefer the longest summary-based claim (closest to complete wording)
        candidates = sorted(group, key=lambda c: (c.from_summary, len(c.text)), reverse=True)
        representative = candidates[0]
        seen_articles: set[int] = set()
        source_refs: list[SummarySource] = []
        article_ids: list[int] = []
        for claim in group:
            if claim.article_id in seen_articles:
                continue
            seen_articles.add(claim.article_id)
            article_ids.append(claim.article_id)
            source_refs.append(
                SummarySource(
                    article_id=claim.article_id,
                    title=title_by_id.get(claim.article_id, ""),
                    publisher=claim.publisher,
                    url=claim.url,
                    published_at=claim.published_at,
                )
            )
        shared.append(
            SharedClaim(
                text=representative.text,
                publishers=sorted(sources_by_publisher.keys()),
                article_ids=sorted(article_ids),
                sources=source_refs,
            )
        )
    shared.sort(key=lambda c: (len(c.publishers), len(c.article_ids)), reverse=True)
    return shared[:limit]


def _exclusive_claims(
    claims: list[Claim],
    limit: int = 8,
) -> list[ExclusiveClaim]:
    exclusive: list[ExclusiveClaim] = []
    seen: set[str] = set()
    # Prefer summary sentences with more distinctive content
    ordered = sorted(claims, key=lambda c: (c.from_summary, -len(c.tokens)), reverse=True)
    for claim in ordered:
        if len(claim.tokens) < 4:
            continue
        # A claim is single-source only if no other publisher has a matching claim.
        similar_other = False
        for other in claims:
            if other.source_id == claim.source_id:
                continue
            if len(other.tokens) < 3:
                continue
            if _text_similarity(claim, other) >= 0.46:
                similar_other = True
                break
        if similar_other:
            continue
        norm = " ".join(sorted(claim.tokens)[:8])
        if norm in seen:
            continue
        seen.add(norm)
        exclusive.append(
            ExclusiveClaim(
                text=claim.text,
                publisher=claim.publisher,
                article_id=claim.article_id,
                url=claim.url,
            )
        )
        if len(exclusive) >= limit:
            break
    return exclusive


def _differing_accounts(claims: list[Claim], limit: int = 6) -> list[DifferingAccount]:
    results: list[DifferingAccount] = []
    used_pairs: set[tuple[int, int]] = set()
    n = len(claims)
    for i in range(n):
        for j in range(i + 1, n):
            a, b = claims[i], claims[j]
            if a.source_id == b.source_id:
                continue
            pair = (min(a.article_id, b.article_id), max(a.article_id, b.article_id))
            if pair in used_pairs:
                continue
            if len(a.tokens) < 4 or len(b.tokens) < 4:
                continue
            jac = _jaccard(a.tokens, b.tokens)
            if jac < 0.32:
                continue
            shared_tokens = a.tokens & b.tokens
            if len(shared_tokens) < 3:
                continue
            numbers_differ = bool(a.numbers) and bool(b.numbers) and a.numbers != b.numbers
            negation_differs = a.has_negation != b.has_negation and jac >= 0.45
            if not (numbers_differ or negation_differs):
                continue
            # Avoid pairing identical wording (syndicated copy)
            if _text_similarity(a, b) >= 0.93 and not numbers_differ and not negation_differs:
                continue
            used_pairs.add(pair)
            topic_terms = sorted(shared_tokens)[:5]
            if numbers_differ:
                note = (
                    "These reports overlap in subject but mention different figures or "
                    "quantities. This is an automated text comparison, not a judgment on "
                    "which account is correct."
                )
            else:
                note = (
                    "These reports share subject matter but differ in negation or denial "
                    "wording. Read both linked sources to assess the discrepancy."
                )
            results.append(
                DifferingAccount(
                    topic_terms=topic_terms,
                    accounts=[
                        KeyDevelopment(
                            text=a.text,
                            publisher=a.publisher,
                            article_id=a.article_id,
                            url=a.url,
                            published_at=a.published_at,
                        ),
                        KeyDevelopment(
                            text=b.text,
                            publisher=b.publisher,
                            article_id=b.article_id,
                            url=b.url,
                            published_at=b.published_at,
                        ),
                    ],
                    note=note,
                )
            )
            if len(results) >= limit:
                return results
    return results


def _framing_keywords(articles: list[Article]) -> dict[int, list[str]]:
    publisher_tokens: dict[int, Counter[str]] = defaultdict(Counter)
    for article in articles:
        tokens = tokenize(f"{article.title} {strip_html(article.summary or '')}")
        for token in tokens:
            if len(token) >= 4 and token not in GENERIC_TERMS:
                publisher_tokens[article.source_id][token] += 1

    all_publishers = list(publisher_tokens.keys())
    result: dict[int, list[str]] = {}
    for publisher in all_publishers:
        counts = publisher_tokens[publisher]
        scored: list[tuple[float, str]] = []
        for term, tf in counts.items():
            others_with_term = sum(
                1 for other in all_publishers if other != publisher and term in publisher_tokens[other]
            )
            distinctiveness = 1.0 - (others_with_term / max(1, len(all_publishers) - 1)) if len(all_publishers) > 1 else 1.0
            score = (1.0 + math.log1p(tf)) * (0.35 + 0.65 * distinctiveness)
            if others_with_term == len(all_publishers) - 1 and len(all_publishers) > 2:
                score *= 0.3  # completely universal words are not distinctive
            scored.append((score, term))
        scored.sort(reverse=True)
        result[publisher] = [term for _, term in scored[:6]]
    return result


def _common_topics(articles: list[Article], limit: int = 12) -> list[CommonTopic]:
    extractor = get_entity_extractor()
    term_publishers: dict[str, set[int]] = defaultdict(set)
    term_articles: dict[str, set[int]] = defaultdict(set)
    display: dict[str, str] = {}

    for article in articles:
        text = f"{article.title} {strip_html(article.summary or '')}"
        for entity in extractor.extract(text, limit=12):
            key = entity.lower()
            display.setdefault(key, entity)
            term_publishers[key].add(article.source_id)
            term_articles[key].add(article.id)
        for token in set(tokenize(text)):
            if len(token) >= 4 and token not in GENERIC_TERMS:
                display.setdefault(token, token.capitalize())
                term_publishers[token].add(article.source_id)
                term_articles[token].add(article.id)

    # Merge case-insensitive keyword duplicates that equal an entity (e.g., "india").
    # Topics present across every publisher (e.g. "India", "China") are intentionally
    # kept: they show what the whole sample is about.
    topics: list[CommonTopic] = []
    for key, pubs in term_publishers.items():
        if len(pubs) < 2:
            continue
        article_count = len(term_articles[key])
        publishers = sorted({a.source.name for a in articles if a.source_id in pubs and key in f"{a.title} {strip_html(a.summary or '')}".lower()})
        if len(publishers) < 2:
            publishers = sorted({a.source.name for a in articles if a.source_id in pubs})
        topics.append(
            CommonTopic(
                term=display[key],
                publisher_count=len(pubs),
                article_count=article_count,
                publishers=publishers,
            )
        )
    topics.sort(key=lambda t: (t.publisher_count, t.article_count, len(t.term)), reverse=True)
    return topics[:limit]


def analyze_event_coverage(session: Session, event: Event) -> ComparisonOut:
    links = load_event_articles(session, event.id)
    articles = [article for _, article in links]

    by_source: dict[int, list[Article]] = defaultdict(list)
    for article in articles:
        by_source[article.source_id].append(article)

    framing = _framing_keywords(articles)
    publisher_coverage: list[PublisherCoverage] = []
    for source_id, items in by_source.items():
        items_sorted = sorted(items, key=lambda a: ensure_utc(a.published_at))
        source = items_sorted[0].source
        publisher_coverage.append(
            PublisherCoverage(
                source_id=source_id,
                source_name=source.name,
                country=source.country,
                article_count=len(items_sorted),
                first_reported_at=items_sorted[0].published_at,
                last_reported_at=items_sorted[-1].published_at,
                articles=items_sorted,
                framing_keywords=framing.get(source_id, []),
            )
        )
    publisher_coverage.sort(key=lambda p: (p.first_reported_at or datetime.max.replace(tzinfo=timezone.utc)))

    claims = _extract_claims(articles)
    title_by_id = {a.id: a.title for a in articles}
    shared = _shared_claims(claims, title_by_id)
    exclusive = _exclusive_claims(claims)
    differing = _differing_accounts(claims)
    topics = _common_topics(articles)

    timeline = [
        TimelineItem(
            article_id=a.id,
            title=a.title,
            publisher=a.source.name,
            published_at=a.published_at,
            url=a.url,
        )
        for a in sorted(articles, key=lambda a: ensure_utc(a.published_at))
    ]
    combined_text = " ".join(f"{a.title} {strip_html(a.summary or '')}" for a in articles)
    entities = get_entity_extractor().extract(combined_text, limit=15)

    return ComparisonOut(
        event_id=event.id,
        title=event.title,
        generated_at=datetime.now(timezone.utc),
        disclaimer=DISCLAIMER,
        publishers=publisher_coverage,
        common_topics=topics,
        shared_claims=shared,
        exclusive_claims=exclusive,
        differing_accounts=differing,
        timeline=timeline,
        entities=entities,
    )
