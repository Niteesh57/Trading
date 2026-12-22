"""Chart drawings per user and symbol: GET to load, PUT to replace, GET /api/user/drawings to list symbols."""
import logging

from fastapi import APIRouter, Depends, HTTPException

from ..core.security import get_current_user
from ..models.drawing_model import DrawingsPayload, clean_symbol
from ..repositories import drawing_repository as repo

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/user/drawings", tags=["Chart drawings"])


def _symbol(symbol: str) -> str:
    try:
        return clean_symbol(symbol)
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid symbol.") from None


@router.get("")
def list_drawn_symbols(current_user: dict = Depends(get_current_user)):
    try:
        return {"symbols": repo.list_symbols(current_user["id"])}
    except Exception as e:
        logger.error("[Drawings] list failed: %s", e, exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to load drawings.") from None


@router.get("/{symbol}")
def get_drawings(symbol: str, current_user: dict = Depends(get_current_user)):
    sym = _symbol(symbol)
    try:
        return repo.get_drawings(current_user["id"], sym)
    except Exception as e:
        logger.error("[Drawings] load %s failed: %s", sym, e, exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to load drawings.") from None


@router.put("/{symbol}")
def save_drawings(symbol: str, payload: DrawingsPayload, current_user: dict = Depends(get_current_user)):
    sym = _symbol(symbol)
    try:
        return repo.save_drawings(current_user["id"], sym, [d.model_dump(exclude_none=True) for d in payload.drawings])
    except Exception as e:
        logger.error("[Drawings] save %s failed: %s", sym, e, exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to save drawings.") from None
