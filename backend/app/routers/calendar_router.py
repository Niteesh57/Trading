from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from ..services.calendar_service import fetch_market_calendar_events, fetch_ticker_calendar

router = APIRouter(prefix="/api/calendar", tags=["Calendar"])

@router.get("/events")
def get_calendar_events(
    days: int = Query(15, ge=1, le=30, description="Number of days forward to fetch"),
    refresh: bool = Query(False, description="Bypass 6-hour cache and refresh immediately")
):
    """
    Fetch comprehensive market events (Earnings, Dividends, Economic Releases, IPOs, Splits)
    for the next N days. Caches response for 6 hours.
    """
    try:
        data = fetch_market_calendar_events(days=days, force_refresh=refresh)
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch market calendar events: {str(e)}")

@router.get("/ticker/{symbol}")
def get_stock_calendar(symbol: str):
    """
    Fetch company-specific upcoming calendar events (Earnings, Dividend dates, historical surprises)
    for a given ticker symbol.
    """
    try:
        data = fetch_ticker_calendar(symbol)
        return data
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch calendar for {symbol}: {str(e)}")
