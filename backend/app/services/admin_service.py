import json
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from ..db.database import get_db, get_supabase
from ..services.yfinance_service import market_cache

logger = logging.getLogger(__name__)

def log_admin_action(
    admin_id: str,
    action: str,
    target_user_id: Optional[str] = None,
    target_resource: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None
) -> None:
    """Record an audit trail event for administrative operations."""
    now = datetime.now(timezone.utc).isoformat()
    details_str = json.dumps(details or {})

    # Supabase cloud
    sp = get_supabase()
    if sp:
        try:
            sp.table("admin_audit_log").insert({
                "admin_user_id": admin_id,
                "action": action,
                "target_user_id": target_user_id,
                "target_resource": target_resource,
                "details": details or {},
                "ip_address": ip_address,
                "created_at": now
            }).execute()
        except Exception as e:
            logger.warning(f"[AdminService] Supabase audit log error: {e}")

    # SQLite
    try:
        with get_db() as conn:
            conn.execute("""
                INSERT INTO admin_audit_log (admin_user_id, action, target_user_id, target_resource, details, ip_address, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            """, (admin_id, action, target_user_id, target_resource, details_str, ip_address, now))
            conn.commit()
    except Exception as e:
        logger.error(f"[AdminService] Failed to write local audit log: {e}")


def get_users_list(page: int = 1, limit: int = 50) -> Dict[str, Any]:
    """Retrieve paginated user list with activity status and platform stats."""
    offset = (max(page, 1) - 1) * limit
    users = []
    total_count = 0

    with get_db() as conn:
        count_row = conn.execute("SELECT COUNT(*) as cnt FROM users").fetchone()
        total_count = count_row["cnt"] if count_row else 0

        rows = conn.execute("""
            SELECT id, username, email, full_name, role, is_active, created_at
            FROM users
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?
        """, (limit, offset)).fetchall()

        for r in rows:
            u = dict(r)
            if u.get("email") == "admin517@gmail.com":
                u["role"] = "admin"
            u["is_active"] = bool(u.get("is_active", 1))

            # Count user's watchlists and portfolios
            wl_cnt = conn.execute("SELECT COUNT(*) as cnt FROM user_watchlists WHERE user_id = ?", (u["id"],)).fetchone()
            pf_cnt = conn.execute("SELECT COUNT(*) as cnt FROM user_portfolios WHERE user_id = ?", (u["id"],)).fetchone()
            u["watchlists_count"] = wl_cnt["cnt"] if wl_cnt else 0
            u["portfolios_count"] = pf_cnt["cnt"] if pf_cnt else 0
            users.append(u)

    return {
        "users": users,
        "total": total_count,
        "page": page,
        "limit": limit
    }


def toggle_user_status(admin_id: str, target_user_id: str, is_active: bool) -> Dict[str, Any]:
    """Enable or disable user account."""
    status_int = 1 if is_active else 0
    now = datetime.now(timezone.utc).isoformat()

    # Supabase sync
    sp = get_supabase()
    if sp:
        try:
            sp.table("users").update({"is_active": status_int}).eq("id", target_user_id).execute()
        except Exception as e:
            logger.warning(f"[AdminService] Supabase toggle status error: {e}")

    with get_db() as conn:
        conn.execute("UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?", (status_int, now, target_user_id))
        conn.commit()

    log_admin_action(
        admin_id=admin_id,
        action="UPDATE_USER_STATUS",
        target_user_id=target_user_id,
        details={"new_status": "active" if is_active else "disabled"}
    )

    return {
        "status": "success",
        "user_id": target_user_id,
        "is_active": is_active
    }


def get_system_stats() -> Dict[str, Any]:
    """Aggregate high-level system metrics."""
    with get_db() as conn:
        total_users = conn.execute("SELECT COUNT(*) as cnt FROM users").fetchone()["cnt"]
        active_users = conn.execute("SELECT COUNT(*) as cnt FROM users WHERE is_active = 1").fetchone()["cnt"]
        total_watchlists = conn.execute("SELECT COUNT(*) as cnt FROM user_watchlists").fetchone()["cnt"]
        total_portfolios = conn.execute("SELECT COUNT(*) as cnt FROM user_portfolios").fetchone()["cnt"]
        total_positions = conn.execute("SELECT COUNT(*) as cnt FROM user_portfolio_positions").fetchone()["cnt"]
        total_presets = conn.execute("SELECT COUNT(*) as cnt FROM user_strategy_presets").fetchone()["cnt"]

    # In-memory cache stats
    cache_entries = len(market_cache) if isinstance(market_cache, dict) else len(getattr(market_cache, "_cache", {}))

    return {
        "total_users": total_users,
        "active_users": active_users,
        "total_watchlists": total_watchlists,
        "total_portfolios": total_portfolios,
        "total_positions": total_positions,
        "total_strategy_presets": total_presets,
        "in_memory_cache_entries": cache_entries,
        "server_status": "OPERATIONAL",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }


def clear_system_caches(admin_id: str) -> Dict[str, Any]:
    """Clear memory caches across services to force fresh market data fetching."""
    cleared_count = 0
    try:
        if isinstance(market_cache, dict):
            cleared_count = len(market_cache)
            market_cache.clear()
        else:
            cache_dict = getattr(market_cache, "_cache", {})
            cleared_count = len(cache_dict)
            cache_dict.clear()
    except Exception as e:
        logger.warning(f"[AdminService] Cache clear warning: {e}")

    log_admin_action(
        admin_id=admin_id,
        action="CLEAR_SERVER_CACHE",
        target_resource="market_cache",
        details={"cleared_entries": cleared_count}
    )

    return {
        "status": "success",
        "message": f"Successfully cleared {cleared_count} memory cache items.",
        "cleared_count": cleared_count
    }


def get_audit_logs(page: int = 1, limit: int = 50) -> Dict[str, Any]:
    """Retrieve paginated admin audit trail."""
    offset = (max(page, 1) - 1) * limit
    logs = []
    total = 0

    with get_db() as conn:
        cnt_row = conn.execute("SELECT COUNT(*) as cnt FROM admin_audit_log").fetchone()
        total = cnt_row["cnt"] if cnt_row else 0

        rows = conn.execute("""
            SELECT id, admin_user_id, action, target_user_id, target_resource, details, ip_address, created_at
            FROM admin_audit_log
            ORDER BY id DESC
            LIMIT ? OFFSET ?
        """, (limit, offset)).fetchall()

        for r in rows:
            item = dict(r)
            try:
                item["details"] = json.loads(item["details"]) if isinstance(item["details"], str) else item["details"]
            except Exception:
                pass
            logs.append(item)

    return {
        "logs": logs,
        "total": total,
        "page": page,
        "limit": limit
    }
