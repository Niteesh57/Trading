from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Dict, Any
from ..core.security import get_current_user
from ..models.strategy_model import (
    StrategyPresetCreate,
    StrategyPresetUpdate,
    StrategyPresetResponse
)
from ..services import strategy_service

router = APIRouter(prefix="/api/strategies", tags=["Strategy Presets"])

@router.get("/templates", response_model=List[Dict[str, Any]])
def get_strategy_templates():
    """Get all built-in institutional strategy preset templates."""
    return strategy_service.get_templates()


@router.get("", response_model=List[StrategyPresetResponse])
def get_user_strategies(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Retrieve all strategy presets saved by the authenticated user."""
    user_id = current_user.get("id") or current_user.get("sub")
    return strategy_service.list_user_presets(user_id)


@router.post("", response_model=StrategyPresetResponse, status_code=status.HTTP_201_CREATED)
def create_strategy(
    payload: StrategyPresetCreate,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Create a new strategy preset for the authenticated user."""
    user_id = current_user.get("id") or current_user.get("sub")
    return strategy_service.create_user_preset(user_id, payload)


@router.get("/{preset_id}", response_model=StrategyPresetResponse)
def get_strategy_detail(
    preset_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Get details of a specific strategy preset by ID."""
    user_id = current_user.get("id") or current_user.get("sub")
    return strategy_service.get_user_preset(preset_id, user_id)


@router.put("/{preset_id}", response_model=StrategyPresetResponse)
def update_strategy(
    preset_id: str,
    payload: StrategyPresetUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Update an existing strategy preset."""
    user_id = current_user.get("id") or current_user.get("sub")
    return strategy_service.update_user_preset(preset_id, user_id, payload)


@router.delete("/{preset_id}")
def delete_strategy(
    preset_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Delete a strategy preset."""
    user_id = current_user.get("id") or current_user.get("sub")
    return strategy_service.delete_user_preset(preset_id, user_id)


@router.post("/{preset_id}/apply")
def apply_strategy(
    preset_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    """Apply a strategy preset and return indicator payload for chart rendering."""
    user_id = current_user.get("id") or current_user.get("sub")
    preset = strategy_service.get_user_preset(preset_id, user_id)
    return {
        "status": "applied",
        "preset_id": preset.id,
        "name": preset.name,
        "timeframe": preset.timeframe,
        "indicators": preset.indicators,
        "rules": preset.rules
    }
