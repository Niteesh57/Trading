import logging
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from ..db.database import get_db

logger = logging.getLogger(__name__)


def ensure_user_table_exists():
    """Ensure the users table exists in the SQLite database with proper indices."""
    try:
        with get_db() as conn:
            conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                full_name TEXT,
                is_active INTEGER DEFAULT 1,
                created_at TEXT DEFAULT (datetime('now', 'utc')),
                updated_at TEXT DEFAULT (datetime('now', 'utc'))
            );
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);")
            conn.commit()
            logger.info("[UserRepository] Users table and indices verified in database.")
    except Exception as e:
        logger.error(f"[UserRepository] Failed to ensure users table: {e}")


def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve user record by unique ID."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, email, password_hash, full_name, is_active, created_at FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()
        if not row:
            return None
        return dict(row)


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    """Retrieve user record by email address (case-insensitive)."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, email, password_hash, full_name, is_active, created_at FROM users WHERE LOWER(email) = LOWER(?)",
            (email.strip(),)
        ).fetchone()
        if not row:
            return None
        return dict(row)


def get_user_by_username(username: str) -> Optional[Dict[str, Any]]:
    """Retrieve user record by username (case-insensitive)."""
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, email, password_hash, full_name, is_active, created_at FROM users WHERE LOWER(username) = LOWER(?)",
            (username.strip(),)
        ).fetchone()
        if not row:
            return None
        return dict(row)


def get_user_by_identifier(identifier: str) -> Optional[Dict[str, Any]]:
    """Retrieve user by either email or username."""
    clean = identifier.strip().lower()
    with get_db() as conn:
        row = conn.execute(
            """
            SELECT id, username, email, password_hash, full_name, is_active, created_at 
            FROM users 
            WHERE LOWER(email) = ? OR LOWER(username) = ?
            """,
            (clean, clean)
        ).fetchone()
        if not row:
            return None
        return dict(row)


def create_user(
    username: str,
    email: str,
    password_hash: str,
    full_name: Optional[str] = None
) -> Dict[str, Any]:
    """Insert a new user record into the database."""
    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO users (id, username, email, password_hash, full_name, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (user_id, username.strip(), email.strip().lower(), password_hash, full_name, now, now)
        )
        conn.commit()

    return {
        "id": user_id,
        "username": username.strip(),
        "email": email.strip().lower(),
        "full_name": full_name,
        "is_active": True,
        "created_at": now
    }


def update_password(user_id: str, new_password_hash: str) -> bool:
    """Update user password hash and updated_at timestamp."""
    now = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
            (new_password_hash, now, user_id)
        )
        conn.commit()
    return True
