"""The signed-in user's trades: add, list, edit, delete, CSV import, and positions with P&L.

Every route uses only the caller's own user id. A change that would sell more shares than were held at that date is
refused, so positions always stay consistent.
"""
import logging
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from ..core.security import get_current_user
from ..repositories import portfolio_repository as repo
from ..services import portfolio_service as svc

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/user/portfolio", tags=["User Portfolio"])


class TradeIn(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=20)
    side: str = Field(..., description="buy or sell")
    quantity: float = Field(..., gt=0)
    price: float = Field(..., gt=0)
    fees: float = Field(default=0, ge=0)
    traded_at: date
    note: Optional[str] = Field(default=None, max_length=500)


class ImportIn(BaseModel):
    csv: str = Field(..., max_length=2_000_000)


def _uid(user: dict) -> str:
    return str(user["id"])


def _bad(message: str, code: int = 422):
    raise HTTPException(status_code=code, detail=message)


def _clean(payload: TradeIn) -> dict:
    try:
        return svc.normalize(payload.model_dump())
    except svc.TradeError as err:
        _bad(str(err))


def _load_quotes(symbols: List[str]) -> dict:
    from ..assistant.tools import prices
    bars, _source, _failed = prices.get_bars(symbols, 2, "1mo")
    return svc.quotes_from_bars(bars)


@router.get("/trades")
def list_trades(symbol: Optional[str] = Query(default=None, max_length=20), user: dict = Depends(get_current_user)):
    return [svc.serialize(t) for t in repo.list_trades(_uid(user), symbol)]


@router.post("/trades", status_code=status.HTTP_201_CREATED)
def add_trade(payload: TradeIn, user: dict = Depends(get_current_user)):
    trade = _clean(payload)
    try:
        svc.check(repo.list_trades(_uid(user)) + [trade])
    except svc.TradeError as err:
        _bad(str(err))
    return svc.serialize(repo.add_trades(_uid(user), [trade])[0])


@router.put("/trades/{trade_id}")
def edit_trade(trade_id: int, payload: TradeIn, user: dict = Depends(get_current_user)):
    trade = _clean(payload)
    existing = repo.list_trades(_uid(user))
    if not any(t["id"] == trade_id for t in existing):
        _bad("Trade not found.", status.HTTP_404_NOT_FOUND)
    try:
        svc.check([t for t in existing if t["id"] != trade_id] + [{**trade, "id": trade_id}])
    except svc.TradeError as err:
        _bad(str(err))
    return svc.serialize(repo.update_trade(_uid(user), trade_id, trade))


@router.delete("/trades/{trade_id}")
def remove_trade(trade_id: int, user: dict = Depends(get_current_user)):
    existing = repo.list_trades(_uid(user))
    if not any(t["id"] == trade_id for t in existing):
        _bad("Trade not found.", status.HTTP_404_NOT_FOUND)
    try:
        svc.check([t for t in existing if t["id"] != trade_id])
    except svc.TradeError as err:
        _bad(f"Deleting this trade would leave a later sell without shares: {err}")
    repo.delete_trade(_uid(user), trade_id)
    return {"status": "deleted", "id": trade_id}


@router.post("/trades/import", status_code=status.HTTP_201_CREATED)
def import_trades(payload: ImportIn, user: dict = Depends(get_current_user)):
    """All or nothing: if any row is invalid, nothing is saved and every problem is listed."""
    trades, errors = svc.parse_csv(payload.csv)
    if errors:
        raise HTTPException(status_code=422, detail={"message": "Nothing was imported.", "errors": errors[:50]})
    try:
        svc.check(repo.list_trades(_uid(user)) + trades)
    except svc.TradeError as err:
        _bad(str(err))
    saved = repo.add_trades(_uid(user), trades)
    return {"imported": len(saved), "trades": [svc.serialize(t) for t in saved]}


@router.get("/positions")
def get_positions(user: dict = Depends(get_current_user)):
    trades = repo.list_trades(_uid(user))
    symbols = sorted({t["symbol"] for t in trades})
    quotes = {}
    if symbols:
        try:
            quotes = _load_quotes(symbols)
        except Exception as err:  # prices are optional here: positions still show their cost figures
            logger.warning(f"[Portfolio] price load failed: {err}")
    result = svc.valuation(trades, quotes)
    for r in result["rows"]:
        for k in ("first_trade", "last_trade"):
            r[k] = r[k].isoformat() if r.get(k) else None
    result["realized"] = [{**e, "day": e["day"].isoformat()} for e in result["realized"]]
    result["price_note"] = "Prices are the latest daily closes (delayed)."
    return result
