from fastapi import APIRouter, Depends, HTTPException, status
from typing import Dict, Any, List
from ..core.security import get_current_user
from ..models.portfolio_model import (
    PortfolioSummaryResponse,
    ReturnSeriesPoint,
    PortfolioExposureResponse
)
from ..services import portfolio_analytics_service

router = APIRouter(prefix="/api/portfolio-analytics", tags=["Portfolio Analytics Engine"])

@router.get("/{portfolio_id}/summary", response_model=PortfolioSummaryResponse)
def get_portfolio_summary_endpoint(
    portfolio_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Get full analytics summary for a specific portfolio:
    Realized & Unrealized P&L, Sharpe Ratio, Max Drawdown, Win Rate, Profit Factor, Beta vs SPY, and Jensen's Alpha.
    """
    user_id = current_user.get("id") or current_user.get("sub")
    return portfolio_analytics_service.compute_portfolio_summary(portfolio_id, user_id)


@router.get("/{portfolio_id}/returns", response_model=List[ReturnSeriesPoint])
def get_portfolio_returns_endpoint(
    portfolio_id: int,
    days: int = 30,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Get daily equity return series and comparison vs S&P 500 (SPY).
    """
    user_id = current_user.get("id") or current_user.get("sub")
    return portfolio_analytics_service.generate_return_series(portfolio_id, user_id, days=days)


@router.get("/{portfolio_id}/exposure", response_model=PortfolioExposureResponse)
def get_portfolio_exposure_endpoint(
    portfolio_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Get asset and symbol concentration breakdown with market value and unrealized P&L.
    """
    user_id = current_user.get("id") or current_user.get("sub")
    return portfolio_analytics_service.get_portfolio_exposure(portfolio_id, user_id)


@router.post("/{portfolio_id}/backtest")
def run_portfolio_backtest_endpoint(
    portfolio_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Run historical simulation for the portfolio holdings."""
    user_id = current_user.get("id") or current_user.get("sub")
    summary = portfolio_analytics_service.compute_portfolio_summary(portfolio_id, user_id)
    returns = portfolio_analytics_service.generate_return_series(portfolio_id, user_id, days=60)
    return {
        "status": "success",
        "portfolio_id": portfolio_id,
        "metrics": summary,
        "historical_series_count": len(returns)
    }
