"""AI-assisted live web news search endpoints."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, status

from app.schemas.schemas import (
    AINewsSearchRequest,
    AINewsSearchResponse,
    AINewsStatusResponse,
)
from app.services.ai_news import (
    AINewsUnavailableError,
    get_ai_news_status,
    search_news_with_ai,
)
from app.services.ai_provider import AIProviderError

router = APIRouter(prefix="/ai/news", tags=["ai-news"])


@router.get("/status", response_model=AINewsStatusResponse)
def ai_news_status() -> AINewsStatusResponse:
    """Whether OpenRouter's internet-backed news search is ready on this server."""
    return get_ai_news_status()


@router.post("/search", response_model=AINewsSearchResponse)
def ai_news_search(payload: AINewsSearchRequest) -> AINewsSearchResponse:
    """Search the live web through OpenRouter and return the model's cited briefing.

    Unlike the archive-grounded summaries elsewhere in NewsScope AI, this calls
    OpenRouter's web search plugin (giving the model internet access) and surfaces
    upstream provider errors directly instead of falling back to local text.
    """
    try:
        return search_news_with_ai(payload.query, payload.max_results)
    except AINewsUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except AIProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Web search failed: {exc}",
        ) from exc
