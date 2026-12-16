"""A user's trades. Every function takes the user id and filters on it, so one user can never read or change
another user's rows."""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import delete, insert, select, update

from ..db.schema import portfolio_trades as t

_COLS = [t.c.id, t.c.user_id, t.c.symbol, t.c.side, t.c.quantity, t.c.price, t.c.fees, t.c.traded_at, t.c.note,
         t.c.created_at, t.c.updated_at]
FIELDS = ("symbol", "side", "quantity", "price", "fees", "traded_at", "note")


def _engine():
    from ..db.database import get_engine
    return get_engine()


def _row(r) -> Dict[str, Any]:
    return dict(r._mapping)


def list_trades(user_id: str, symbol: Optional[str] = None) -> List[Dict[str, Any]]:
    q = select(*_COLS).where(t.c.user_id == str(user_id))
    if symbol:
        q = q.where(t.c.symbol == symbol.upper())
    with _engine().connect() as conn:
        return [_row(r) for r in conn.execute(q.order_by(t.c.traded_at, t.c.id)).all()]


def get_trade(user_id: str, trade_id: int) -> Optional[Dict[str, Any]]:
    with _engine().connect() as conn:
        r = conn.execute(select(*_COLS).where(t.c.id == trade_id, t.c.user_id == str(user_id))).first()
    return _row(r) if r else None


def add_trades(user_id: str, trades: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Insert all trades in one transaction (all or nothing)."""
    ids = []
    with _engine().begin() as conn:
        for trade in trades:
            res = conn.execute(insert(t).values(user_id=str(user_id), **{k: trade.get(k) for k in FIELDS}))
            ids.append(res.inserted_primary_key[0])
        rows = conn.execute(select(*_COLS).where(t.c.user_id == str(user_id), t.c.id.in_(ids)).order_by(t.c.id)).all()
    return [_row(r) for r in rows]


def update_trade(user_id: str, trade_id: int, trade: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    with _engine().begin() as conn:
        res = conn.execute(update(t).where(t.c.id == trade_id, t.c.user_id == str(user_id))
                           .values(**{k: trade.get(k) for k in FIELDS}, updated_at=datetime.now(timezone.utc)))
        if not res.rowcount:
            return None
    return get_trade(user_id, trade_id)


def delete_trade(user_id: str, trade_id: int) -> bool:
    with _engine().begin() as conn:
        return bool(conn.execute(delete(t).where(t.c.id == trade_id, t.c.user_id == str(user_id))).rowcount)
