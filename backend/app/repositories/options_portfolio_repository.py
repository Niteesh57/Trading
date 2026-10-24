import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from ..db.database import get_db, get_supabase

logger = logging.getLogger(__name__)


# ============================================================================
# Portfolios CRUD
# ============================================================================

def create_portfolio(user_id: str, name: str) -> Dict[str, Any]:
    """Create a new portfolio for the user in Supabase and SQLite."""
    now = datetime.now(timezone.utc).isoformat()
    clean_name = name.strip()

    # 1. Supabase insert
    sp = get_supabase()
    created_id = None
    if sp:
        try:
            res = sp.table("user_portfolios").insert({
                "user_id": user_id,
                "name": clean_name,
                "currency": "USD",
                "initial_balance": 100000.0,
                "cash_balance": 100000.0,
                "created_at": now,
                "updated_at": now
            }).execute()
            if res.data:
                created_id = res.data[0]["id"]
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase create_portfolio error: {e}")

    # 2. SQLite insert
    with get_db() as conn:
        if created_id:
            conn.execute(
                """
                INSERT OR REPLACE INTO user_portfolios (id, user_id, name, currency, initial_balance, cash_balance, created_at, updated_at)
                VALUES (?, ?, ?, 'USD', 100000.0, 100000.0, ?, ?)
                """,
                (created_id, user_id, clean_name, now, now)
            )
        else:
            cur = conn.execute(
                """
                INSERT INTO user_portfolios (user_id, name, currency, initial_balance, cash_balance, created_at, updated_at)
                VALUES (?, ?, 'USD', 100000.0, 100000.0, ?, ?)
                """,
                (user_id, clean_name, now, now)
            )
            created_id = cur.lastrowid
        conn.commit()

    return {
        "id": created_id,
        "user_id": user_id,
        "name": clean_name,
        "total_open_value": 0.0,
        "total_unrealized_pl": 0.0,
        "total_realized_pl": 0.0,
        "open_positions_count": 0,
        "positions": [],
        "created_at": now
    }


def get_portfolios_by_user(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all portfolios for the given user."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_portfolios").select("*").eq("user_id", user_id).order("id").execute()
            if res.data:
                return res.data
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase get_portfolios error: {e}")

    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM user_portfolios WHERE user_id = ? ORDER BY id ASC",
            (user_id,)
        ).fetchall()
        return [dict(r) for r in rows]


def delete_portfolio(user_id: str, portfolio_id: int) -> bool:
    """Delete a portfolio and all child positions."""
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_portfolios").delete().eq("id", portfolio_id).eq("user_id", user_id).execute()
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase delete_portfolio error: {e}")

    with get_db() as conn:
        conn.execute(
            "DELETE FROM user_portfolios WHERE id = ? AND user_id = ?",
            (portfolio_id, user_id)
        )
        conn.commit()
    return True


# ============================================================================
# Options Positions CRUD & Lifecycle Persistence
# ============================================================================

def create_position(user_id: str, portfolio_id: int, pos: Dict[str, Any]) -> Dict[str, Any]:
    """Insert a new option or stock position."""
    now = datetime.now(timezone.utc).isoformat()
    symbol = pos["symbol"].strip().upper()
    asset_type = pos.get("asset_type", "OPTION").upper()
    option_type = (pos.get("option_type") or "CALL").upper() if asset_type == "OPTION" else None
    strike_price = float(pos["strike_price"]) if pos.get("strike_price") is not None else None
    expiration_date = pos.get("expiration_date")
    contract_symbol = pos.get("contract_symbol")
    action = pos.get("action", "BUY").upper()
    contracts = int(pos.get("contracts", 1))
    entry_price = float(pos["entry_price"])
    current_price = float(pos.get("current_price") or entry_price)
    notes = pos.get("notes")

    # Initial unrealized calculation
    multiplier = 100 if asset_type == "OPTION" else 1
    total_cost = entry_price * contracts * multiplier
    market_val = current_price * contracts * multiplier
    unrealized = (market_val - total_cost) if action == "BUY" else (total_cost - market_val)

    created_id = None
    sp = get_supabase()
    if sp:
        try:
            sp_data = {
                "portfolio_id": portfolio_id,
                "user_id": user_id,
                "symbol": symbol,
                "asset_type": asset_type,
                "option_type": option_type,
                "strike_price": strike_price,
                "expiration_date": expiration_date,
                "contract_symbol": contract_symbol,
                "action": action,
                "contracts": contracts,
                "entry_price": entry_price,
                "current_price": current_price,
                "status": "OPEN",
                "realized_pl": 0.0,
                "unrealized_pl": unrealized,
                "open_date": now,
                "notes": notes,
                "created_at": now,
                "updated_at": now
            }
            res = sp.table("user_portfolio_positions").insert(sp_data).execute()
            if res.data:
                created_id = res.data[0]["id"]
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase create_position error: {e}")

    with get_db() as conn:
        if created_id:
            conn.execute(
                """
                INSERT OR REPLACE INTO user_portfolio_positions (
                    id, portfolio_id, user_id, symbol, asset_type, option_type, strike_price,
                    expiration_date, contract_symbol, action, contracts, entry_price,
                    current_price, status, realized_pl, unrealized_pl, open_date, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', 0.0, ?, ?, ?, ?, ?)
                """,
                (
                    created_id, portfolio_id, user_id, symbol, asset_type, option_type, strike_price,
                    expiration_date, contract_symbol, action, contracts, entry_price,
                    current_price, unrealized, now, notes, now, now
                )
            )
        else:
            cur = conn.execute(
                """
                INSERT INTO user_portfolio_positions (
                    portfolio_id, user_id, symbol, asset_type, option_type, strike_price,
                    expiration_date, contract_symbol, action, contracts, entry_price,
                    current_price, status, realized_pl, unrealized_pl, open_date, notes, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', 0.0, ?, ?, ?, ?, ?)
                """,
                (
                    portfolio_id, user_id, symbol, asset_type, option_type, strike_price,
                    expiration_date, contract_symbol, action, contracts, entry_price,
                    current_price, unrealized, now, notes, now, now
                )
            )
            created_id = cur.lastrowid
        conn.commit()

    return {
        "id": created_id,
        "portfolio_id": portfolio_id,
        "user_id": user_id,
        "symbol": symbol,
        "asset_type": asset_type,
        "option_type": option_type,
        "strike_price": strike_price,
        "expiration_date": expiration_date,
        "contract_symbol": contract_symbol,
        "action": action,
        "contracts": contracts,
        "entry_price": entry_price,
        "current_price": current_price,
        "close_price": None,
        "status": "OPEN",
        "total_cost": total_cost,
        "market_value": market_val,
        "unrealized_pl": unrealized,
        "realized_pl": 0.0,
        "open_date": now,
        "close_date": None,
        "notes": notes
    }


def get_positions_by_portfolio(portfolio_id: int, status: Optional[str] = None) -> List[Dict[str, Any]]:
    """Retrieve positions in a portfolio with optional status filtering."""
    sp = get_supabase()
    if sp:
        try:
            q = sp.table("user_portfolio_positions").select("*").eq("portfolio_id", portfolio_id)
            if status:
                q = q.eq("status", status.upper())
            res = q.order("id", desc=True).execute()
            if res.data:
                return res.data
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase get_positions_by_portfolio error: {e}")

    with get_db() as conn:
        if status:
            rows = conn.execute(
                "SELECT * FROM user_portfolio_positions WHERE portfolio_id = ? AND UPPER(status) = ? ORDER BY id DESC",
                (portfolio_id, status.upper())
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM user_portfolio_positions WHERE portfolio_id = ? ORDER BY id DESC",
                (portfolio_id,)
            ).fetchall()
        return [dict(r) for r in rows]


def get_open_positions_by_user(user_id: str) -> List[Dict[str, Any]]:
    """Fetch all active OPEN positions for market-to-market pricing and expiry checks."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_portfolio_positions").select("*").eq("user_id", user_id).eq("status", "OPEN").execute()
            if res.data:
                return res.data
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase get_open_positions_by_user error: {e}")

    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM user_portfolio_positions WHERE user_id = ? AND status = 'OPEN'",
            (user_id,)
        ).fetchall()
        return [dict(r) for r in rows]


def get_position_by_id(position_id: int, user_id: str) -> Optional[Dict[str, Any]]:
    """Fetch position by ID and verify user ownership."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_portfolio_positions").select("*").eq("id", position_id).eq("user_id", user_id).execute()
            if res.data:
                return res.data[0]
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase get_position_by_id error: {e}")

    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM user_portfolio_positions WHERE id = ? AND user_id = ?",
            (position_id, user_id)
        ).fetchone()
        if not row:
            return None
        return dict(row)


def update_position_pricing(position_id: int, current_price: float, unrealized_pl: float) -> bool:
    """Update mark-to-market current price and unrealized return for an open position."""
    now = datetime.now(timezone.utc).isoformat()
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_portfolio_positions").update({
                "current_price": current_price,
                "unrealized_pl": unrealized_pl,
                "updated_at": now
            }).eq("id", position_id).execute()
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase update_position_pricing error: {e}")

    with get_db() as conn:
        conn.execute(
            "UPDATE user_portfolio_positions SET current_price = ?, unrealized_pl = ?, updated_at = ? WHERE id = ?",
            (current_price, unrealized_pl, now, position_id)
        )
        conn.commit()
    return True


def square_off_position(position_id: int, close_price: float, realized_pl: float, close_date: str) -> bool:
    """Close an open position early (Square-off), booking realized P&L."""
    now = datetime.now(timezone.utc).isoformat()
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_portfolio_positions").update({
                "status": "CLOSED",
                "close_price": close_price,
                "realized_pl": realized_pl,
                "unrealized_pl": 0.0,
                "close_date": close_date or now,
                "updated_at": now
            }).eq("id", position_id).execute()
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase square_off_position error: {e}")

    with get_db() as conn:
        conn.execute(
            """
            UPDATE user_portfolio_positions 
            SET status = 'CLOSED', close_price = ?, realized_pl = ?, unrealized_pl = 0.0, close_date = ?, updated_at = ?
            WHERE id = ?
            """,
            (close_price, realized_pl, close_date or now, now, position_id)
        )
        conn.commit()
    return True


def expire_position(position_id: int, close_price: float, realized_pl: float, close_date: str) -> bool:
    """Mark an option position as EXPIRED with its final settlement payoff."""
    now = datetime.now(timezone.utc).isoformat()
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_portfolio_positions").update({
                "status": "EXPIRED",
                "close_price": close_price,
                "realized_pl": realized_pl,
                "unrealized_pl": 0.0,
                "close_date": close_date or now,
                "updated_at": now
            }).eq("id", position_id).execute()
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase expire_position error: {e}")

    with get_db() as conn:
        conn.execute(
            """
            UPDATE user_portfolio_positions 
            SET status = 'EXPIRED', close_price = ?, realized_pl = ?, unrealized_pl = 0.0, close_date = ?, updated_at = ?
            WHERE id = ?
            """,
            (close_price, realized_pl, close_date or now, now, position_id)
        )
        conn.commit()
    return True


def delete_position(position_id: int, user_id: str) -> bool:
    """Permanently delete a position record."""
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_portfolio_positions").delete().eq("id", position_id).eq("user_id", user_id).execute()
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase delete_position error: {e}")

    with get_db() as conn:
        conn.execute(
            "DELETE FROM user_portfolio_positions WHERE id = ? AND user_id = ?",
            (position_id, user_id)
        )
        conn.commit()
    return True


def get_closed_positions_by_user(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all closed and expired positions for monthly P&L reporting."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_portfolio_positions").select("*")\
                .eq("user_id", user_id)\
                .in_("status", ["CLOSED", "EXPIRED"])\
                .order("close_date", desc=True)\
                .execute()
            if res.data:
                return res.data
        except Exception as e:
            logger.warning(f"[OptionsRepo] Supabase get_closed_positions_by_user error: {e}")

    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT * FROM user_portfolio_positions 
            WHERE user_id = ? AND status IN ('CLOSED', 'EXPIRED')
            ORDER BY close_date DESC, id DESC
            """,
            (user_id,)
        ).fetchall()
        return [dict(r) for r in rows]
