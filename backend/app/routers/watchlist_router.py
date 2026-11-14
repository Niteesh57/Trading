import logging
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from ..core.security import get_current_user
from ..models.watchlist_model import (
    WatchlistCreate,
    WatchlistResponse,
    WatchlistSymbolAdd
)
from ..services import watchlist_service

logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/api/user/watchlists",
    tags=["User Watchlists"]
)


@router.get("", response_model=List[WatchlistResponse])
def get_user_watchlists(current_user: dict = Depends(get_current_user)):
    """Retrieve all user watchlists enriched with real-time market quotes."""
    try:
        user_id = current_user["id"]
        return watchlist_service.get_user_watchlists(user_id)
    except Exception as e:
        logger.error(f"[WatchlistRouter] get_user_watchlists error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to load watchlists."
        )


@router.post("", response_model=WatchlistResponse, status_code=status.HTTP_201_CREATED)
def create_watchlist(
    watchlist: WatchlistCreate,
    current_user: dict = Depends(get_current_user)
):
    """Create a new watchlist."""
    try:
        user_id = current_user["id"]
        return watchlist_service.create_watchlist(user_id, watchlist.name, watchlist.symbols)
    except Exception as e:
        logger.error(f"[WatchlistRouter] create_watchlist error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create watchlist."
        )


@router.delete("/{watchlist_id}")
def delete_watchlist(
    watchlist_id: int,
    current_user: dict = Depends(get_current_user)
):
    """Delete a watchlist."""
    try:
        user_id = current_user["id"]
        watchlist_service.delete_watchlist(user_id, watchlist_id)
        return {"status": "success", "message": f"Watchlist {watchlist_id} deleted."}
    except Exception as e:
        logger.error(f"[WatchlistRouter] delete_watchlist error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete watchlist."
        )


@router.post("/{watchlist_id}/symbols", response_model=WatchlistResponse)
def add_symbol_to_watchlist(
    watchlist_id: int,
    payload: WatchlistSymbolAdd,
    current_user: dict = Depends(get_current_user)
):
    """Add a stock symbol to a watchlist and return updated quotes."""
    try:
        user_id = current_user["id"]
        return watchlist_service.add_symbol_to_watchlist(user_id, watchlist_id, payload.symbol)
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(ve))
    except Exception as e:
        logger.error(f"[WatchlistRouter] add_symbol error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to add symbol to watchlist."
        )


@router.delete("/{watchlist_id}/symbols/{symbol}", response_model=WatchlistResponse)
def remove_symbol_from_watchlist(
    watchlist_id: int,
    symbol: str,
    current_user: dict = Depends(get_current_user)
):
    """Remove a stock symbol from a watchlist."""
    try:
        user_id = current_user["id"]
        return watchlist_service.remove_symbol_from_watchlist(user_id, watchlist_id, symbol)
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(ve))
    except Exception as e:
        logger.error(f"[WatchlistRouter] remove_symbol error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to remove symbol from watchlist."
        )
