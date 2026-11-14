from typing import Optional, List
from pydantic import BaseModel, Field


class WatchlistCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Watchlist name")
    symbols: List[str] = Field(default_factory=list, description="Initial list of ticker symbols")


class WatchlistUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    symbols: Optional[List[str]] = None


class WatchlistSymbolAdd(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=20, description="Stock ticker symbol (e.g. NVDA, AAPL)")


class WatchlistQuoteItem(BaseModel):
    symbol: str
    company_name: Optional[str] = None
    current_price: Optional[float] = None
    change: Optional[float] = None
    change_percent: Optional[float] = None
    volume: Optional[int] = None
    market_cap: Optional[float] = None
    sector: Optional[str] = None


class WatchlistResponse(BaseModel):
    id: int
    user_id: str
    name: str
    symbols: List[str] = []
    quotes: List[WatchlistQuoteItem] = []
    is_default: bool = False
    created_at: str
    updated_at: Optional[str] = None
