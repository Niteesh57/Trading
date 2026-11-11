import json
import uuid
from typing import Any, Dict, List, Optional

from ..db.database import execute, get_db, load_json, query_all, query_one

_COLUMNS = "id, user_id, name, description, indicators, timeframe, rules, is_default, is_shared, created_at, updated_at"


def _decode(row: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if row is not None:
        row["indicators"] = load_json(row.get("indicators"), [])
        row["rules"] = load_json(row.get("rules"), None)
        row["is_default"] = bool(row.get("is_default"))
        row["is_shared"] = bool(row.get("is_shared"))
    return row


def _dump_rules(rules: Optional[Dict[str, Any]]) -> Optional[str]:
    """Rules are stored as JSON text (JSONB on Postgres); absent rules are NULL, never the string "null"."""
    return None if rules is None else json.dumps(rules)


def create_preset(user_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new strategy preset."""
    is_default = bool(data.get("is_default", False))
    with get_db() as conn:
        if is_default:
            execute("UPDATE user_strategy_presets SET is_default = :f WHERE user_id = :uid",
                    {"f": False, "uid": user_id}, conn=conn)
        row = query_one(
            f"""
            INSERT INTO user_strategy_presets (id, user_id, name, description, indicators, timeframe, rules, is_default, is_shared)
            VALUES (:id, :uid, :name, :description, :indicators, :timeframe, :rules, :is_default, :is_shared)
            RETURNING {_COLUMNS}
            """,
            {
                "id": str(uuid.uuid4()),
                "uid": user_id,
                "name": (data.get("name") or "Untitled Strategy").strip(),
                "description": data.get("description"),
                "indicators": json.dumps(data.get("indicators", [])),
                "timeframe": data.get("timeframe", "1d"),
                "rules": _dump_rules(data.get("rules")),
                "is_default": is_default,
                "is_shared": bool(data.get("is_shared", False)),
            },
            conn=conn,
        )
    return _decode(row)


def get_presets_by_user(user_id: str) -> List[Dict[str, Any]]:
    """Retrieve all strategy presets belonging to the user."""
    rows = query_all(
        f"SELECT {_COLUMNS} FROM user_strategy_presets WHERE user_id = :uid ORDER BY updated_at DESC",
        {"uid": user_id},
    )
    return [_decode(r) for r in rows]


def get_preset_by_id(preset_id: str, user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a preset the user owns, or one that is shared."""
    row = _decode(query_one(f"SELECT {_COLUMNS} FROM user_strategy_presets WHERE id = :id", {"id": preset_id}))
    if row and (row["user_id"] == user_id or row["is_shared"]):
        return row
    return None


def update_preset(preset_id: str, user_id: str, data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """Update an existing strategy preset owned by the user."""
    existing = get_preset_by_id(preset_id, user_id)
    if not existing or existing["user_id"] != user_id:
        return None

    is_default = bool(data.get("is_default", existing["is_default"]))
    with get_db() as conn:
        if is_default:
            execute("UPDATE user_strategy_presets SET is_default = :f WHERE user_id = :uid",
                    {"f": False, "uid": user_id}, conn=conn)
        row = query_one(
            f"""
            UPDATE user_strategy_presets
            SET name = :name, description = :description, indicators = :indicators, timeframe = :timeframe, rules = :rules,
                is_default = :is_default, is_shared = :is_shared, updated_at = CURRENT_TIMESTAMP
            WHERE id = :id AND user_id = :uid
            RETURNING {_COLUMNS}
            """,
            {
                "name": (data.get("name") or existing["name"]).strip(),
                "description": data.get("description", existing["description"]),
                "indicators": json.dumps(data.get("indicators", existing["indicators"])),
                "timeframe": data.get("timeframe", existing.get("timeframe") or "1d"),
                "rules": _dump_rules(data.get("rules", existing.get("rules"))),
                "is_default": is_default,
                "is_shared": bool(data.get("is_shared", existing["is_shared"])),
                "id": preset_id,
                "uid": user_id,
            },
            conn=conn,
        )
    return _decode(row)


def delete_preset(preset_id: str, user_id: str) -> bool:
    """Delete a strategy preset owned by the user."""
    return execute("DELETE FROM user_strategy_presets WHERE id = :id AND user_id = :uid",
                   {"id": preset_id, "uid": user_id}) > 0
