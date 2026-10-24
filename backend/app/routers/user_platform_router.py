from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from ..core.security import get_current_user
from ..models.user_platform_model import (
    WatchlistCreate,
    WatchlistUpdate,
    WatchlistResponse,
    AddSymbolRequest,
    PortfolioCreate,
    PortfolioResponse,
    PositionCreate,
    PositionResponse,
    PresetCreate,
    PresetResponse,
)
from ..repositories import user_platform_repository as repo

router = APIRouter()


# ==============================================================================
# WATCHLISTS
# ==============================================================================

@router.get("/watchlists", response_model=List[WatchlistResponse])
def list_watchlists(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Retrieve all watchlists for the authenticated user."""
    user_id = current_user["id"]
    return repo.get_user_watchlists(user_id)


@router.post("/watchlists", response_model=WatchlistResponse, status_code=status.HTTP_201_CREATED)
def create_watchlist(payload: WatchlistCreate, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Create a new watchlist."""
    user_id = current_user["id"]
    return repo.create_user_watchlist(user_id, payload.name, payload.symbols)


@router.put("/watchlists/{watchlist_id}", response_model=WatchlistResponse)
def update_watchlist(watchlist_id: int, payload: WatchlistUpdate, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Update symbols in a watchlist."""
    user_id = current_user["id"]
    if payload.symbols is not None:
        updated = repo.update_user_watchlist_symbols(user_id, watchlist_id, payload.symbols)
        if not updated:
            raise HTTPException(status_code=404, detail="Watchlist not found")
        return updated
    raise HTTPException(status_code=400, detail="No symbols provided")


@router.delete("/watchlists/{watchlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_watchlist(watchlist_id: int, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Delete a watchlist."""
    user_id = current_user["id"]
    deleted = repo.delete_user_watchlist(user_id, watchlist_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Watchlist not found")
    return None


@router.post("/watchlists/{watchlist_id}/symbols", response_model=WatchlistResponse)
def add_symbol_to_watchlist(watchlist_id: int, payload: AddSymbolRequest, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Add a stock symbol to a user's watchlist."""
    user_id = current_user["id"]
    updated = repo.add_symbol_to_watchlist(user_id, watchlist_id, payload.symbol)
    if not updated:
        raise HTTPException(status_code=404, detail="Watchlist not found")
    return updated


@router.delete("/watchlists/{watchlist_id}/symbols/{symbol}", response_model=WatchlistResponse)
def remove_symbol_from_watchlist(watchlist_id: int, symbol: str, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Remove a stock symbol from a user's watchlist."""
    user_id = current_user["id"]
    updated = repo.remove_symbol_from_watchlist(user_id, watchlist_id, symbol)
    if not updated:
        raise HTTPException(status_code=404, detail="Watchlist not found")
    return updated


# ==============================================================================
# PORTFOLIOS & POSITIONS
# ==============================================================================

@router.get("/portfolios", response_model=List[PortfolioResponse])
def list_portfolios(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Retrieve all virtual portfolios for the authenticated user with real-time positions."""
    user_id = current_user["id"]
    return repo.get_user_portfolios(user_id)


@router.post("/portfolios", response_model=PortfolioResponse, status_code=status.HTTP_201_CREATED)
def create_portfolio(payload: PortfolioCreate, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Create a new virtual portfolio with initial balance."""
    user_id = current_user["id"]
    return repo.create_user_portfolio(user_id, payload.name, payload.currency, payload.initial_balance)


@router.delete("/portfolios/{portfolio_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_portfolio(portfolio_id: int, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Delete a virtual portfolio."""
    user_id = current_user["id"]
    deleted = repo.delete_user_portfolio(user_id, portfolio_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Portfolio not found")
    return None


@router.post("/portfolios/{portfolio_id}/positions", response_model=PositionResponse, status_code=status.HTTP_201_CREATED)
def add_position(portfolio_id: int, payload: PositionCreate, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Add a stock position to a virtual portfolio."""
    user_id = current_user["id"]
    pos = repo.add_portfolio_position(
        user_id=user_id,
        portfolio_id=portfolio_id,
        symbol=payload.symbol,
        shares=payload.shares,
        avg_buy_price=payload.average_buy_price,
        notes=payload.notes
    )
    if not pos:
        raise HTTPException(status_code=400, detail="Failed to add position or portfolio not found")
    return pos


@router.delete("/portfolios/{portfolio_id}/positions/{position_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_position(portfolio_id: int, position_id: int, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Remove a position from a portfolio and credit cash balance."""
    user_id = current_user["id"]
    deleted = repo.remove_portfolio_position(user_id, portfolio_id, position_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Position not found")
    return None


# ==============================================================================
# STRATEGY PRESETS
# ==============================================================================

@router.get("/presets", response_model=List[PresetResponse])
def list_presets(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Retrieve saved indicator presets for the user."""
    user_id = current_user["id"]
    return repo.get_user_presets(user_id)


@router.post("/presets", response_model=PresetResponse, status_code=status.HTTP_201_CREATED)
def create_preset(payload: PresetCreate, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Save an indicator preset for the user."""
    user_id = current_user["id"]
    return repo.create_user_preset(user_id, payload.name, payload.indicators, payload.timeframe, payload.interval)


@router.delete("/presets/{preset_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_preset(preset_id: int, current_user: Dict[str, Any] = Depends(get_current_user)):
    """Delete a saved indicator preset."""
    user_id = current_user["id"]
    deleted = repo.delete_user_preset(user_id, preset_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Preset not found")
    return None
