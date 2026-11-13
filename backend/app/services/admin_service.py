import json
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import HTTPException
from ..db.database import execute, load_json, query_all, query_value, read_db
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
    try:
        execute(
            """
            INSERT INTO admin_audit_log (admin_user_id, action, target_user_id, target_resource, details, ip_address)
            VALUES (:admin_id, :action, :target_user_id, :target_resource, :details, :ip)
            """,
            {
                "admin_id": admin_id,
                "action": action,
                "target_user_id": target_user_id,
                "target_resource": target_resource,
                "details": json.dumps(details or {}),
                "ip": ip_address,
            },
        )
    except Exception as e:
        logger.error(f"[AdminService] Failed to write audit log: {e}")


def get_users_list(page: int = 1, limit: int = 50) -> Dict[str, Any]:
    """Retrieve paginated user list with activity status and platform stats."""
    offset = (max(page, 1) - 1) * limit

    with read_db() as conn:
        total_count = query_value("SELECT COUNT(*) FROM users", conn=conn) or 0
        users = query_all(
            """
            SELECT u.id, u.username, u.email, u.full_name, u.role, u.plan, u.is_active, u.created_at,
                   (SELECT COUNT(*) FROM user_watchlists w WHERE w.user_id = u.id) AS watchlists_count
            FROM users u
            ORDER BY u.created_at DESC
            LIMIT :limit OFFSET :offset
            """,
            {"limit": limit, "offset": offset}, conn=conn,
        )

    for u in users:
        if u.get("email") == "admin517@gmail.com":
            u["role"] = "admin"
        u["plan"] = "premium" if u.get("role") == "admin" else (u.get("plan") or "free")
        u["is_active"] = bool(u.get("is_active", 1))
        u["watchlists_count"] = int(u.get("watchlists_count") or 0)

    return {
        "users": users,
        "total": total_count,
        "page": page,
        "limit": limit
    }


def toggle_user_status(admin_id: str, target_user_id: str, is_active: bool) -> Dict[str, Any]:
    """Enable or disable user account."""
    execute(
        "UPDATE users SET is_active = :active, updated_at = CURRENT_TIMESTAMP WHERE id = :id",
        {"active": 1 if is_active else 0, "id": target_user_id},
    )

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


def set_user_plan(admin_id: str, target_user_id: str, plan: str) -> Dict[str, Any]:
    """Switch a user between the free and premium plan."""
    if plan not in ("free", "premium"):
        raise HTTPException(status_code=400, detail="Plan must be 'free' or 'premium'.")
    if query_value("SELECT COUNT(*) FROM users WHERE id = :id", {"id": target_user_id}) == 0:
        raise HTTPException(status_code=404, detail="User not found.")
    execute("UPDATE users SET plan = :plan, updated_at = CURRENT_TIMESTAMP WHERE id = :id", {"plan": plan, "id": target_user_id})
    log_admin_action(admin_id=admin_id, action="UPDATE_USER_PLAN", target_user_id=target_user_id, details={"new_plan": plan})
    return {"status": "success", "user_id": target_user_id, "plan": plan}


def get_system_stats() -> Dict[str, Any]:
    """Aggregate high-level system metrics."""
    with read_db() as conn:
        total_users = query_value("SELECT COUNT(*) FROM users", conn=conn)
        active_users = query_value("SELECT COUNT(*) FROM users WHERE is_active = 1", conn=conn)
        total_watchlists = query_value("SELECT COUNT(*) FROM user_watchlists", conn=conn)
        total_presets = query_value("SELECT COUNT(*) FROM user_strategy_presets", conn=conn)

    # In-memory cache stats
    cache_entries = len(market_cache) if isinstance(market_cache, dict) else len(getattr(market_cache, "_cache", {}))

    return {
        "total_users": total_users,
        "active_users": active_users,
        "total_watchlists": total_watchlists,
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

    with read_db() as conn:
        total = query_value("SELECT COUNT(*) FROM admin_audit_log", conn=conn) or 0
        logs = query_all(
            """
            SELECT id, admin_user_id, action, target_user_id, target_resource, details, ip_address, created_at
            FROM admin_audit_log
            ORDER BY id DESC
            LIMIT :limit OFFSET :offset
            """,
            {"limit": limit, "offset": offset}, conn=conn,
        )

    for item in logs:
        item["details"] = load_json(item.get("details"), {})

    return {
        "logs": logs,
        "total": total,
        "page": page,
        "limit": limit
    }
