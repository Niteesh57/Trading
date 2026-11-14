from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class IndicatorComputeRequest(BaseModel):
    symbol: Optional[str] = Field("NVDA", description="Stock ticker symbol")
    period: str = Field("6mo", description="Time period: 1d, 5d, 1mo, 2mo, 3mo, 6mo, 1y, 2y, 5y, max")
    interval: str = Field("1d", description="Bar interval: 1m, 5m, 15m, 1h, 1d, 1wk")
    candles: Optional[List[Dict[str, Any]]] = Field(None, description="Optional raw OHLCV candles to compute on directly")
    indicators: Optional[List[str]] = Field(None, description="List of indicators to compute (e.g., ['rsi', 'macd', 'bollinger', 'sma', 'ema', 'atr'])")
    parameters: Optional[Dict[str, Any]] = Field(None, description="Optional indicator parameter overrides")


class IndicatorComputeResponse(BaseModel):
    symbol: str
    period: str
    interval: str
    count: int
    candles: List[Dict[str, Any]]
    indicators: Dict[str, Any]
    signals: Dict[str, Any]
