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
    max_articles_per_feed: int = 40
    collection_max_workers: int = 4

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
