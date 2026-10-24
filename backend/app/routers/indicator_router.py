from fastapi import APIRouter, Depends, Query, HTTPException
from typing import Optional, Dict, Any
import pandas as pd

from ..models.indicator_model import IndicatorComputeRequest, IndicatorComputeResponse
from ..services.indicator_service import get_indicators_for_symbol, compute_all_indicators
from ..core.security import get_current_user

router = APIRouter(prefix="/api/indicators", tags=["Technical Analysis & Indicators Engine"])


@router.post("/compute", response_model=IndicatorComputeResponse)
def compute_indicators_endpoint(
    payload: IndicatorComputeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Vectorized technical indicators calculation engine.
    Computes RSI, Moving Averages (SMA, EMA), MACD, Bollinger Bands, ATR, Stochastic, Supertrend, etc.
    Accepts either a symbol (fetches candles automatically) or custom raw OHLCV candles array.
    """
    # If caller provided raw candles
    if payload.candles and len(payload.candles) > 0:
        df = pd.DataFrame(payload.candles)
        # Ensure column mapping
        col_map = {c.lower(): c for c in df.columns}
        rename_dict = {}
        for target in ["Open", "High", "Low", "Close", "Volume"]:
            if target.lower() in col_map:
                rename_dict[col_map[target.lower()]] = target
        df.rename(columns=rename_dict, inplace=True)
        if "time" in col_map and "time" not in df.columns:
            df.index = pd.to_datetime(df[col_map["time"]])
        elif "date" in col_map:
            df.index = pd.to_datetime(df[col_map["date"]])
        
        data = compute_all_indicators(df, interval=payload.interval)
        return IndicatorComputeResponse(
            symbol=payload.symbol or "CUSTOM",
            period=payload.period,
            interval=payload.interval,
            count=len(data["candles"]),
            candles=data["candles"],
            indicators=data["indicators"],
            signals=data["signals"]
        )

    # Otherwise fetch for symbol
    symbol = payload.symbol or "NVDA"
    result = get_indicators_for_symbol(
        symbol=symbol,
        period=payload.period,
        interval=payload.interval,
        requested_indicators=payload.indicators
    )
    return IndicatorComputeResponse(**result)


@router.get("/{symbol}/signals")
def get_symbol_indicator_signals(
    symbol: str,
    period: str = Query("1mo", description="Timeframe: 1d, 5d, 1mo, 2mo, 3mo, 6mo, 1y"),
    interval: str = Query("1d", description="Interval: 1m, 5m, 15m, 1h, 1d"),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Get rapid consensus indicator signals (RSI, Moving Averages, MACD, and Overall Score 0-100)
    for a stock across 1-month, 2-month, or custom timeframes.
    """
    data = get_indicators_for_symbol(symbol=symbol, period=period, interval=interval)
    return {
        "symbol": symbol.upper(),
        "period": period,
        "interval": interval,
        "signals": data.get("signals", {}),
        "last_updated": pd.Timestamp.now().isoformat()
    }
