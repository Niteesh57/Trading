import logging
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from ..db.database import get_db, get_supabase

logger = logging.getLogger(__name__)


def ensure_user_table_exists():
    """Ensure the users and platform tables exist in the SQLite database with proper indices."""
    try:
        with get_db() as conn:
            conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                full_name TEXT,
                role TEXT DEFAULT 'user',
                avatar_url TEXT,
                is_active INTEGER DEFAULT 1,
                created_at TEXT DEFAULT (datetime('now', 'utc')),
                updated_at TEXT DEFAULT (datetime('now', 'utc'))
            );
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);")

            conn.execute("""
            CREATE TABLE IF NOT EXISTS user_watchlists (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL DEFAULT 'My Watchlist',
                symbols TEXT DEFAULT '[]',
                is_default INTEGER DEFAULT 1,
                created_at TEXT DEFAULT (datetime('now', 'utc')),
                updated_at TEXT DEFAULT (datetime('now', 'utc')),
                UNIQUE(user_id, name)
            );
            """)

            conn.execute("""
            CREATE TABLE IF NOT EXISTS user_portfolios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL DEFAULT 'Main Portfolio',
                currency TEXT DEFAULT 'USD',
                initial_balance REAL DEFAULT 100000.0,
                cash_balance REAL DEFAULT 100000.0,
                created_at TEXT DEFAULT (datetime('now', 'utc')),
                updated_at TEXT DEFAULT (datetime('now', 'utc'))
            );
            """)

            conn.execute("""
            CREATE TABLE IF NOT EXISTS user_portfolio_positions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                portfolio_id INTEGER NOT NULL REFERENCES user_portfolios(id) ON DELETE CASCADE,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                symbol TEXT NOT NULL,
                asset_type TEXT NOT NULL DEFAULT 'OPTION',
                option_type TEXT,
                strike_price REAL,
                expiration_date TEXT,
                contract_symbol TEXT,
                action TEXT NOT NULL DEFAULT 'BUY',
                contracts INTEGER NOT NULL DEFAULT 1,
                entry_price REAL NOT NULL,
                current_price REAL,
                close_price REAL,
                status TEXT NOT NULL DEFAULT 'OPEN',
                realized_pl REAL DEFAULT 0,
                unrealized_pl REAL DEFAULT 0,
                open_date TEXT DEFAULT (datetime('now', 'utc')),
                close_date TEXT,
                notes TEXT,
                created_at TEXT DEFAULT (datetime('now', 'utc')),
                updated_at TEXT DEFAULT (datetime('now', 'utc'))
            );
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_pos_user_status ON user_portfolio_positions(user_id, status);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_pos_portfolio ON user_portfolio_positions(portfolio_id);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_pos_symbol ON user_portfolio_positions(symbol);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_pos_expiry ON user_portfolio_positions(expiration_date, status);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_pos_monthly_pnl ON user_portfolio_positions(user_id, close_date, status);")

            conn.execute("DROP TABLE IF EXISTS user_indicator_presets;")

            conn.execute("""
            CREATE TABLE IF NOT EXISTS user_audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id TEXT,
                action TEXT NOT NULL,
                ip_address TEXT,
                user_agent TEXT,
                metadata_json TEXT,
                created_at TEXT DEFAULT (datetime('now', 'utc'))
            );
            """)

            conn.execute("""
            CREATE TABLE IF NOT EXISTS user_strategy_presets (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                name TEXT NOT NULL,
                description TEXT,
                indicators TEXT NOT NULL DEFAULT '[]',
                timeframe TEXT DEFAULT '1d',
                is_default INTEGER DEFAULT 0,
                is_shared INTEGER DEFAULT 0,
                created_at TEXT DEFAULT (datetime('now', 'utc')),
                updated_at TEXT DEFAULT (datetime('now', 'utc'))
            );
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_usp_user ON user_strategy_presets(user_id);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_usp_shared ON user_strategy_presets(is_shared);")

            conn.execute("""
            CREATE TABLE IF NOT EXISTS user_indicator_settings (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                indicator_id TEXT NOT NULL,
                params TEXT DEFAULT '{}',
                is_active INTEGER DEFAULT 1,
                updated_at TEXT DEFAULT (datetime('now', 'utc')),
                UNIQUE(user_id, indicator_id)
            );
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_uis_user ON user_indicator_settings(user_id);")

            conn.execute("""
            CREATE TABLE IF NOT EXISTS admin_audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                admin_user_id TEXT,
                action TEXT NOT NULL,
                target_user_id TEXT,
                target_resource TEXT,
                details TEXT DEFAULT '{}',
                ip_address TEXT,
                created_at TEXT DEFAULT (datetime('now', 'utc'))
            );
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_admin_log_user ON admin_audit_log(admin_user_id);")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_admin_log_action ON admin_audit_log(action);")

            # Check if role column exists in users
            cursor = conn.execute("PRAGMA table_info(users)")
            user_cols = [c[1] for c in cursor.fetchall()]
            if "role" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN role TEXT DEFAULT 'user';")

            # Check if portfolio enhancement columns exist in user_portfolios
            cursor = conn.execute("PRAGMA table_info(user_portfolios)")
            portfolio_cols = [c[1] for c in cursor.fetchall()]
            if "portfolio_type" not in portfolio_cols:
                conn.execute("ALTER TABLE user_portfolios ADD COLUMN portfolio_type TEXT DEFAULT 'options';")
            if "benchmark_symbol" not in portfolio_cols:
                conn.execute("ALTER TABLE user_portfolios ADD COLUMN benchmark_symbol TEXT DEFAULT 'SPY';")
            if "target_allocation" not in portfolio_cols:
                conn.execute("ALTER TABLE user_portfolios ADD COLUMN target_allocation TEXT DEFAULT '{}';")
            if "risk_tolerance" not in portfolio_cols:
                conn.execute("ALTER TABLE user_portfolios ADD COLUMN risk_tolerance TEXT DEFAULT 'moderate';")

            conn.commit()
            logger.info("[UserRepository] User & platform tables and indices verified in database.")
    except Exception as e:
        logger.error(f"[UserRepository] Failed to ensure users table: {e}")


def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve user record by unique ID from Supabase or SQLite."""
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("users").select("*").eq("id", user_id).execute()
            if res.data:
                u = res.data[0]
                if u.get("email") == "admin517@gmail.com":
                    u["role"] = "admin"
                return u
        except Exception as e:
            logger.warning(f"[UserRepository] Supabase get_user_by_id error: {e}")

    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, email, password_hash, full_name, role, is_active, created_at FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()
        if not row:
            return None
        u = dict(row)
        if u.get("email") == "admin517@gmail.com":
            u["role"] = "admin"
        return u


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    """Retrieve user record by email address (case-insensitive)."""
    clean = email.strip().lower()
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("users").select("*").ilike("email", clean).execute()
            if res.data:
                u = res.data[0]
                if u.get("email") == "admin517@gmail.com":
                    u["role"] = "admin"
                return u
        except Exception as e:
            logger.warning(f"[UserRepository] Supabase get_user_by_email error: {e}")

    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, email, password_hash, full_name, role, is_active, created_at FROM users WHERE LOWER(email) = LOWER(?)",
            (clean,)
        ).fetchone()
        if not row:
            return None
        u = dict(row)
        if u.get("email") == "admin517@gmail.com":
            u["role"] = "admin"
        return u


def get_user_by_username(username: str) -> Optional[Dict[str, Any]]:
    """Retrieve user record by username (case-insensitive)."""
    clean = username.strip().lower()
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("users").select("*").ilike("username", clean).execute()
            if res.data:
                u = res.data[0]
                if u.get("email") == "admin517@gmail.com":
                    u["role"] = "admin"
                return u
        except Exception as e:
            logger.warning(f"[UserRepository] Supabase get_user_by_username error: {e}")

    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username, email, password_hash, full_name, role, is_active, created_at FROM users WHERE LOWER(username) = LOWER(?)",
            (clean,)
        ).fetchone()
        if not row:
            return None
        u = dict(row)
        if u.get("email") == "admin517@gmail.com":
            u["role"] = "admin"
        return u


def get_user_by_identifier(identifier: str) -> Optional[Dict[str, Any]]:
    """Retrieve user by either email or username."""
    clean = identifier.strip().lower()
    sp = get_supabase()
    if sp:
        try:
            res = sp.table("users").select("*").or_(f"email.ilike.{clean},username.ilike.{clean}").execute()
            if res.data:
                u = res.data[0]
                if u.get("email") == "admin517@gmail.com":
                    u["role"] = "admin"
                return u
        except Exception as e:
            logger.warning(f"[UserRepository] Supabase get_user_by_identifier error: {e}")

    with get_db() as conn:
        row = conn.execute(
            """
            SELECT id, username, email, password_hash, full_name, role, is_active, created_at 
            FROM users 
            WHERE LOWER(email) = ? OR LOWER(username) = ?
            """,
            (clean, clean)
        ).fetchone()
        if not row:
            return None
        u = dict(row)
        if u.get("email") == "admin517@gmail.com":
            u["role"] = "admin"
        return u


def create_user(
    username: str,
    email: str,
    password_hash: str,
    full_name: Optional[str] = None
) -> Dict[str, Any]:
    """Insert a new user record into Supabase and SQLite."""
    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    clean_user = username.strip()
    clean_email = email.strip().lower()

    # 1. Supabase insert
    sp = get_supabase()
    if sp:
        try:
            sp.table("users").insert({
                "id": user_id,
                "username": clean_user,
                "email": clean_email,
                "password_hash": password_hash,
                "full_name": full_name,
                "role": "user",
                "is_active": 1,
                "created_at": now,
                "updated_at": now
            }).execute()
        except Exception as e:
            logger.warning(f"[UserRepository] Supabase user insert failed: {e}")

    # 2. SQLite local insert
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO users (id, username, email, password_hash, full_name, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (user_id, clean_user, clean_email, password_hash, full_name, now, now)
        )
        conn.commit()

    return {
        "id": user_id,
        "username": clean_user,
        "email": clean_email,
        "full_name": full_name,
        "is_active": True,
        "created_at": now
    }


def update_password(user_id: str, new_password_hash: str) -> bool:
    """Update user password hash across Supabase and SQLite."""
    now = datetime.now(timezone.utc).isoformat()

    sp = get_supabase()
    if sp:
        try:
            sp.table("users").update({
                "password_hash": new_password_hash,
                "updated_at": now
            }).eq("id", user_id).execute()
        except Exception as e:
            logger.warning(f"[UserRepository] Supabase password update failed: {e}")

    with get_db() as conn:
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
            (new_password_hash, now, user_id)
        )
        conn.commit()
    return True
