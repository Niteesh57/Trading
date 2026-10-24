import json
import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from ..db.database import get_db, get_supabase

logger = logging.getLogger(__name__)


def get_watchlists_by_user(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all watchlists for a user with parsed symbols list."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_watchlists").select("*").eq("user_id", user_id).order("id").execute()
            if res.data:
                for item in res.data:
                    if isinstance(item.get("symbols"), str):
                        try:
                            item["symbols"] = json.loads(item["symbols"])
                        except Exception:
                            item["symbols"] = []
                    elif item.get("symbols") is None:
                        item["symbols"] = []
                return res.data
        except Exception as e:
            logger.warning(f"[WatchlistRepo] Supabase get_watchlists error: {e}")

    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM user_watchlists WHERE user_id = ? ORDER BY id ASC",
            (user_id,)
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            try:
                d["symbols"] = json.loads(d.get("symbols") or "[]")
            except Exception:
                d["symbols"] = []
            result.append(d)
        return result


def get_watchlist_by_id(watchlist_id: int, user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a single watchlist by ID."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_watchlists").select("*").eq("id", watchlist_id).eq("user_id", user_id).execute()
            if res.data:
                item = res.data[0]
                if isinstance(item.get("symbols"), str):
                    try:
                        item["symbols"] = json.loads(item["symbols"])
                    except Exception:
                        item["symbols"] = []
                elif item.get("symbols") is None:
                    item["symbols"] = []
                return item
        except Exception as e:
            logger.warning(f"[WatchlistRepo] Supabase get_watchlist_by_id error: {e}")

    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM user_watchlists WHERE id = ? AND user_id = ?",
            (watchlist_id, user_id)
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        try:
            d["symbols"] = json.loads(d.get("symbols") or "[]")
        except Exception:
            d["symbols"] = []
        return d


def create_watchlist(user_id: str, name: str, symbols: Optional[List[str]] = None) -> Dict[str, Any]:
    """Create a new watchlist."""
    now = datetime.now(timezone.utc).isoformat()
    clean_name = name.strip()
    clean_symbols = [s.strip().upper() for s in (symbols or []) if s.strip()]
    symbols_json = json.dumps(clean_symbols)

    created_id = None
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_watchlists").insert({
                "user_id": user_id,
                "name": clean_name,
                "symbols": clean_symbols,
                "is_default": 0,
                "created_at": now,
                "updated_at": now
            }).execute()
            if res.data:
                created_id = res.data[0]["id"]
        except Exception as e:
            logger.warning(f"[WatchlistRepo] Supabase create_watchlist error: {e}")

    with get_db() as conn:
        if created_id:
            conn.execute(
                """
                INSERT OR REPLACE INTO user_watchlists (id, user_id, name, symbols, is_default, created_at, updated_at)
                VALUES (?, ?, ?, ?, 0, ?, ?)
                """,
                (created_id, user_id, clean_name, symbols_json, now, now)
            )
        else:
            cur = conn.execute(
                """
                INSERT INTO user_watchlists (user_id, name, symbols, is_default, created_at, updated_at)
                VALUES (?, ?, ?, 0, ?, ?)
                """,
                (user_id, clean_name, symbols_json, now, now)
            )
            created_id = cur.lastrowid
        conn.commit()

    return {
        "id": created_id,
        "user_id": user_id,
        "name": clean_name,
        "symbols": clean_symbols,
        "is_default": False,
        "created_at": now,
        "updated_at": now
    }


def delete_watchlist(user_id: str, watchlist_id: int) -> bool:
    """Delete a watchlist."""
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_watchlists").delete().eq("id", watchlist_id).eq("user_id", user_id).execute()
        except Exception as e:
            logger.warning(f"[WatchlistRepo] Supabase delete_watchlist error: {e}")

    with get_db() as conn:
        conn.execute(
            "DELETE FROM user_watchlists WHERE id = ? AND user_id = ?",
            (watchlist_id, user_id)
        )
        conn.commit()
    return True


def add_symbol_to_watchlist(user_id: str, watchlist_id: int, symbol: str) -> Dict[str, Any]:
    """Add a stock symbol to an existing watchlist."""
    now = datetime.now(timezone.utc).isoformat()
    clean_sym = symbol.strip().upper()
    wl = get_watchlist_by_id(watchlist_id, user_id)
    if not wl:
        raise ValueError("Watchlist not found.")

    symbols = wl.get("symbols") or []
    if clean_sym not in symbols:
        symbols.append(clean_sym)

    symbols_json = json.dumps(symbols)
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_watchlists").update({
                "symbols": symbols,
                "updated_at": now
            }).eq("id", watchlist_id).eq("user_id", user_id).execute()
        except Exception as e:
            logger.warning(f"[WatchlistRepo] Supabase add_symbol error: {e}")

    with get_db() as conn:
        conn.execute(
            "UPDATE user_watchlists SET symbols = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (symbols_json, now, watchlist_id, user_id)
        )
        conn.commit()

    wl["symbols"] = symbols
    wl["updated_at"] = now
    return wl


def remove_symbol_from_watchlist(user_id: str, watchlist_id: int, symbol: str) -> Dict[str, Any]:
    """Remove a symbol from a watchlist."""
    now = datetime.now(timezone.utc).isoformat()
    clean_sym = symbol.strip().upper()
    wl = get_watchlist_by_id(watchlist_id, user_id)
    if not wl:
        raise ValueError("Watchlist not found.")

    symbols = [s for s in (wl.get("symbols") or []) if s != clean_sym]
    symbols_json = json.dumps(symbols)

    sp = get_supabase()
    if sp:
        try:
            sp.table("user_watchlists").update({
                "symbols": symbols,
                "updated_at": now
            }).eq("id", watchlist_id).eq("user_id", user_id).execute()
        except Exception as e:
            logger.warning(f"[WatchlistRepo] Supabase remove_symbol error: {e}")

    with get_db() as conn:
        conn.execute(
            "UPDATE user_watchlists SET symbols = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (symbols_json, now, watchlist_id, user_id)
        )
        conn.commit()

    wl["symbols"] = symbols
    wl["updated_at"] = now
    return wl
