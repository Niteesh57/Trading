from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class OptionPositionCreate(BaseModel):
    symbol: str = Field(..., description="Underlying equity symbol (e.g. NVDA, AAPL)")
    asset_type: str = Field(default="OPTION", description="'OPTION' or 'STOCK'")
    option_type: Optional[str] = Field(default="CALL", description="'CALL' or 'PUT'")
    strike_price: Optional[float] = Field(default=None, description="Contract strike price")
    expiration_date: Optional[str] = Field(default=None, description="Expiration date (YYYY-MM-DD)")
    contract_symbol: Optional[str] = Field(default=None, description="Standard OCC contract identifier")
    action: str = Field(default="BUY", description="'BUY' (Long) or 'SELL' (Short)")
    contracts: int = Field(default=1, ge=1, description="Number of option contracts (1 contract = 100 shares)")
    entry_price: float = Field(..., gt=0, description="Premium paid/received per share")
    notes: Optional[str] = Field(default=None, description="Trade rationale or notes")


class PositionSquareOffRequest(BaseModel):
    exit_price: Optional[float] = Field(default=None, description="Closing premium per share; if omitted, current market price is used")
    notes: Optional[str] = Field(default=None, description="Closing notes")


class OptionPositionResponse(BaseModel):
    id: int
    portfolio_id: int
    user_id: str
    symbol: str
    asset_type: str = "OPTION"
    option_type: Optional[str] = None
    strike_price: Optional[float] = None
    expiration_date: Optional[str] = None
    contract_symbol: Optional[str] = None
    action: str = "BUY"
    contracts: int = 1
    entry_price: float
    current_price: Optional[float] = None
    close_price: Optional[float] = None
    status: str = "OPEN"  # 'OPEN', 'CLOSED', 'EXPIRED'
    total_cost: float = 0.0
    market_value: Optional[float] = None
    unrealized_pl: float = 0.0
    realized_pl: float = 0.0
    dte: Optional[str] = None
    open_date: str
    close_date: Optional[str] = None
    notes: Optional[str] = None


class PortfolioCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Portfolio title")


class PortfolioResponse(BaseModel):
    id: int
    user_id: str
    name: str
    total_open_value: float = 0.0
    total_unrealized_pl: float = 0.0
    total_realized_pl: float = 0.0
    open_positions_count: int = 0
    positions: List[OptionPositionResponse] = []
    created_at: str


class MonthlyPnLItem(BaseModel):
    month: str  # 'YYYY-MM'
    total_realized_pl: float = 0.0
    total_trades: int = 0
    winning_trades: int = 0
    losing_trades: int = 0
    win_rate_pct: float = 0.0
    trades: List[OptionPositionResponse] = []


class MonthlyPnLResponse(BaseModel):
    months: List[MonthlyPnLItem] = []
    all_time_realized_pl: float = 0.0
    all_time_win_rate_pct: float = 0.0
    all_time_trades_count: int = 0
