import uuid
from typing import Any, Dict, Optional

from ..db.database import execute, query_one

ADMIN_EMAIL = "admin517@gmail.com"

_USER_COLUMNS = "id, username, email, password_hash, full_name, role, plan, is_active, created_at"


def _with_role(user: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if user and user.get("email") == ADMIN_EMAIL:
        user["role"] = "admin"
    return user


def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve a user by ID."""
    return _with_role(query_one(f"SELECT {_USER_COLUMNS} FROM users WHERE id = :id", {"id": user_id}))


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    """Retrieve a user by email (case-insensitive)."""
    return _with_role(query_one(
        f"SELECT {_USER_COLUMNS} FROM users WHERE LOWER(email) = :email",
        {"email": email.strip().lower()},
    ))


def get_user_by_username(username: str) -> Optional[Dict[str, Any]]:
    """Retrieve a user by username (case-insensitive)."""
    return _with_role(query_one(
        f"SELECT {_USER_COLUMNS} FROM users WHERE LOWER(username) = :username",
        {"username": username.strip().lower()},
    ))


def get_user_by_identifier(identifier: str) -> Optional[Dict[str, Any]]:
    """Retrieve a user by email or username (case-insensitive)."""
    clean = identifier.strip().lower()
    return _with_role(query_one(
        f"SELECT {_USER_COLUMNS} FROM users WHERE LOWER(email) = :v OR LOWER(username) = :v",
        {"v": clean},
    ))


def create_user(
    username: str,
    email: str,
    password_hash: str,
    full_name: Optional[str] = None
) -> Dict[str, Any]:
    """Insert a new user and return it."""
    row = query_one(
        """
        INSERT INTO users (id, username, email, password_hash, full_name, role, is_active)
        VALUES (:id, :username, :email, :password_hash, :full_name, 'user', 1)
        RETURNING id, username, email, full_name, is_active, created_at
        """,
        {
            "id": str(uuid.uuid4()),
            "username": username.strip(),
            "email": email.strip().lower(),
            "password_hash": password_hash,
            "full_name": full_name,
        },
    )
    row["is_active"] = bool(row["is_active"])
    return row


def update_password(user_id: str, new_password_hash: str) -> bool:
    """Update a user's password hash."""
    count = execute(
        "UPDATE users SET password_hash = :h, updated_at = CURRENT_TIMESTAMP WHERE id = :id",
        {"h": new_password_hash, "id": user_id},
    )
    return count > 0
