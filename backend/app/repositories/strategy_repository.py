import json
import logging
import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from ..db.database import get_db, get_supabase

logger = logging.getLogger(__name__)

def create_preset(user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new strategy preset in Supabase or SQLite."""
    preset_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    name = data.get("name", "Untitled Strategy").strip()
    description = data.get("description")
    indicators = data.get("indicators", [])
    timeframe = data.get("timeframe", "1d")
    is_default = bool(data.get("is_default", False))
    is_shared = bool(data.get("is_shared", False))

    indicators_json = json.dumps(indicators)

    # Supabase cloud
    sp = get_supabase()
    supabase_data = None
    if sp:
        try:
            if is_default:
                sp.table("user_strategy_presets").update({"is_default": False}).eq("user_id", user_id).execute()
            res = sp.table("user_strategy_presets").insert({
                "id": preset_id,
                "user_id": user_id,
                "name": name,
                "description": description,
                "indicators": indicators,
                "timeframe": timeframe,
                "is_default": is_default,
                "is_shared": is_shared,
                "created_at": now,
                "updated_at": now
            }).execute()
            if res.data:
                supabase_data = res.data[0]
        except Exception as e:
            logger.warning(f"[StrategyRepo] Supabase insert error: {e}")

    # SQLite local mirror
    with get_db() as conn:
        if is_default:
            conn.execute("UPDATE user_strategy_presets SET is_default = 0 WHERE user_id = ?", (user_id,))
        conn.execute("""
            INSERT OR REPLACE INTO user_strategy_presets 
            (id, user_id, name, description, indicators, timeframe, is_default, is_shared, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (preset_id, user_id, name, description, indicators_json, timeframe, 1 if is_default else 0, 1 if is_shared else 0, now, now))
        conn.commit()

    if supabase_data:
        return supabase_data

    return {
        "id": preset_id,
        "user_id": user_id,
        "name": name,
        "description": description,
        "indicators": indicators,
        "timeframe": timeframe,
        "is_default": is_default,
        "is_shared": is_shared,
        "created_at": now,
        "updated_at": now
    }


def get_presets_by_user(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all strategy presets belonging to user, or shared presets."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_strategy_presets").select("*").eq("user_id", user_id).order("updated_at", desc=True).execute()
            if res.data and len(res.data) > 0:
                return res.data
        except Exception as e:
            logger.warning(f"[StrategyRepo] Supabase get_presets error: {e}")

    presets = []
    with get_db() as conn:
        rows = conn.execute("""
            SELECT id, user_id, name, description, indicators, timeframe, is_default, is_shared, created_at, updated_at
            FROM user_strategy_presets
            WHERE user_id = ?
            ORDER BY updated_at DESC
        """, (user_id,)).fetchall()
        for r in rows:
            p = dict(r)
            try:
                p["indicators"] = json.loads(p["indicators"]) if isinstance(p["indicators"], str) else p["indicators"]
            except Exception:
                p["indicators"] = []
            p["is_default"] = bool(p["is_default"])
            p["is_shared"] = bool(p["is_shared"])
            presets.append(p)
    return presets


def get_preset_by_id(preset_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a single strategy preset by ID."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("user_strategy_presets").select("*").eq("id", preset_id).execute()
            if res.data:
                p = res.data[0]
                if p["user_id"] == user_id or p.get("is_shared"):
                    return p
        except Exception as e:
            logger.warning(f"[StrategyRepo] Supabase get_preset_by_id error: {e}")

    with get_db() as conn:
        row = conn.execute("""
            SELECT id, user_id, name, description, indicators, timeframe, is_default, is_shared, created_at, updated_at
            FROM user_strategy_presets
            WHERE id = ?
        """, (preset_id,)).fetchone()
        if not row:
            return None
        p = dict(row)
        if p["user_id"] != user_id and not p["is_shared"]:
            return None
        try:
            p["indicators"] = json.loads(p["indicators"]) if isinstance(p["indicators"], str) else p["indicators"]
        except Exception:
            p["indicators"] = []
        p["is_default"] = bool(p["is_default"])
        p["is_shared"] = bool(p["is_shared"])
        return p


def update_preset(preset_id: str, user_id: str, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Update an existing strategy preset."""
    now = datetime.now(timezone.utc).isoformat()
    existing = get_preset_by_id(preset_id, user_id)
    if not existing or existing["user_id"] != user_id:
        return None

    name = data.get("name", existing["name"]).strip()
    description = data.get("description", existing["description"])
    indicators = data.get("indicators", existing["indicators"])
    timeframe = data.get("timeframe", existing.get("timeframe", "1d"))
    is_default = bool(data.get("is_default", existing.get("is_default", False)))
    is_shared = bool(data.get("is_shared", existing.get("is_shared", False)))

    indicators_json = json.dumps(indicators) if isinstance(indicators, (list, dict)) else indicators

    sp = get_supabase()
    if sp:
        try:
            if is_default:
                sp.table("user_strategy_presets").update({"is_default": False}).eq("user_id", user_id).execute()
            res = sp.table("user_strategy_presets").update({
                "name": name,
                "description": description,
                "indicators": indicators,
                "timeframe": timeframe,
                "is_default": is_default,
                "is_shared": is_shared,
                "updated_at": now
            }).eq("id", preset_id).eq("user_id", user_id).execute()
            if res.data:
                return res.data[0]
        except Exception as e:
            logger.warning(f"[StrategyRepo] Supabase update error: {e}")

    with get_db() as conn:
        if is_default:
            conn.execute("UPDATE user_strategy_presets SET is_default = 0 WHERE user_id = ?", (user_id,))
        conn.execute("""
            UPDATE user_strategy_presets
            SET name = ?, description = ?, indicators = ?, timeframe = ?, is_default = ?, is_shared = ?, updated_at = ?
            WHERE id = ? AND user_id = ?
        """, (name, description, indicators_json, timeframe, 1 if is_default else 0, 1 if is_shared else 0, now, preset_id, user_id))
        conn.commit()

    return {
        "id": preset_id,
        "user_id": user_id,
        "name": name,
        "description": description,
        "indicators": indicators,
        "timeframe": timeframe,
        "is_default": is_default,
        "is_shared": is_shared,
        "created_at": existing.get("created_at"),
        "updated_at": now
    }


def delete_preset(preset_id: str, user_id: str) -> bool:
    """Delete strategy preset by ID."""
    sp = get_supabase()
    if sp:
        try:
            sp.table("user_strategy_presets").delete().eq("id", preset_id).eq("user_id", user_id).execute()
        except Exception as e:
            logger.warning(f"[StrategyRepo] Supabase delete error: {e}")

    with get_db() as conn:
        cursor = conn.execute("DELETE FROM user_strategy_presets WHERE id = ? AND user_id = ?", (preset_id, user_id))
        conn.commit()
        return cursor.rowcount > 0
