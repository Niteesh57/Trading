from fastapi import APIRouter, Query, HTTPException, Depends
from typing import Optional
from ..core.security import get_current_user
from ..services.insights_service import get_ticker_insights
from ..services.yfinance_service import (
    get_ticker_history,
    get_ticker_overview,
    get_ticker_options,
    get_ticker_financials,
    get_ticker_analysts,
    get_ticker_news,
    get_ticker_holders,
    get_ticker_estimates,
    get_relative_strength,
    MAX_COMPARE_PEERS,
    sanitize_for_json
)

router = APIRouter(
    prefix="/api/ticker",
    tags=["Yahoo Finance Ticker Intelligence"],
    dependencies=[Depends(get_current_user)]
)

@router.get("/{symbol}/history")
def get_history_endpoint(
    symbol: str,
    period: str = Query("6mo", description="Time range: 1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, max"),
    interval: str = Query("1d", description="Bar interval: 1m, 5m, 15m, 1h, 4h, 1d, 1wk"),
    adjusted: bool = Query(True, description="True = split/dividend adjusted prices, False = raw prices"),
):
    """
    Get OHLCV candlestick historical price data with technical indicators (RSI, MAs, MACD, Bollinger Bands).
    Defaults to 6 months per requirements.
    """
    data = get_ticker_history(symbol, period=period, interval=interval, adjusted=adjusted)
    return data

@router.get("/{symbol}/relative-strength")
def get_relative_strength_endpoint(
    symbol: str,
    benchmark: str = Query("SPY", description="Benchmark symbol the relative-strength spread is measured against"),
    peers: Optional[str] = Query(None, description=f"Comma-separated peer symbols to overlay (max {MAX_COMPARE_PEERS})"),
    period: str = Query("6mo", description="Time range: 1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, max"),
    interval: str = Query("1d", description="Bar interval: 1m, 5m, 15m, 1h, 4h, 1d, 1wk"),
    adjusted: bool = Query(True),
):
    """Normalised % returns for the symbol, benchmark and peers, plus the relative-strength spread vs the benchmark."""
    peer_list = [p for p in (peers or "").split(",") if p.strip()]
    if len(peer_list) > MAX_COMPARE_PEERS:
        raise HTTPException(status_code=422, detail=f"At most {MAX_COMPARE_PEERS} peers can be compared")
    return sanitize_for_json(get_relative_strength(symbol, benchmark, period, interval, peer_list, adjusted))


@router.get("/{symbol}/overview")
def get_overview_endpoint(symbol: str):
    """Get company profile, valuation multiples, pricing stats, and business bio."""
    overview = get_ticker_overview(symbol)
    return overview

@router.get("/{symbol}/options")
def get_options_endpoint(
    symbol: str,
    expiration: Optional[str] = Query(None, description="Expiration date (YYYY-MM-DD)")
):
    """Get list of option expiration dates and full Call & Put chain with Greeks & Open Interest."""
    options_data = get_ticker_options(symbol, expiration=expiration)
    return options_data

@router.get("/{symbol}/financials")
def get_financials_endpoint(symbol: str):
    """Get Income Statement, Balance Sheet, Cash Flow (Annual & Quarterly), and earnings history."""
    financials = get_ticker_financials(symbol)
    return financials

@router.get("/{symbol}/analysts")
def get_analysts_endpoint(symbol: str):
    """Get analyst price targets, recommendation trends, and recent upgrades/downgrades."""
    analyst_data = get_ticker_analysts(symbol)
    return analyst_data

@router.get("/{symbol}/estimates")
def get_estimates_endpoint(symbol: str):
    """Get consensus EPS and revenue estimates, revision trends, and growth forecasts."""
    estimates_data = get_ticker_estimates(symbol)
    return sanitize_for_json(estimates_data)

@router.get("/{symbol}/insights")
def get_insights_endpoint(symbol: str):
    """Technical outlook, key levels, valuation, rating, bull/bear case and research reports (Yahoo Finance insights)."""
    return get_ticker_insights(symbol)

@router.get("/{symbol}/news")
def get_news_endpoint(symbol: str):
    """Get recent news articles and media releases for the stock."""
    news_data = get_ticker_news(symbol)
    return news_data

@router.get("/{symbol}/holders")
def get_holders_endpoint(symbol: str):
    """Get institutional holders, major holders, and insider buy/sell transactions."""
    holders_data = get_ticker_holders(symbol)
    return holders_data

