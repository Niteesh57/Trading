from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


# --- Watchlist Models ---
class WatchlistCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    symbols: List[str] = Field(default_factory=list)


class WatchlistUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    symbols: Optional[List[str]] = None


class AddSymbolRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=20)


class WatchlistResponse(BaseModel):
    id: int
    user_id: str
    name: str
    symbols: List[str]
    is_default: int
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# --- Portfolio Models ---
class PortfolioCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    currency: str = Field("USD", max_length=10)
    initial_balance: float = Field(100000.0, ge=0.0)


class PositionCreate(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=20)
    shares: float = Field(..., gt=0.0)
    average_buy_price: float = Field(..., gt=0.0)
    notes: Optional[str] = None


class PositionResponse(BaseModel):
    position_id: int
    portfolio_id: int
    symbol: str
    shares: float
    average_buy_price: float
    current_price: Optional[float] = None
    market_value: Optional[float] = None
    unrealized_pl: Optional[float] = None
    unrealized_pl_pct: Optional[float] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None


class PortfolioResponse(BaseModel):
    id: int
    user_id: str
    name: str
    currency: str
    initial_balance: float
    cash_balance: float
    total_market_value: Optional[float] = 0.0
    total_portfolio_value: Optional[float] = 0.0
    total_unrealized_pl: Optional[float] = 0.0
    positions: List[PositionResponse] = Field(default_factory=list)
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# --- Indicator Preset Models ---
class PresetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    indicators: Dict[str, Any] = Field(..., description="Map of indicator name to boolean or parameters")
    timeframe: str = Field("6mo", max_length=20)
    interval: str = Field("1d", max_length=20)


class PresetResponse(BaseModel):
    preset_id: int
    user_id: str
    name: str
    indicators: Dict[str, Any]
    timeframe: str
    interval: str
    created_at: Optional[str] = None
