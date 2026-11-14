from fastapi import APIRouter, Query, HTTPException, Depends
from typing import Optional
from ..core.security import get_current_user
from ..services.scanner_service import get_morning_scanner_data
from ..services.yfinance_service import sanitize_for_json

router = APIRouter(
    prefix="/api/scanner",
    tags=["Intraday Morning Momentum Scanner"],
    dependencies=[Depends(get_current_user)]
)

@router.get("/morning")
def get_morning_scanner_endpoint(
    limit: int = Query(35, ge=1, le=100, description="Max number of ranked stocks to return"),
    refresh: bool = Query(False, description="Bypass cache and force fresh intraday calculation")
):
    """
    Get Morning Momentum Focus List.
    Ranks top liquid US equities by composite momentum score (1-10) using:
    - Gap % (Today Open vs Previous Close)
    - RVOL (Relative Volume vs Expected Session Volume)
    - VWAP Position (Above or Below Volume Weighted Average Price)
    - Opening Range Breakout (ORB: first 15-minute range high/low)
    - Relative Strength vs S&P 500 (SPY)
    """
    data = get_morning_scanner_data(limit=limit, force_refresh=refresh)
    return sanitize_for_json(data)

@router.get("/rvol")
def get_rvol_leaders_endpoint(
    min_rvol: float = Query(1.5, ge=0.5, description="Minimum relative volume multiplier"),
    limit: int = Query(25, ge=1, le=100)
):
    """
    Get stocks experiencing abnormal institutional volume surges (RVOL >= 1.5x to 2.0x+).
    """
    raw = get_morning_scanner_data(limit=50)
    stocks = raw.get("stocks", [])
    filtered = [s for s in stocks if (s.get("rvol") or 0) >= min_rvol]
    filtered.sort(key=lambda x: x.get("rvol") or 0, reverse=True)
    return {
        "timestamp": raw.get("timestamp"),
        "filter": f"RVOL >= {min_rvol}x",
        "count": len(filtered[:limit]),
        "stocks": filtered[:limit],
    }

@router.get("/breakouts")
def get_orb_breakouts_endpoint(
    direction: str = Query("bullish", pattern="^(bullish|bearish|all)$"),
    limit: int = Query(25, ge=1, le=100)
):
    """
    Get stocks breaking out of their opening 15-minute range (ORB Breakouts & Breakdowns).
    """
    raw = get_morning_scanner_data(limit=50)
    stocks = raw.get("stocks", [])
    if direction == "bullish":
        filtered = [s for s in stocks if s.get("orb_status") == "BULLISH BREAKOUT"]
    elif direction == "bearish":
        filtered = [s for s in stocks if s.get("orb_status") == "BEARISH BREAKDOWN"]
    else:
        filtered = [s for s in stocks if s.get("orb_status") in ("BULLISH BREAKOUT", "BEARISH BREAKDOWN")]

    return {
        "timestamp": raw.get("timestamp"),
        "direction": direction,
        "count": len(filtered[:limit]),
        "stocks": filtered[:limit],
    }
