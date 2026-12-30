"""Pydantic request/response schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class SourceBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    country: str
    region: str
    website_url: str


class SourceOut(SourceBrief):
    feed_url: str | None = None
    source_type: str
    integration_type: str
    enabled: bool
    status: str
    notes: str | None = None
    last_checked: datetime | None = None
    last_successful_collection: datetime | None = None
    last_error: str | None = None


class SourceStatusItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    country: str
    region: str
    website_url: str
    feed_url: str | None = None
    integration_type: str
    enabled: bool
    status: str
    last_checked: datetime | None = None
    last_successful_collection: datetime | None = None
    last_error: str | None = None
    notes: str | None = None
    article_count: int = 0


class SourceStatusResponse(BaseModel):
    sources: list[SourceStatusItem]
    summary: dict[str, int]
    latest_collection_at: datetime | None = None


class ArticleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    summary: str | None = None
    # Bounded attributed preview of stored article text (never the full body).
    content_excerpt: str | None = None
    # "extracted" (public article page), "feed_content" (publisher RSS body) or
    # an honest failure status when page extraction was attempted.
    content_status: str | None = None
    content_word_count: int = 0
    has_extracted_content: bool = False
    content_fetched_at: datetime | None = None
    url: str
    canonical_url: str
    author: str | None = None
    category: str
    language: str
    tags: list[str] | None = None
    thumbnail_url: str | None = None
    published_at: datetime
    collected_at: datetime
    source: SourceBrief
    duplicate_of_id: int | None = None
    is_duplicate: bool = False

    @field_validator("is_duplicate", mode="before")
    @classmethod
    def default_is_duplicate(cls, v: Any, info: Any) -> bool:
        if v is None:
            dup = info.data.get("duplicate_of_id")
            return dup is not None
        return bool(v)


class PaginatedArticles(BaseModel):
    items: list[ArticleOut]
    total: int
    page: int
    page_size: int
    pages: int


class SearchResult(ArticleOut):
    relevance_score: float = 0.0
    keyword_score: float = 0.0
    semantic_score: float = 0.0
    matched_terms: list[str] = Field(default_factory=list)


class SearchResponse(BaseModel):
    query: str
    normalized_query: str
    total: int
    page: int
    page_size: int
    pages: int
    mode: str
    semantic_available: bool
    fallback_used: bool
    threshold: float
    took_ms: float
    results: list[SearchResult]
    live_search_used: bool = False
    live_results_added: int = 0
    live_results_enriched: int = 0
    live_search_sources: list[str] = Field(default_factory=list)
    live_search_note: str | None = None


class KeyDevelopment(BaseModel):
    text: str
    publisher: str
    article_id: int
    url: str
    published_at: datetime | None = None


class SummarySource(BaseModel):
    article_id: int
    title: str
    publisher: str
    url: str
    published_at: datetime | None = None


class EventSummaryOut(BaseModel):
    event_id: int
    generated_by: str
    overview: str
    key_developments: list[KeyDevelopment]
    entities: list[str]
    caveats: str
    sources: list[SummarySource]
    # How many cited reports had full article text (extracted from the public
    # page or supplied by the publisher's RSS feed) available to the synthesis
    # prompt; the rest were grounded in publisher-provided summaries.
    full_text_sources: int = 0


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str | None = None
    category: str
    first_reported_at: datetime
    last_updated_at: datetime
    article_count: int
    publisher_count: int


class EventDetailOut(EventOut):
    articles: list[ArticleOut]
    summary: EventSummaryOut | None = None
    entities: list[str] = Field(default_factory=list)


class EventListResponse(BaseModel):
    items: list[EventOut]
    total: int
    page: int
    page_size: int
    pages: int


class PublisherCoverage(BaseModel):
    source_id: int
    source_name: str
    country: str
    article_count: int
    first_reported_at: datetime | None = None
    last_reported_at: datetime | None = None
    articles: list[ArticleOut]
    framing_keywords: list[str] = Field(default_factory=list)


class SharedClaim(BaseModel):
    text: str
    publishers: list[str]
    article_ids: list[int]
    sources: list[SummarySource]


class ExclusiveClaim(BaseModel):
    text: str
    publisher: str
    article_id: int
    url: str
    note: str = "Reported by a single publisher in the collected sample."


class DifferingAccount(BaseModel):
    topic_terms: list[str]
    accounts: list[KeyDevelopment]
    note: str


class CommonTopic(BaseModel):
    term: str
    publisher_count: int
    article_count: int
    publishers: list[str]


class TimelineItem(BaseModel):
    article_id: int
    title: str
    publisher: str
    published_at: datetime
    url: str


class ComparisonOut(BaseModel):
    event_id: int
    title: str
    generated_at: datetime
    disclaimer: str
    publishers: list[PublisherCoverage]
    common_topics: list[CommonTopic]
    shared_claims: list[SharedClaim]
    exclusive_claims: list[ExclusiveClaim]
    differing_accounts: list[DifferingAccount]
    timeline: list[TimelineItem]
    entities: list[str]


class TrendingArticle(BaseModel):
    id: int
    title: str
    publisher: str
    url: str
    published_at: datetime
    category: str


class TrendingTopic(BaseModel):
    topic: str
    article_count: int
    publisher_count: int
    score: float
    category: str
    latest_at: datetime | None = None
    publishers: list[str] = Field(default_factory=list)
    articles: list[TrendingArticle] = Field(default_factory=list)


class TrendingResponse(BaseModel):
    window_hours: int
    generated_at: datetime
    topics: list[TrendingTopic]


class AnalyticsResponse(BaseModel):
    total_articles: int
    articles_last_24h: int
    total_events: int
    total_sources: int
    active_sources: int
    unavailable_sources: int
    bookmarks_note: str = "Bookmarks are stored per authenticated user."
    by_source: list[dict[str, Any]]
    by_category: list[dict[str, Any]]
    timeline: list[dict[str, Any]]
    latest_collected_at: datetime | None = None
    latest_published_at: datetime | None = None
    articles_with_content: int = 0
    top_entities: list[dict[str, Any]] = Field(default_factory=list)


# ---- Auth ----


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ---- Bookmarks ----


class BookmarkCreate(BaseModel):
    article_id: int = Field(gt=0)


class BookmarkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    article_id: int
    created_at: datetime
    article: ArticleOut


# ---- Admin ----


class CollectRequest(BaseModel):
    source_slugs: list[str] | None = None


class ReprocessRequest(BaseModel):
    recompute_embeddings: bool = True
    detect_duplicates: bool = True
    rebuild_events: bool = True
    enrich_content: bool = False


class SearchMode(str):
    HYBRID = "hybrid"
    KEYWORD = "keyword"
    SEMANTIC = "semantic"


SearchModeLiteral = Literal["hybrid", "keyword", "semantic"]


# ---- AI-assisted live web news search ----


class AINewsSearchRequest(BaseModel):
    query: str = Field(min_length=2, max_length=300)
    max_results: int | None = Field(
        default=None,
        ge=3,
        le=10,
        description="How many live web results to give the model (3-10). Uses the server default when omitted.",
    )

    @field_validator("query")
    @classmethod
    def clean_query(cls, value: str) -> str:
        cleaned = " ".join((value or "").split())
        if len(cleaned) < 2:
            raise ValueError("Enter a search query with at least 2 characters.")
        return cleaned


class AINewsWebSource(BaseModel):
    title: str
    url: str
    domain: str
    snippet: str | None = None


class AINewsSearchResponse(BaseModel):
    query: str
    answer: str
    generated_by: str
    provider: str
    model: str
    web_access: bool = True
    web_search_engine: str
    max_results: int
    sources: list[AINewsWebSource] = Field(default_factory=list)
    caveats: str
    cached: bool = False
    took_ms: float
    searched_at: datetime


class AINewsStatusResponse(BaseModel):
    available: bool
    provider: str
    model: str | None = None
    web_access: bool = False
    web_access_supported: bool = False
    web_search_engine: str
    reason: str | None = None
    default_max_results: int
    max_results: int
    cache_ttl_seconds: int
