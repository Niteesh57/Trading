"""
Market News Router (Finnhub API)
Provides endpoints for latest market news across categories with pagination.
"""

from fastapi import APIRouter, HTTPException, Query, Depends
from typing import Optional
from ..core.security import get_current_user
from ..services.news_service import get_paginated_market_news

router = APIRouter(
    prefix="/api/news",
    tags=["Market News"],
    dependencies=[Depends(get_current_user)]
)


@router.get("/market")
def get_market_news(
    category: str = Query("general", description="News category: general, merger, crypto, forex"),
    page: int = Query(1, ge=1, description="Page number for pagination"),
    limit: int = Query(15, ge=1, le=50, description="Number of items per page"),
    min_id: int = Query(0, ge=0, description="Finnhub minId to fetch news newer than this ID"),
    refresh: bool = Query(False, description="Bypass cache and fetch fresh articles")
):
    """
    Fetch latest market news articles from Finnhub API.
    Supports categories: general, merger, crypto, forex with pagination.
    """
    try:
        data = get_paginated_market_news(
            category=category,
            page=page,
            limit=limit,
            min_id=min_id,
            force_refresh=refresh
        )
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch market news: {str(e)}")
