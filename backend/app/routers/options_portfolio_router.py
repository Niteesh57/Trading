import logging
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from ..core.security import get_current_user
from ..models.options_portfolio_model import (
    PortfolioCreate,
    PortfolioResponse,
    OptionPositionCreate,
    OptionPositionResponse,
    PositionSquareOffRequest,
    MonthlyPnLResponse
)
from ..repositories import options_portfolio_repository as options_repo
from ..services import options_lifecycle_service as lifecycle_service
from ..services import monthly_pnl_service as pnl_service

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/user/portfolios",
    tags=["User Portfolios & Options Trading"]
)


@router.get("", response_model=List[PortfolioResponse])
def get_user_portfolios(current_user: dict = Depends(get_current_user)):
    """Retrieve all user portfolios with real-time mark-to-market options positions."""
    try:
        user_id = current_user["id"]
        return lifecycle_service.get_user_portfolio_details(user_id)
    except Exception as e:
        logger.error(f"[OptionsRouter] get_user_portfolios error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to load portfolios and active positions."
        )


@router.post("", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
def create_portfolio(
    portfolio: PortfolioCreate,
    current_user: dict = Depends(get_current_user)
):
    """Create a new options trading portfolio."""
    try:
        user_id = current_user["id"]
        created = options_repo.create_portfolio(user_id, portfolio.name)
        return PortfolioResponse(
            id=created["id"],
            user_id=created["user_id"],
            name=created["name"],
            total_open_value=0.0,
            total_unrealized_pl=0.0,
            total_realized_pl=0.0,
            open_positions_count=0,
            positions=[],
            created_at=created["created_at"]
        )
    except Exception as e:
        logger.error(f"[OptionsRouter] create_portfolio error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create portfolio."
        )


@router.delete("/{portfolio_id}")
def delete_portfolio(
    portfolio_id: int,
    current_user: dict = Depends(get_current_user)
):
    """Delete a portfolio and all associated positions."""
    try:
        user_id = current_user["id"]
        options_repo.delete_portfolio(user_id, portfolio_id)
        return {"status": "success", "message": f"Portfolio {portfolio_id} deleted."}
    except Exception as e:
        logger.error(f"[OptionsRouter] delete_portfolio error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete portfolio."
        )


@router.post("/{portfolio_id}/positions", response_model=OptionPositionResponse, status_code=status.HTTP_201_CREATED)
def add_position(
    portfolio_id: int,
    position: OptionPositionCreate,
    current_user: dict = Depends(get_current_user)
):
    """Execute / add an option contract directly from Option Chain into the portfolio."""
    try:
        user_id = current_user["id"]
        return lifecycle_service.add_option_trade(user_id, portfolio_id, position)
    except Exception as e:
        logger.error(f"[OptionsRouter] add_position error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to record trade: {str(e)}"
        )


@router.post("/{portfolio_id}/positions/{position_id}/square-off", response_model=OptionPositionResponse)
def square_off_position(
    portfolio_id: int,
    position_id: int,
    req: PositionSquareOffRequest,
    current_user: dict = Depends(get_current_user)
):
    """
    Square-off / close an open contract:
    - Long position: Sell to Close
    - Short position: Buy to Close
    - Locks in realized P&L and updates status to 'CLOSED'
    """
    try:
        user_id = current_user["id"]
        return lifecycle_service.execute_square_off(user_id, position_id, req)
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))
    except Exception as e:
        logger.error(f"[OptionsRouter] square_off error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to square off position."
        )


@router.delete("/{portfolio_id}/positions/{position_id}")
def delete_position(
    portfolio_id: int,
    position_id: int,
    current_user: dict = Depends(get_current_user)
):
    """Delete a position record."""
    try:
        user_id = current_user["id"]
        options_repo.delete_position(position_id, user_id)
        return {"status": "success", "message": f"Position {position_id} deleted."}
    except Exception as e:
        logger.error(f"[OptionsRouter] delete_position error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete position."
        )


@router.get("/analytics/monthly-pnl", response_model=MonthlyPnLResponse)
def get_monthly_pnl_report(current_user: dict = Depends(get_current_user)):
    """
    Retrieve Monthly Gains & Losses Financial Journal:
    - Month-by-month financial summaries
    - Realized P&L, winning trades, losing trades, win rate %
    - Detailed closed and expired contracts log
    """
    try:
        user_id = current_user["id"]
        return pnl_service.get_user_monthly_pnl_report(user_id)
    except Exception as e:
        logger.error(f"[OptionsRouter] monthly_pnl error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to generate monthly P&L report."
        )
