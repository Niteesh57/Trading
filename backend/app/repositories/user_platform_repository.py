import json
import logging
from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
from ..db.database import get_db, get_supabase as get_supabase_client

logger = logging.getLogger(__name__)


# ==============================================================================
# WATCHLISTS
# ==============================================================================

def get_user_watchlists(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all watchlists for a user."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("user_watchlists").select("*").eq("user_id", user_id).order("id").execute()
            items = []
            for row in (res.data or []):
                syms = row.get("symbols") or []
                if isinstance(syms, str):
                    try:
                        syms = json.loads(syms)
                    except Exception:
                        syms = [s.strip() for s in syms.strip("{}").split(",") if s.strip()]
                row["symbols"] = syms
                items.append(row)
            if items:
                return items
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase get_watchlists error: {e}. Falling back to SQLite.")

    # SQLite fallback
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, user_id, name, symbols, is_default, created_at, updated_at FROM user_watchlists WHERE user_id = ? ORDER BY id",
            (user_id,)
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            syms = d.get("symbols") or "[]"
            try:
                d["symbols"] = json.loads(syms) if isinstance(syms, str) else syms
            except Exception:
                d["symbols"] = []
            result.append(d)
        return result


def create_user_watchlist(user_id: str, name: str, symbols: List[str] = None) -> Dict[str, Any]:
    """Create a new watchlist for a user."""
    symbols = [s.strip().upper() for s in (symbols or []) if s.strip()]
    now_iso = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()

    if supabase:
        try:
            payload = {
                "user_id": user_id,
                "name": name.strip(),
                "symbols": symbols,
                "is_default": 0,
                "created_at": now_iso,
                "updated_at": now_iso
            }
            res = supabase.table("user_watchlists").insert(payload).execute()
            if res.data:
                row = res.data[0]
                row["symbols"] = symbols
                return row
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase create_watchlist error: {e}. Falling back to SQLite.")

    # SQLite fallback
    with get_db() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO user_watchlists (user_id, name, symbols, is_default, created_at, updated_at)
            VALUES (?, ?, ?, 0, ?, ?)
            """,
            (user_id, name.strip(), json.dumps(symbols), now_iso, now_iso)
        )
        watchlist_id = cur.lastrowid
        conn.commit()
        return {
            "id": watchlist_id,
            "user_id": user_id,
            "name": name.strip(),
            "symbols": symbols,
            "is_default": 0,
            "created_at": now_iso,
            "updated_at": now_iso
        }


def add_symbol_to_watchlist(user_id: str, watchlist_id: int, symbol: str) -> Optional[Dict[str, Any]]:
    """Add a stock symbol to an existing user watchlist."""
    symbol = symbol.strip().upper()
    watchlists = get_user_watchlists(user_id)
    target = next((w for w in watchlists if w["id"] == watchlist_id), None)
    if not target:
        return None

    current_symbols = list(target.get("symbols") or [])
    if symbol not in current_symbols:
        current_symbols.append(symbol)

    return update_user_watchlist_symbols(user_id, watchlist_id, current_symbols)


def remove_symbol_from_watchlist(user_id: str, watchlist_id: int, symbol: str) -> Optional[Dict[str, Any]]:
    """Remove a stock symbol from an existing user watchlist."""
    symbol = symbol.strip().upper()
    watchlists = get_user_watchlists(user_id)
    target = next((w for w in watchlists if w["id"] == watchlist_id), None)
    if not target:
        return None

    current_symbols = [s for s in (target.get("symbols") or []) if s != symbol]
    return update_user_watchlist_symbols(user_id, watchlist_id, current_symbols)


def update_user_watchlist_symbols(user_id: str, watchlist_id: int, symbols: List[str]) -> Optional[Dict[str, Any]]:
    """Update symbols list of a watchlist."""
    symbols = [s.strip().upper() for s in symbols if s.strip()]
    now_iso = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()

    if supabase:
        try:
            res = supabase.table("user_watchlists").update({
                "symbols": symbols,
                "updated_at": now_iso
            }).eq("id", watchlist_id).eq("user_id", user_id).execute()
            if res.data:
                row = res.data[0]
                row["symbols"] = symbols
                return row
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase update_symbols error: {e}. Falling back to SQLite.")

    # SQLite fallback
    with get_db() as conn:
        conn.execute(
            "UPDATE user_watchlists SET symbols = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (json.dumps(symbols), now_iso, watchlist_id, user_id)
        )
        conn.commit()
        row = conn.execute(
            "SELECT id, user_id, name, symbols, is_default, created_at, updated_at FROM user_watchlists WHERE id = ? AND user_id = ?",
            (watchlist_id, user_id)
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["symbols"] = symbols
        return d


def delete_user_watchlist(user_id: str, watchlist_id: int) -> bool:
    """Delete a watchlist by ID for a user."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("user_watchlists").delete().eq("id", watchlist_id).eq("user_id", user_id).execute()
            return bool(res.data)
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase delete_watchlist error: {e}. Falling back to SQLite.")

    with get_db() as conn:
        cur = conn.cursor()
        cur.execute("DELETE FROM user_watchlists WHERE id = ? AND user_id = ?", (watchlist_id, user_id))
        conn.commit()
        return cur.rowcount > 0


# ==============================================================================
# PORTFOLIOS & POSITIONS
# ==============================================================================

def get_user_portfolios(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all virtual portfolios for a user with positions and computed market values."""
    supabase = get_supabase_client()
    portfolios = []

    if supabase:
        try:
            res = supabase.table("user_portfolios").select("*").eq("user_id", user_id).order("id").execute()
            portfolios = res.data or []
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase get_portfolios error: {e}. Falling back to SQLite.")
            portfolios = []

    if not portfolios:
        with get_db() as conn:
            rows = conn.execute(
                "SELECT id, user_id, name, currency, initial_balance, cash_balance, created_at, updated_at FROM user_portfolios WHERE user_id = ? ORDER BY id",
                (user_id,)
            ).fetchall()
            portfolios = [dict(r) for r in rows]

    # Attach positions to each portfolio
    for p in portfolios:
        p_id = p["id"]
        positions = get_portfolio_positions(p_id)
        p["positions"] = positions
        total_market_val = sum(pos.get("market_value", 0.0) for pos in positions)
        cash = float(p.get("cash_balance", 0.0))
        p["total_market_value"] = round(total_market_val, 2)
        p["total_portfolio_value"] = round(cash + total_market_val, 2)
        p["total_unrealized_pl"] = round(sum(pos.get("unrealized_pl", 0.0) for pos in positions), 2)

    return portfolios


def create_user_portfolio(user_id: str, name: str, currency: str = "USD", initial_balance: float = 100000.0) -> Dict[str, Any]:
    """Create a new virtual portfolio."""
    now_iso = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()

    if supabase:
        try:
            payload = {
                "user_id": user_id,
                "name": name.strip(),
                "currency": currency.upper(),
                "initial_balance": initial_balance,
                "cash_balance": initial_balance,
                "created_at": now_iso,
                "updated_at": now_iso
            }
            res = supabase.table("user_portfolios").insert(payload).execute()
            if res.data:
                row = res.data[0]
                row["positions"] = []
                row["total_market_value"] = 0.0
                row["total_portfolio_value"] = initial_balance
                row["total_unrealized_pl"] = 0.0
                return row
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase create_portfolio error: {e}. Falling back to SQLite.")

    # SQLite fallback
    with get_db() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO user_portfolios (user_id, name, currency, initial_balance, cash_balance, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, name.strip(), currency.upper(), initial_balance, initial_balance, now_iso, now_iso)
        )
        p_id = cur.lastrowid
        conn.commit()
        return {
            "id": p_id,
            "user_id": user_id,
            "name": name.strip(),
            "currency": currency.upper(),
            "initial_balance": initial_balance,
            "cash_balance": initial_balance,
            "positions": [],
            "total_market_value": 0.0,
            "total_portfolio_value": initial_balance,
            "total_unrealized_pl": 0.0,
            "created_at": now_iso,
            "updated_at": now_iso
        }


def get_portfolio_positions(portfolio_id: int) -> List[Dict[str, Any]]:
    """Get all positions for a portfolio."""
    supabase = get_supabase_client()
    raw_positions = []

    if supabase:
        try:
            res = supabase.table("user_portfolio_positions").select("*").eq("portfolio_id", portfolio_id).order("position_id").execute()
            raw_positions = res.data or []
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase get_positions error: {e}.")
            raw_positions = []

    if not raw_positions:
        with get_db() as conn:
            rows = conn.execute(
                "SELECT id as position_id, portfolio_id, symbol, shares, average_buy_price, current_price, notes, created_at FROM user_portfolio_positions WHERE portfolio_id = ? ORDER BY id",
                (portfolio_id,)
            ).fetchall()
            raw_positions = [dict(r) for r in rows]

    # Compute financial valuations
    enriched = []
    for pos in raw_positions:
        shares = float(pos.get("shares") or 0.0)
        entry = float(pos.get("average_buy_price") or 0.0)
        curr = float(pos.get("current_price") or entry)
        mkt_val = round(shares * curr, 2)
        cost_basis = shares * entry
        unrealized = round(mkt_val - cost_basis, 2)
        pct = round((unrealized / cost_basis * 100), 2) if cost_basis > 0 else 0.0

        pos["current_price"] = curr
        pos["market_value"] = mkt_val
        pos["unrealized_pl"] = unrealized
        pos["unrealized_pl_pct"] = pct
        enriched.append(pos)

    return enriched


def add_portfolio_position(user_id: str, portfolio_id: int, symbol: str, shares: float, avg_buy_price: float, notes: str = None) -> Optional[Dict[str, Any]]:
    """Add a position to a portfolio."""
    symbol = symbol.strip().upper()
    now_iso = datetime.now(timezone.utc).isoformat()
    cost = shares * avg_buy_price

    supabase = get_supabase_client()
    if supabase:
        try:
            # Check user ownership in Supabase
            p_check = supabase.table("user_portfolios").select("id, cash_balance").eq("id", portfolio_id).eq("user_id", user_id).execute()
            if p_check.data:
                payload = {
                    "portfolio_id": portfolio_id,
                    "symbol": symbol,
                    "shares": shares,
                    "average_buy_price": avg_buy_price,
                    "current_price": avg_buy_price,
                    "notes": notes,
                    "created_at": now_iso,
                    "updated_at": now_iso
                }
                res = supabase.table("user_portfolio_positions").insert(payload).execute()
                if res.data:
                    new_cash = max(0.0, float(p_check.data[0].get("cash_balance", 0.0)) - cost)
                    supabase.table("user_portfolios").update({"cash_balance": new_cash, "updated_at": now_iso}).eq("id", portfolio_id).execute()
                    row = res.data[0]
                    row["market_value"] = round(shares * avg_buy_price, 2)
                    row["unrealized_pl"] = 0.0
                    row["unrealized_pl_pct"] = 0.0
                    return row
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase add_position error: {e}. Falling back to SQLite.")

    # SQLite fallback
    with get_db() as conn:
        p_row = conn.execute("SELECT id, cash_balance FROM user_portfolios WHERE id = ? AND user_id = ?", (portfolio_id, user_id)).fetchone()
        if not p_row:
            return None
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO user_portfolio_positions (portfolio_id, symbol, shares, average_buy_price, avg_entry_price, current_price, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (portfolio_id, symbol, shares, avg_buy_price, avg_buy_price, avg_buy_price, notes, now_iso, now_iso)
        )
        pos_id = cur.lastrowid
        new_cash = max(0.0, float(p_row["cash_balance"]) - cost)
        conn.execute("UPDATE user_portfolios SET cash_balance = ?, updated_at = ? WHERE id = ?", (new_cash, now_iso, portfolio_id))
        conn.commit()
        return {
            "position_id": pos_id,
            "portfolio_id": portfolio_id,
            "symbol": symbol,
            "shares": shares,
            "average_buy_price": avg_buy_price,
            "current_price": avg_buy_price,
            "market_value": round(shares * avg_buy_price, 2),
            "unrealized_pl": 0.0,
            "unrealized_pl_pct": 0.0,
            "notes": notes,
            "created_at": now_iso
        }


def remove_portfolio_position(user_id: str, portfolio_id: int, position_id: int) -> bool:
    """Remove a position from a portfolio and credit cash balance."""
    supabase = get_supabase_client()
    if supabase:
        try:
            # Check ownership in Supabase
            p_check = supabase.table("user_portfolios").select("id, cash_balance").eq("id", portfolio_id).eq("user_id", user_id).execute()
            if p_check.data:
                pos = supabase.table("user_portfolio_positions").select("*").eq("position_id", position_id).eq("portfolio_id", portfolio_id).execute()
                if pos.data:
                    shares = float(pos.data[0].get("shares") or 0.0)
                    price = float(pos.data[0].get("current_price") or pos.data[0].get("average_buy_price") or 0.0)
                    returned_cash = shares * price
                    new_cash = float(p_check.data[0].get("cash_balance", 0.0)) + returned_cash
                    supabase.table("user_portfolio_positions").delete().eq("position_id", position_id).execute()
                    supabase.table("user_portfolios").update({"cash_balance": new_cash}).eq("id", portfolio_id).execute()
                    return True
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase remove_position error: {e}. Falling back to SQLite.")

    with get_db() as conn:
        p_row = conn.execute("SELECT id, cash_balance FROM user_portfolios WHERE id = ? AND user_id = ?", (portfolio_id, user_id)).fetchone()
        if not p_row:
            return False
        pos_row = conn.execute(
            "SELECT shares, current_price, average_buy_price FROM user_portfolio_positions WHERE id = ? AND portfolio_id = ?",
            (position_id, portfolio_id)
        ).fetchone()
        if not pos_row:
            return False
        shares = float(pos_row["shares"])
        price = float(pos_row["current_price"] or pos_row["average_buy_price"])
        new_cash = float(p_row["cash_balance"]) + (shares * price)
        conn.execute("DELETE FROM user_portfolio_positions WHERE id = ? AND portfolio_id = ?", (position_id, portfolio_id))
        conn.execute("UPDATE user_portfolios SET cash_balance = ? WHERE id = ?", (new_cash, portfolio_id))
        conn.commit()
        return True


def delete_user_portfolio(user_id: str, portfolio_id: int) -> bool:
    """Delete a user portfolio."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("user_portfolios").delete().eq("id", portfolio_id).eq("user_id", user_id).execute()
            return bool(res.data)
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase delete_portfolio error: {e}. Falling back to SQLite.")

    with get_db() as conn:
        cur = conn.cursor()
        cur.execute("DELETE FROM user_portfolios WHERE id = ? AND user_id = ?", (portfolio_id, user_id))
        conn.commit()
        return cur.rowcount > 0


# ==============================================================================
# STRATEGY PRESETS
# ==============================================================================

def get_user_presets(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all saved indicator strategy presets for a user."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("user_indicator_presets").select("*").eq("user_id", user_id).order("preset_id").execute()
            items = []
            for row in (res.data or []):
                ind = row.get("indicators")
                if isinstance(ind, str):
                    try:
                        ind = json.loads(ind)
                    except Exception:
                        ind = {}
                row["indicators"] = ind or {}
                items.append(row)
            if items:
                return items
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase get_presets error: {e}. Falling back to SQLite.")

    with get_db() as conn:
        rows = conn.execute(
            "SELECT id as preset_id, user_id, preset_name as name, timeframe, config_json as indicators, created_at FROM user_indicator_presets WHERE user_id = ? ORDER BY id",
            (user_id,)
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            try:
                d["indicators"] = json.loads(d["indicators"]) if isinstance(d["indicators"], str) else d["indicators"]
            except Exception:
                d["indicators"] = {}
            d["interval"] = "1d"
            result.append(d)
        return result


def create_user_preset(user_id: str, name: str, indicators: Dict[str, Any], timeframe: str = "6mo", interval: str = "1d") -> Dict[str, Any]:
    """Save an indicator preset for a user."""
    now_iso = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()

    if supabase:
        try:
            payload = {
                "user_id": user_id,
                "name": name.strip(),
                "indicators": indicators,
                "timeframe": timeframe,
                "interval": interval,
                "created_at": now_iso,
                "updated_at": now_iso
            }
            res = supabase.table("user_indicator_presets").insert(payload).execute()
            if res.data:
                row = res.data[0]
                row["indicators"] = indicators
                return row
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase create_preset error: {e}. Falling back to SQLite.")

    with get_db() as conn:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO user_indicator_presets (user_id, preset_name, timeframe, config_json, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?)
            """,
            (user_id, name.strip(), timeframe, json.dumps(indicators), now_iso, now_iso)
        )
        preset_id = cur.lastrowid
        conn.commit()
        return {
            "preset_id": preset_id,
            "user_id": user_id,
            "name": name.strip(),
            "indicators": indicators,
            "timeframe": timeframe,
            "interval": interval,
            "created_at": now_iso
        }


def delete_user_preset(user_id: str, preset_id: int) -> bool:
    """Delete a saved indicator preset."""
    supabase = get_supabase_client()
    if supabase:
        try:
            res = supabase.table("user_indicator_presets").delete().eq("preset_id", preset_id).eq("user_id", user_id).execute()
            return bool(res.data)
        except Exception as e:
            logger.warning(f"[UserPlatformRepo] Supabase delete_preset error: {e}. Falling back to SQLite.")

    with get_db() as conn:
        cur = conn.cursor()
        cur.execute("DELETE FROM user_indicator_presets WHERE id = ? AND user_id = ?", (preset_id, user_id))
        conn.commit()
        return cur.rowcount > 0
