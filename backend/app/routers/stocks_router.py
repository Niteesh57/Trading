from fastapi import APIRouter, Query, HTTPException, Depends
from typing import Optional
from ..core.security import get_current_user
from ..db.database import (
    search_stocks,
    get_indices,
    get_index_constituents,
    get_market_cap_tiers,
    get_stocks_by_tier,
    get_stock_profile
)

router = APIRouter(
    prefix="/api/stocks",
    tags=["Stocks Database"],
    dependencies=[Depends(get_current_user)]
)

@router.get("/search")
def search_stocks_endpoint(
    q: str = Query(..., min_length=1, description="Ticker symbol or company name prefix/keyword"),
    limit: int = Query(25, ge=1, le=100)
):
    """Search US stocks from the SQLite database."""
    results = search_stocks(q, limit=limit)
    return {
        "query": q,
        "count": len(results),
        "results": results
    }

@router.get("/indices")
def get_indices_endpoint():
    """List benchmark indices (S&P 500, Nasdaq 100, Dow 30, S&P 400, S&P 600) with counts."""
    indices = get_indices()
    return {"indices": indices}

@router.get("/index/{index_id}")
def get_index_constituents_endpoint(
    index_id: str,
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0)
):
    """Get active constituents for a benchmark index (e.g. SP500, NASDAQ100, DJIA, SP400, SP600)."""
    data = get_index_constituents(index_id, limit=limit, offset=offset)
    return data

@router.get("/tiers")
def get_tiers_endpoint():
    """Get summary of stocks across market cap tiers (MEGA, LARGE, MID, SMALL, MICRO, NANO)."""
    tiers = get_market_cap_tiers()
    return {"tiers": tiers}

@router.get("/tier/{tier_code}")
def get_stocks_by_tier_endpoint(
    tier_code: str,
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0)
):
    """Get top stocks within a market cap tier."""
    data = get_stocks_by_tier(tier_code, limit=limit, offset=offset)
    return data

@router.get("/profile/{symbol}")
def get_stock_profile_endpoint(symbol: str):
    """Get local database snapshot profile for a symbol."""
    profile = get_stock_profile(symbol)
    if not profile:
        raise HTTPException(status_code=404, detail=f"Stock {symbol} not found in database")
    return profile
