import json
from typing import Any, Dict, List, Optional

from ..db.database import execute, load_json, query_all, query_one

_COLUMNS = "id, user_id, name, symbols, is_default, created_at, updated_at"


def _decode(row: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if row is not None:
        row["symbols"] = load_json(row.get("symbols"), [])
    return row


def get_watchlists_by_user(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all watchlists for a user with parsed symbols list."""
    rows = query_all(f"SELECT {_COLUMNS} FROM user_watchlists WHERE user_id = :uid ORDER BY id", {"uid": user_id})
    return [_decode(r) for r in rows]


def get_watchlist_by_id(watchlist_id: int, user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a single watchlist owned by the user."""
    return _decode(query_one(
        f"SELECT {_COLUMNS} FROM user_watchlists WHERE id = :id AND user_id = :uid",
        {"id": watchlist_id, "uid": user_id},
    ))


def create_watchlist(user_id: str, name: str, symbols: Optional[List[str]] = None) -> Dict[str, Any]:
    """Create a new watchlist."""
    clean_symbols = [s.strip().upper() for s in (symbols or []) if s.strip()]
    row = query_one(
        f"""
        INSERT INTO user_watchlists (user_id, name, symbols, is_default)
        VALUES (:uid, :name, :symbols, 0)
        RETURNING {_COLUMNS}
        """,
        {"uid": user_id, "name": name.strip(), "symbols": json.dumps(clean_symbols)},
    )
    return _decode(row)


def delete_watchlist(user_id: str, watchlist_id: int) -> bool:
    """Delete a watchlist."""
    execute("DELETE FROM user_watchlists WHERE id = :id AND user_id = :uid", {"id": watchlist_id, "uid": user_id})
    return True


def _set_symbols(user_id: str, watchlist_id: int, symbols: List[str]) -> Dict[str, Any]:
    row = query_one(
        f"""
        UPDATE user_watchlists SET symbols = :symbols, updated_at = CURRENT_TIMESTAMP
        WHERE id = :id AND user_id = :uid
        RETURNING {_COLUMNS}
        """,
        {"symbols": json.dumps(symbols), "id": watchlist_id, "uid": user_id},
    )
    if row is None:
        raise ValueError("Watchlist not found.")
    return _decode(row)


def add_symbol_to_watchlist(user_id: str, watchlist_id: int, symbol: str) -> Dict[str, Any]:
    """Add a stock symbol to an existing watchlist."""
    wl = get_watchlist_by_id(watchlist_id, user_id)
    if not wl:
        raise ValueError("Watchlist not found.")
    clean_sym = symbol.strip().upper()
    symbols = wl["symbols"]
    if clean_sym not in symbols:
        symbols.append(clean_sym)
    return _set_symbols(user_id, watchlist_id, symbols)


def remove_symbol_from_watchlist(user_id: str, watchlist_id: int, symbol: str) -> Dict[str, Any]:
    """Remove a symbol from a watchlist."""
    wl = get_watchlist_by_id(watchlist_id, user_id)
    if not wl:
        raise ValueError("Watchlist not found.")
    clean_sym = symbol.strip().upper()
    return _set_symbols(user_id, watchlist_id, [s for s in wl["symbols"] if s != clean_sym])
