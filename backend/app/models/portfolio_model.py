from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class PortfolioSummaryResponse(BaseModel):
    portfolio_id: str
    portfolio_name: str
    total_invested: float = 0.0
    current_market_value: float = 0.0
    cash_balance: float = 0.0
    total_portfolio_value: float = 0.0
    realized_pnl: float = 0.0
    unrealized_pnl: float = 0.0
    total_pnl: float = 0.0
    total_return_pct: float = 0.0
    win_rate_pct: float = 0.0
    profit_factor: float = 0.0
    sharpe_ratio: float = 0.0
    max_drawdown_pct: float = 0.0
    beta: float = 1.0
    alpha: float = 0.0
    total_trades_count: int = 0
    open_positions_count: int = 0
    closed_positions_count: int = 0
    benchmark_symbol: str = "SPY"


class ReturnSeriesPoint(BaseModel):
    date: str
    portfolio_value: float
    daily_return_pct: float
    cumulative_return_pct: float
    benchmark_return_pct: float


class PortfolioExposureItem(BaseModel):
    symbol: str
    asset_type: str = "OPTION"
    market_value: float = 0.0
    allocation_pct: float = 0.0
    unrealized_pnl: float = 0.0
    pnl_pct: float = 0.0
    contracts_or_shares: int = 0


class PortfolioExposureResponse(BaseModel):
    portfolio_id: str
    total_market_value: float
    items: List[PortfolioExposureItem]
