"""Saved Super Formula chats. Every function filters on the user id, so one user can never read or delete
another user's chats. Deletes remove the rows from the database; nothing is soft-deleted."""
import json
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError

from ..db.database import execute, get_db, load_json, query_all, query_one

MAX_BYTES = 4_000_000  # one chat, as stored JSON


def list_sessions(user_id, limit=200):
    return query_all("""
        SELECT id, title, created_at, updated_at FROM assistant_chat_sessions
        WHERE user_id = :uid ORDER BY updated_at DESC, created_at DESC LIMIT :limit
    """, {"uid": user_id, "limit": limit})


def get_session(user_id, session_id):
    row = query_one("""
        SELECT id, title, messages, created_at, updated_at FROM assistant_chat_sessions
        WHERE user_id = :uid AND id = :sid
    """, {"uid": user_id, "sid": str(session_id)})
    if row:
        row["messages"] = load_json(row["messages"], [])
    return row


def save_session(user_id, session_id, title, messages):
    """Create the chat, or replace its title and messages. Returns the row without messages."""
    args = {"uid": user_id, "sid": str(session_id), "title": title, "messages": json.dumps(messages, ensure_ascii=False),
            "now": datetime.now(timezone.utc)}
    update = """
        UPDATE assistant_chat_sessions SET title = :title, messages = :messages, updated_at = :now
        WHERE user_id = :uid AND id = :sid
    """
    with get_db() as conn:
        if not execute(update, args, conn=conn):
            if query_one("SELECT 1 AS taken FROM assistant_chat_sessions WHERE id = :sid", args, conn=conn):
                return None  # the id belongs to someone else
            try:
                with conn.begin_nested():
                    execute("""
                        INSERT INTO assistant_chat_sessions (id, user_id, title, messages, created_at, updated_at)
                        VALUES (:sid, :uid, :title, :messages, :now, :now)
                    """, args, conn=conn)
            except IntegrityError:  # a second tab created it a moment ago
                execute(update, args, conn=conn)
        return query_one("SELECT id, title, created_at, updated_at FROM assistant_chat_sessions WHERE user_id = :uid AND id = :sid",
                         args, conn=conn)


def delete_session(user_id, session_id):
    return execute("DELETE FROM assistant_chat_sessions WHERE user_id = :uid AND id = :sid",
                   {"uid": user_id, "sid": str(session_id)}) > 0


def delete_all(user_id):
    return execute("DELETE FROM assistant_chat_sessions WHERE user_id = :uid", {"uid": user_id})
