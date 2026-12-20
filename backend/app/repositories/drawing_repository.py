"""Chart drawings (levels, trend lines, Fibonacci, zones), one JSON list per user and symbol.
Every query filters on the user id, so one user never reads or changes another user's drawings."""
import json
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.exc import IntegrityError

from ..db.database import execute, get_db, load_json, query_all, query_one


def get_drawings(user_id: str, symbol: str) -> dict[str, Any]:
    row = query_one("SELECT drawings, updated_at FROM chart_drawings WHERE user_id = :uid AND symbol = :sym",
                    {"uid": str(user_id), "sym": symbol})
    if not row:
        return {"symbol": symbol, "drawings": [], "updated_at": None}
    return {"symbol": symbol, "drawings": load_json(row["drawings"], []), "updated_at": row["updated_at"]}


def save_drawings(user_id: str, symbol: str, drawings: list[dict]) -> dict[str, Any]:
    """Replace the user's drawings for one symbol (an empty list keeps the row with no drawings)."""
    args = {"uid": str(user_id), "sym": symbol, "drawings": json.dumps(drawings, ensure_ascii=False),
            "now": datetime.now(timezone.utc)}
    update = "UPDATE chart_drawings SET drawings = :drawings, updated_at = :now WHERE user_id = :uid AND symbol = :sym"
    with get_db() as conn:
        if not execute(update, args, conn=conn):
            try:
                with conn.begin_nested():
                    execute("""INSERT INTO chart_drawings (user_id, symbol, drawings, created_at, updated_at)
                               VALUES (:uid, :sym, :drawings, :now, :now)""", args, conn=conn)
            except IntegrityError:  # another tab saved first
                execute(update, args, conn=conn)
    return {"symbol": symbol, "drawings": drawings, "updated_at": args["now"]}


def list_symbols(user_id: str) -> list[dict[str, Any]]:
    """Symbols the user has drawn on, newest first, with how many drawings each has."""
    rows = query_all("SELECT symbol, drawings, updated_at FROM chart_drawings WHERE user_id = :uid ORDER BY updated_at DESC",
                     {"uid": str(user_id)})
    out = []
    for r in rows:
        count = len(load_json(r["drawings"], []))
        if count:
            out.append({"symbol": r["symbol"], "count": count, "updated_at": r["updated_at"]})
    return out
