"""Application configuration loaded from environment variables."""
from __future__ import annotations

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # General
    app_name: str = "NewsScope AI"
    app_version: str = "1.0.0"
    environment: str = "development"
    log_level: str = "INFO"
    api_prefix: str = ""
    auto_create_tables: bool = True
    seed_sources_on_startup: bool = True

    # Database
    database_url: str = "sqlite:///./newsscope.db"
    db_pool_size: int = 5
    db_max_overflow: int = 5
    db_pool_recycle: int = 300

    # Security
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    admin_api_key: str = ""
    jwt_secret: str = "change-me-in-production-use-a-long-random-string"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24 * 7
    rate_limit_requests: int = 240
    rate_limit_window_seconds: int = 60

    # Collection
    collection_timeout_seconds: float = 15.0
    collection_retries: int = 2
    collection_user_agent: str = (
        "NewsScopeAI/1.0 (news research aggregator; respects robots.txt and rate limits)"
    )
    max_articles_per_feed: int = 50
    collection_max_workers: int = 6

    # On-demand refresh triggered when the web app is opened or reloaded.
    # A full sweep takes minutes (feeds, enrichment, embeddings, clustering), so
    # the cooldown keeps reloads from running that pipeline back-to-back while
    # the scheduled 30-minute collection still keeps coverage current.
    refresh_cooldown_seconds: int = 900

    # Public article-page content enrichment. Fetches only pages linked from
    # collected feeds, respects robots.txt, rate-limits per publisher, never
    # bypasses paywalls/logins, and degrades gracefully to the RSS summary.
    content_enrichment_enabled: bool = True
    content_max_articles_per_run: int = 240
    content_max_age_hours: int = 168
    content_retry_failed_hours: int = 12
    content_timeout_seconds: float = 20.0
    content_request_delay_seconds: float = 0.8
    content_max_workers: int = 8
    # Longer public article bodies are stored for richer embeddings and AI
    # grounding. The API still returns only a bounded attributed preview.
    content_max_chars: int = 60000
    content_min_chars: int = 250
    content_max_response_bytes: int = 12_000_000

    # Live global web news search (public RSS search feeds: Bing News + Google News).
    live_search_enabled: bool = True
    live_search_timeout_seconds: float = 10.0
    live_search_max_results: int = 25
    live_search_enrich_limit: int = 6
    live_search_cache_ttl_seconds: int = 600

    # Embeddings / NLP
    embedding_mode: str = "lightweight"  # lightweight | sentence_transformers
    embedding_model: str = "all-MiniLM-L6-v2"
    embedding_dimensions: int = 384
    search_max_candidates: int = 4000
    search_default_threshold: float = 0.08
    search_default_mode: str = "hybrid"  # hybrid | keyword | semantic

    # Clustering
    cluster_distance_threshold: float = 0.42
    cluster_time_window_hours: int = 72
    cluster_window_days: int = 7
    cluster_min_articles: int = 2
    cluster_min_publishers: int = 2
    near_duplicate_threshold: float = 0.965

    # Trending
    trending_window_hours: int = 48

    # AI provider (optional). "none" keeps everything local and extractive.
    # "ollama" talks to Ollama's OpenAI-compatible /v1 endpoint (AI_BASE_URL).
    ai_provider: str = "none"  # none | openrouter | ollama | openai | gemini | openai_compatible
    ai_api_key: str = ""
    ai_model: str = "gpt-4o-mini"
    ai_base_url: str = "https://api.openai.com/v1"
    ai_timeout_seconds: float = 30.0

    # AI-assisted news search: OpenRouter's "web" plugin gives the configured
    # model live internet search results and URL citations. This is separate
    # from the archive-grounded summaries above. For non-native models such as
    # Nemotron, OpenRouter powers the web plugin with Exa and bills the search
    # to OpenRouter credits even when the model slug ends in ":free".
    ai_news_web_search_enabled: bool = True
    ai_news_default_max_results: int = 8
    ai_news_max_results: int = 10
    ai_news_max_tokens: int = 1800
    ai_news_timeout_seconds: float = 120.0
    ai_news_cache_ttl_seconds: int = 300

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        return origins or ["http://localhost:5173"]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() in {"production", "prod"}


@lru_cache
def get_settings() -> Settings:
    return Settings()
