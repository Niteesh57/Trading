import json

from ..db.database import execute, get_db, load_json, query_all, query_one
from .responses import present_turn


_COLUMNS = "request_id, message, reply, actions, evidence, results, created_at"


def voice_preference(user_id):
    row = query_one("SELECT assistant_voice FROM users WHERE id = :uid", {"uid": user_id})
    return load_json(row["assistant_voice"], {"engine": "auto"}) if row else {"engine": "auto"}


def save_voice_preference(user_id, preference):
    value = preference.model_dump(exclude_none=True)
    execute("UPDATE users SET assistant_voice = :voice WHERE id = :uid",
            {"uid": user_id, "voice": json.dumps(value) if preference.engine != "auto" else None})
    return value


def _decode(row):
    if row:
        for key in ("actions", "evidence", "results"):
            row[key] = load_json(row[key], None if key == "results" else [])
    return present_turn(row)


def history(user_id, limit=40, before=None):
    clause = "AND id < (SELECT id FROM assistant_turns WHERE user_id = :uid AND request_id = :before)" if before else ""
    rows = query_all(f"SELECT {_COLUMNS} FROM assistant_turns WHERE user_id = :uid {clause} ORDER BY id DESC LIMIT :limit",
                     {"uid": user_id, "limit": limit, "before": str(before)})
    return [_decode(row) for row in reversed(rows)]


def find(user_id, request_id, conn=None):
    return _decode(query_one(f"SELECT {_COLUMNS} FROM assistant_turns WHERE user_id = :uid AND request_id = :rid",
                             {"uid": user_id, "rid": str(request_id)}, conn=conn))


def record(user_id, request, reply, actions, evidence):
    args = {"uid": user_id, "rid": str(request.request_id), "message": request.message, "reply": reply,
            "actions": json.dumps(actions), "evidence": json.dumps(evidence), "results": None if actions else "[]"}
    with get_db() as conn:
        row = query_one(f"""
            INSERT INTO assistant_turns (user_id, request_id, message, reply, actions, evidence, results)
            VALUES (:uid, :rid, :message, :reply, :actions, :evidence, :results)
            ON CONFLICT (user_id, request_id) DO NOTHING RETURNING {_COLUMNS}
        """, args, conn=conn)
        if row:
            return _decode(row), True
        return find(user_id, request.request_id, conn), False


def finish(user_id, request_id, results, reply, evidence):
    # A retry, or a second tab, cannot overwrite an acknowledged outcome.
    with get_db() as conn:
        row = query_one(f"""
            UPDATE assistant_turns SET results = :results, reply = :reply, evidence = :evidence
            WHERE user_id = :uid AND request_id = :rid AND results IS NULL RETURNING {_COLUMNS}
        """, {"uid": user_id, "rid": str(request_id), "results": json.dumps(results), "reply": reply,
              "evidence": json.dumps(evidence)}, conn=conn)
        return _decode(row) if row else find(user_id, request_id, conn)
