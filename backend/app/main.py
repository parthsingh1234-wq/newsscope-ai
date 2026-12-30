"""NewsScope AI FastAPI application entry point."""
from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import func, select, text

from app.api.routes import ai_news, admin, analytics, articles, auth, bookmarks, events, refresh, search, sources, trending
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.core.rate_limit import SlidingWindowRateLimiter
from app.database.seed import seed_sources
from app.database.session import SessionLocal, init_db
from app.models.models import Article, Event, Source
from app.processing.embeddings import get_embedding_service
from app.schemas.schemas import SourceStatusResponse
from app.services.ai_provider import ai_status
from app.services.analytics import get_source_status

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging()
    settings = get_settings()
    logger.info("Starting %s v%s (%s)", settings.app_name, settings.app_version, settings.environment)
    if settings.auto_create_tables:
        try:
            init_db()
        except Exception:
            logger.exception("Database initialization failed during startup")
    if settings.seed_sources_on_startup:
        try:
            with SessionLocal() as db:
                seed_sources(db)
        except Exception:
            logger.exception("Source seeding failed during startup")
    yield
    logger.info("Shutting down %s", settings.app_name)


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging()
    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "AI-powered news aggregation, semantic search and cross-media analysis. "
            "Tagline: See the complete picture."
        ),
        lifespan=lifespan,
    )

    limiter = SlidingWindowRateLimiter(
        max_requests=settings.rate_limit_requests,
        window_seconds=settings.rate_limit_window_seconds,
    )
    app.state.rate_limiter = limiter

    @app.middleware("http")
    async def rate_limit_middleware(request: Request, call_next):
        if request.method == "OPTIONS" or request.url.path in {"/", "/health", "/docs", "/redoc", "/openapi.json"}:
            return await call_next(request)
        client_host = request.client.host if request.client else "unknown"
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            client_host = forwarded.split(",")[0].strip() or client_host
        allowed, retry_after = limiter.allow(client_host)
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please retry shortly."},
                headers={"Retry-After": str(retry_after)},
            )
        start = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Process-Time"] = f"{time.perf_counter() - start:.4f}"
        return response

    # CORS is added last so it wraps the rate-limit middleware and adds headers to 429s too.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=settings.cors_origin_list != ["*"],
        allow_methods=["GET", "POST", "DELETE", "OPTIONS", "PUT", "PATCH"],
        allow_headers=["*"],
        expose_headers=["X-Process-Time", "Retry-After"],
    )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected server error occurred. Please try again later."},
        )

    @app.get("/", tags=["system"])
    def root() -> dict:
        s = get_settings()
        return {
            "name": s.app_name,
            "tagline": "See the complete picture.",
            "version": s.app_version,
            "status": "ok",
            "docs": "/docs",
            "health": "/health",
            "endpoints": [
                "/articles",
                "/articles/{article_id}",
                "/search?q=",
                "/events",
                "/events/{event_id}",
                "/events/{event_id}/comparison",
                "/trending",
                "/sources",
                "/sources/status",
                "/analytics",
                "/auth/register",
                "/auth/login",
                "/auth/me",
                "/bookmarks",
                "/feed/refresh",
                "/feed/refresh/status",
                "/ai/news/status",
                "/ai/news/search",
                "/admin/collect",
                "/admin/reprocess",
            ],
        }

    @app.get("/health", tags=["system"])
    def health():
        s = get_settings()
        payload: dict = {
            "status": "ok",
            "app": s.app_name,
            "version": s.app_version,
            "environment": s.environment,
            "timestamp": time.time(),
            "dependencies": {},
        }
        db_ok = False
        try:
            with SessionLocal() as db:
                db.execute(text("SELECT 1"))
                db_ok = True
                payload["dependencies"]["database"] = {
                    "status": "ok",
                    "articles": int(db.scalar(select(func.count(Article.id))) or 0),
                    "events": int(db.scalar(select(func.count(Event.id))) or 0),
                    "sources": int(db.scalar(select(func.count(Source.id))) or 0),
                    "articles_with_content": int(
                        db.scalar(
                            select(func.count(Article.id)).where(
                                Article.content.is_not(None), func.length(Article.content) > 0
                            )
                        )
                        or 0
                    ),
                }
        except Exception as exc:
            payload["dependencies"]["database"] = {
                "status": "error",
                "error": f"{type(exc).__name__}: {exc}",
            }
        try:
            payload["dependencies"]["embeddings"] = get_embedding_service().info()
        except Exception as exc:
            payload["dependencies"]["embeddings"] = {"status": "error", "error": str(exc)}
        payload["dependencies"]["ai_provider"] = ai_status()
        payload["status"] = "ok" if db_ok else "degraded"
        if not db_ok:
            return JSONResponse(status_code=503, content=payload)
        return payload

    app.include_router(auth.router)
    app.include_router(articles.router)
    app.include_router(search.router)
    app.include_router(events.router)
    app.include_router(trending.router)
    app.include_router(sources.router)
    app.include_router(analytics.router)
    app.include_router(bookmarks.router)
    app.include_router(refresh.router)
    app.include_router(ai_news.router)
    app.include_router(admin.router)
    return app


app = create_app()
