from fastapi import APIRouter, Query, HTTPException, Depends
from typing import Optional
from ..core.security import get_current_user
from ..services.indices_service import (
    get_all_indices_summary,
    get_market_status,
    get_index_history,
    get_index_options,
    get_index_performance_analysis,
    get_index_constituents_list,
    warm_up_indices_cache,
    INDEX_CONFIG
)
from ..services.screener_service import (
    get_market_movers,
    get_sector_movers,
    get_sectors_and_themes_overview,
    get_industry_intelligence,
)

router = APIRouter(
    prefix="/api/indices",
    tags=["Benchmark Indices Intelligence"],
    dependencies=[Depends(get_current_user)]
)


@router.get("/movers")
def get_market_movers_endpoint(
    count: int = Query(15, ge=1, le=50, description="Number of gainers and losers to return"),
    refresh: bool = Query(False, description="Bypass cache")
):
    """
    Get top US market gainers and losers directly from Yahoo Finance screener.
    Pre-filters for price >= $5, volume > 15k, and market cap >= $2B to avoid penny stocks.
    """
    return get_market_movers(count=count, force_refresh=refresh)


@router.get("/sectors")
def get_sectors_overview_endpoint(
    refresh: bool = Query(False, description="Bypass cache")
):
    """
    Get real-time performance and weights for 11 official GICS sectors + key thematics (Semiconductors, AI, Biotech, Cyber).
    Batch-fetched in a single sub-second call. Guarantees 0 duplicate sectors.
    """
    return get_sectors_and_themes_overview(force_refresh=refresh)


@router.get("/sector/{sector_name}/movers")
def get_sector_movers_endpoint(
    sector_name: str,
    count: int = Query(10, ge=1, le=50),
    refresh: bool = Query(False, description="Bypass cache")
):
    """
    Get top gainers and losers for a specific sector or theme
    (e.g. Technology, Semiconductors, Artificial Intelligence, Healthcare, Biotech & Pharma, Financial Services, Energy).
    """
    return get_sector_movers(sector_name, count=count, force_refresh=refresh)


@router.get("/industry/{industry_key}")
def get_industry_endpoint(industry_key: str):
    """Get top performing and top growth companies for an industry from Yahoo Finance Industry API."""
    return get_industry_intelligence(industry_key)


@router.get("/summary")
def get_indices_summary_endpoint(refresh: bool = Query(False, description="Force refresh summary bypassing 30-min cache")):
    """
    Get live quote summary, 5-day sparklines, constituent counts, and market open/closed status
    for all major benchmark indices (S&P 500, Nasdaq-100, Dow 30, MidCap 400, SmallCap 600, VIX).
    Cached for 30 minutes in database to prevent unnecessary API calls.
    """
    summary = get_all_indices_summary(force_refresh=refresh)
    return summary


@router.get("/status")
def get_market_status_endpoint():
    """Get current US market status (REGULAR, PRE, POST, CLOSED) in US Eastern Time."""
    status = get_market_status()
    return status


@router.get("/{index_id}/history")
def get_index_history_endpoint(
    index_id: str,
    period: str = Query("6mo", description="Range: 1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, max"),
    interval: str = Query("1d", description="Bar interval: 1m, 5m, 15m, 1h, 1d, 1wk")
):
    """
    Get historical OHLCV candlestick data and full technical indicators (RSI, MACD, Bollinger Bands, Moving Averages)
    for a benchmark index (e.g. SP500, NASDAQ100, DJIA, SP400, SP600).
    """
    idx = index_id.upper()
    data = get_index_history(idx, period=period, interval=interval)
    if "error" in data:
        raise HTTPException(status_code=404, detail=data["error"])
    return data


@router.get("/{index_id}/options")
def get_index_options_endpoint(
    index_id: str,
    expiration: Optional[str] = Query(None, description="Expiration date (YYYY-MM-DD)"),
    underlying: str = Query("index", description="'index' for cash-settled (^SPX, ^NDX, DIA) or 'etf' for proxy (SPY, QQQ, DIA)")
):
    """
    Get option chain for a benchmark index.
    Defaults to primary liquid index options (^SPX, ^NDX, DIA, IJH, IJR) with ETF proxy toggle.
    """
    idx = index_id.upper()
    data = get_index_options(idx, expiration=expiration, underlying_type=underlying)
    if "error" in data and not data.get("expirations"):
        raise HTTPException(status_code=404, detail=data["error"])
    return data


@router.get("/warmup")
def warmup_indices_endpoint():
    """
    Warmup endpoint called by Google Cloud Scheduler or deployment hooks
    to pre-warm indices cache and prevent cold-start latency on Cloud Run.
    """
    res = warm_up_indices_cache()
    return {"status": "ok", "warmup": res}


@router.get("/{index_id}/analysis")
def get_index_analysis_endpoint(
    index_id: str,
    refresh: bool = Query(False, description="Force refresh live quotes bypassing cache"),
    include_all: bool = Query(False, description="Include full constituent objects array (default False for slim 12KB payload)")
):
    """
    Comprehensive performance analysis:
    - Market Breadth: Advancers, Decliners, Unchanged, A/D Ratio
    - Top 10 Drag: Losers dragging index down with exact % loss and weighted contribution
    - Top 10 Boost: Gainers lifting index up with exact % gain and weighted contribution
    - Top 10 % Losers and % Gainers
    - Sector Heatmap: Average return and advance/decline distribution per sector
    - Automated Algorithmic Market Insights
    - Zero blocking latency via Stale-While-Revalidate (SWR)
    """
    idx = index_id.upper()
    data = get_index_performance_analysis(idx, force_refresh=refresh, include_all=include_all)
    if "error" in data and not data.get("is_volatility_index") and not data.get("total_constituents"):
        raise HTTPException(status_code=404, detail=data["error"])
    return data


@router.get("/{index_id}/constituents")
def get_index_constituents_endpoint(
    index_id: str,
    status: str = Query("all", description="Filter by status: 'all', 'losers', 'gainers'"),
    sector: str = Query("All", description="Filter by sector or 'All'"),
    sort_by: str = Query("drag", description="Sort: 'drag', 'boost', 'losers_pct', 'gainers_pct', 'weight', 'market_cap', 'symbol'"),
    search: str = Query("", description="Keyword search in symbol or company name"),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    refresh: bool = Query(False, description="Force refresh live quotes")
):
    """
    Get paginated, filterable constituent list showing exact % loss/gain today,
    portfolio weight %, and weighted index contribution.
    """
    idx = index_id.upper()
    data = get_index_constituents_list(
        index_id=idx,
        status_filter=status,
        sector_filter=sector,
        sort_by=sort_by,
        search=search,
        limit=limit,
        offset=offset,
        force_refresh=refresh
    )
    if "error" in data:
        raise HTTPException(status_code=404, detail=data["error"])
    return data


