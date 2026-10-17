import os
import time
import logging
import sqlite3
import threading
import functools
import contextvars
import concurrent.futures
from contextlib import contextmanager
from typing import List, Dict, Any, Optional

from ..config import (
    DATABASE_PATH,
    DB_TYPE,
    DB_SERVER,
    DB_PORT,
    DB_USER,
    DB_PASSWORD,
    DB_NAME,
    SUPABASE_URL,
    SUPABASE_KEY
)

try:
    from supabase import create_client, Client
    supabase_client: Optional[Client] = create_client(SUPABASE_URL, SUPABASE_KEY) if (SUPABASE_URL and SUPABASE_KEY) else None
except Exception as _e:
    supabase_client = None

logger = logging.getLogger(__name__)

# Context variable to force local SQLite connection during fallbacks/retries
_force_local_var = contextvars.ContextVar("force_local", default=False)

@contextmanager
def _force_local_db():
    """Context manager to force using local SQLite for immediate retries."""
    token = _force_local_var.set(True)
    try:
        yield
    finally:
        _force_local_var.reset(token)

# Cloud database state & background wake-up management
_cloud_available = False
_cloud_warming_up = False
_last_warmup_attempt = 0.0
_warmup_lock = threading.Lock()
_WARMUP_COOLDOWN = 30.0  # Min seconds before re-attempting background wake-up if it failed

# Dedicated thread pool for enforcing strict 1.0s hard timeout on cloud connection attempts
_conn_limiter_executor = concurrent.futures.ThreadPoolExecutor(max_workers=2, thread_name_prefix="db_conn_limiter")


class RowDict(dict):
    """Row wrapper that supports both dictionary access r['col'] and index access r[0]."""
    def __init__(self, columns, values):
        super().__init__(zip(columns, values))
        self._values = list(values)

    def __getitem__(self, item):
        if isinstance(item, int):
            return self._values[item]
        return super().__getitem__(item)


class DBCursor:
    """Universal cursor wrapper normalizing pyodbc, pymssql, and sqlite3."""
    def __init__(self, cur, driver: str):
        self.cur = cur
        self.driver = driver

    def execute(self, sql: str, params: tuple = ()):
        if self.driver == "pymssql" and params:
            sql = sql.replace("?", "%s")
        if params:
            self.cur.execute(sql, params)
        else:
            self.cur.execute(sql)
        return self

    def executemany(self, sql: str, params_list: list = []):
        if self.driver == "pymssql" and params_list:
            sql = sql.replace("?", "%s")
        self.cur.executemany(sql, params_list)
        return self

    def fetchone(self):
        row = self.cur.fetchone()
        if row is None:
            return None
        if self.driver == "sqlite":
            return row
        columns = [c[0] for c in self.cur.description] if self.cur.description else []
        return RowDict(columns, row)

    def fetchall(self):
        rows = self.cur.fetchall()
        if self.driver == "sqlite":
            return rows
        columns = [c[0] for c in self.cur.description] if self.cur.description else []
        return [RowDict(columns, r) for r in rows]


class DBConnection:
    """Universal connection wrapper."""
    def __init__(self, raw_conn, driver: str):
        self.raw_conn = raw_conn
        self.driver = driver

    @property
    def is_mssql(self) -> bool:
        return self.driver in ("pyodbc", "pymssql")

    def cursor(self):
        return DBCursor(self.raw_conn.cursor(), self.driver)

    def execute(self, sql: str, params: tuple = ()):
        cur = self.cursor()
        return cur.execute(sql, params)

    def executemany(self, sql: str, params_list: list = []):
        cur = self.cursor()
        return cur.executemany(sql, params_list)

    def commit(self):
        if hasattr(self.raw_conn, "commit"):
            self.raw_conn.commit()

    def close(self):
        try:
            self.raw_conn.close()
        except Exception:
            pass


def _connect_local_sqlite() -> DBConnection:
    """Connect to local SQLite database with WAL and performance pragmas."""
    raw_conn = sqlite3.connect(str(DATABASE_PATH), timeout=10.0)
    raw_conn.row_factory = sqlite3.Row
    try:
        raw_conn.execute("PRAGMA journal_mode = WAL;")
        raw_conn.execute("PRAGMA synchronous = NORMAL;")
        raw_conn.execute("PRAGMA cache_size = -32000;")
    except Exception:
        pass
    return DBConnection(raw_conn, driver="sqlite")


def trigger_cloud_connect():
    """Trigger background wake-up and connection to Azure SQL Serverless without blocking requests."""
    global _cloud_warming_up, _last_warmup_attempt
    if DB_TYPE.lower() != "mssql":
        return

    with _warmup_lock:
        now = time.time()
        if _cloud_warming_up:
            return
        if now - _last_warmup_attempt < _WARMUP_COOLDOWN:
            return
        _cloud_warming_up = True
        _last_warmup_attempt = now

    t = threading.Thread(target=_cloud_connect_worker, daemon=True, name="azure-sql-wake-up")
    t.start()


def _cloud_connect_worker():
    """Background worker that patiently wakes up Azure SQL Serverless (can take up to 45s)."""
    global _cloud_available, _cloud_warming_up
    logger.info("[DB] Azure SQL Serverless background wake-up initiated. Serving from local SQLite in the meantime.")
    raw_conn = None
    driver_used = None

    try:
        # 1. Try pyodbc
        try:
            import pyodbc
            drivers = ["ODBC Driver 18 for SQL Server", "ODBC Driver 17 for SQL Server", "SQL Server"]
            installed = pyodbc.drivers()
            for d in drivers:
                if d in installed:
                    conn_str = f"DRIVER={{{d}}};SERVER={DB_SERVER},{DB_PORT};DATABASE={DB_NAME};UID={DB_USER};PWD={DB_PASSWORD};LoginTimeout=45;Connection Timeout=45;"
                    if "18" in d:
                        conn_str += "TrustServerCertificate=yes;"
                    raw_conn = pyodbc.connect(conn_str, timeout=45)
                    driver_used = f"pyodbc ({d})"
                    break
        except Exception as e:
            logger.debug(f"[DB] pyodbc background wake-up attempt: {e}")

        # 2. Try pymssql if pyodbc didn't connect
        if not raw_conn:
            try:
                import pymssql
                user_candidates = [DB_USER]
                server_prefix = DB_SERVER.split('.')[0] if '.' in DB_SERVER else ""
                if server_prefix and f"@{server_prefix}" not in DB_USER:
                    user_candidates.append(f"{DB_USER}@{server_prefix}")

                for u in user_candidates:
                    try:
                        raw_conn = pymssql.connect(
                            server=DB_SERVER,
                            port=DB_PORT,
                            user=u,
                            password=DB_PASSWORD,
                            database=DB_NAME,
                            login_timeout=45,
                            timeout=5,
                            autocommit=True
                        )
                        driver_used = "pymssql"
                        break
                    except Exception as e:
                        logger.debug(f"[DB] pymssql user {u} attempt: {e}")
            except Exception as e:
                logger.debug(f"[DB] pymssql background wake-up attempt: {e}")

        if raw_conn:
            cur = raw_conn.cursor()
            cur.execute("SELECT 1")
            cur.fetchone()
            cur.close()
            raw_conn.close()

            _cloud_available = True
            logger.info(f"[DB] Azure SQL Serverless is awake and verified via {driver_used}! Switched to cloud database.")
        else:
            _cloud_available = False
            logger.info("[DB] Azure SQL Serverless did not connect. Continuing to serve from local SQLite.")
    except Exception as e:
        _cloud_available = False
        logger.warning(f"[DB] Azure SQL Serverless background wake-up failed: {e}. Serving from local SQLite.")
    finally:
        _cloud_warming_up = False


def _raw_connect_mssql_quick() -> DBConnection:
    """Attempt an immediate connect to MSSQL with strict 1s timeout."""
    # 1. Try pyodbc
    try:
        import pyodbc
        drivers = ["ODBC Driver 18 for SQL Server", "ODBC Driver 17 for SQL Server", "SQL Server"]
        installed = pyodbc.drivers()
        for d in drivers:
            if d in installed:
                conn_str = f"DRIVER={{{d}}};SERVER={DB_SERVER},{DB_PORT};DATABASE={DB_NAME};UID={DB_USER};PWD={DB_PASSWORD};LoginTimeout=1;Connection Timeout=1;"
                if "18" in d:
                    conn_str += "TrustServerCertificate=yes;"
                raw_conn = pyodbc.connect(conn_str, timeout=1)
                try:
                    raw_conn.timeout = 1  # 1s query timeout
                except Exception:
                    pass
                return DBConnection(raw_conn, driver="pyodbc")
    except Exception:
        pass

    # 2. Try pymssql
    try:
        import pymssql
        user_candidates = [DB_USER]
        server_prefix = DB_SERVER.split('.')[0] if '.' in DB_SERVER else ""
        if server_prefix and f"@{server_prefix}" not in DB_USER:
            user_candidates.append(f"{DB_USER}@{server_prefix}")

        for u in user_candidates:
            try:
                raw_conn = pymssql.connect(
                    server=DB_SERVER,
                    port=DB_PORT,
                    user=u,
                    password=DB_PASSWORD,
                    database=DB_NAME,
                    login_timeout=1,
                    timeout=1,
                    autocommit=True
                )
                return DBConnection(raw_conn, driver="pymssql")
            except Exception:
                continue
    except Exception:
        pass

    raise ConnectionError("MSSQL connection failed or timed out within 1s")


def _connect() -> DBConnection:
    """
    Establish a database connection.
    - If force_local is active, DB_TYPE != mssql, or cloud is not yet available, immediately returns local SQLite (0ms overhead).
    - When cloud is available, connects with strict 1.0s timeout limit.
    - If connecting takes > 1.0s or fails, demotes cloud, triggers background reconnect, and immediately returns local SQLite.
    """
    global _cloud_available

    if _force_local_var.get() or DB_TYPE.lower() != "mssql":
        return _connect_local_sqlite()

    # If cloud has not been verified yet, trigger background connect and use local SQLite
    if not _cloud_available:
        trigger_cloud_connect()
        return _connect_local_sqlite()

    # Cloud was marked available; attempt fast connect under a strict 1.0-second hard deadline
    try:
        future = _conn_limiter_executor.submit(_raw_connect_mssql_quick)
        return future.result(timeout=1.0)
    except Exception as e:
        err_msg = f"{type(e).__name__}: {e}" if str(e) else type(e).__name__
        logger.warning(f"[DB] Cloud connect failed or exceeded 1.0s limit ({err_msg}). Demoting to local SQLite and waking up in background.")
        _cloud_available = False
        trigger_cloud_connect()
        return _connect_local_sqlite()


def with_local_fallback(func):
    """
    Decorator ensuring that if any database query fails or exceeds 1s on cloud MSSQL,
    it automatically demotes cloud to local, triggers background reconnect,
    and immediately executes the query on local SQLite so the user never experiences delay or errors.
    """
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except Exception as e:
            global _cloud_available
            if _cloud_available:
                logger.warning(f"[DB] Query {func.__name__} failed on cloud ({e}). Falling back to local SQLite in <= 1s!")
                _cloud_available = False
                trigger_cloud_connect()
                with _force_local_db():
                    return func(*args, **kwargs)
            raise
    return wrapper


@contextmanager
def get_db():
    """Context manager for Database connection."""
    conn = _connect()
    try:
        yield conn
    finally:
        conn.close()


def check_db_health() -> Dict[str, Any]:
    """Check connectivity to current database, reporting cloud vs local status."""
    try:
        with get_db() as conn:
            row = conn.execute("SELECT 1 AS ok").fetchone()
            ok = row[0] == 1 if row else False
            return {
                "connected": ok,
                "driver": conn.driver,
                "server": DB_SERVER if conn.is_mssql else str(DATABASE_PATH),
                "is_azure_sql": conn.is_mssql,
                "cloud_available": _cloud_available,
                "cloud_warming_up": _cloud_warming_up,
                "supabase_connected": bool(supabase_client),
                "supabase_url": SUPABASE_URL if SUPABASE_URL else None,
                "mode": "cloud_mssql" if conn.is_mssql else ("local_sqlite_warming_cloud" if _cloud_warming_up else "local_sqlite")
            }
    except Exception as e:
        return {
            "connected": False,
            "error": str(e),
            "driver": "none",
            "is_azure_sql": False,
            "cloud_available": False,
            "cloud_warming_up": _cloud_warming_up,
            "supabase_connected": bool(supabase_client),
            "supabase_url": SUPABASE_URL if SUPABASE_URL else None,
            "mode": "error"
        }


# Automatically initiate background wake-up on module import if MSSQL is configured
if DB_TYPE.lower() == "mssql":
    trigger_cloud_connect()


# ============================================================================
# Stocks & Indices Database Queries
# ============================================================================

@with_local_fallback
def search_stocks(query: str, limit: int = 25) -> List[Dict[str, Any]]:
    """
    Search stocks by ticker symbol or company name.
    Prioritizes exact ticker matches, prefix ticker matches, then name matches.
    """
    clean_q = query.strip().upper()
    if not clean_q:
        return []

    pattern_prefix = f"{clean_q}%"
    pattern_contains = f"%{clean_q}%"

    with get_db() as conn:
        if conn.is_mssql:
            sql = """
            SELECT 
                s.symbol,
                COALESCE(p.name, s.name) AS name,
                s.exchange_mic,
                s.asset_type,
                p.market_capitalization,
                p.market_cap_tier,
                p.sector,
                p.industry,
                p.logo_url,
                p.current_price,
                p.price_change_pct,
                CASE 
                    WHEN UPPER(s.symbol) = ? THEN 1
                    WHEN UPPER(s.symbol) LIKE ? THEN 2
                    WHEN UPPER(s.name) LIKE ? THEN 3
                    ELSE 4
                END AS relevance
            FROM stocks s
            LEFT JOIN company_profiles p ON s.symbol = p.symbol
            WHERE s.symbol LIKE ? OR s.name LIKE ?
            ORDER BY relevance ASC, p.market_capitalization DESC
            OFFSET 0 ROWS FETCH NEXT ? ROWS ONLY;
            """
        else:
            sql = """
            SELECT 
                s.symbol,
                COALESCE(p.name, s.name) AS name,
                s.exchange_mic,
                s.asset_type,
                p.market_capitalization,
                p.market_cap_tier,
                p.sector,
                p.industry,
                p.logo_url,
                p.current_price,
                p.price_change_pct,
                CASE 
                    WHEN UPPER(s.symbol) = ? THEN 1
                    WHEN UPPER(s.symbol) LIKE ? THEN 2
                    WHEN UPPER(s.name) LIKE ? THEN 3
                    ELSE 4
                END AS relevance
            FROM stocks s
            LEFT JOIN company_profiles p ON s.symbol = p.symbol
            WHERE s.symbol LIKE ? OR s.name LIKE ?
            ORDER BY relevance ASC, p.market_capitalization DESC NULLS LAST
            LIMIT ?;
            """
        rows = conn.execute(
            sql, 
            (clean_q, pattern_prefix, pattern_prefix, pattern_prefix, pattern_contains, limit)
        ).fetchall()
        return [dict(r) for r in rows]


@with_local_fallback
def get_indices() -> List[Dict[str, Any]]:
    """Fetch all benchmark indices with constituent counts."""
    sql = """
    SELECT 
        i.index_id,
        i.symbol,
        i.name,
        i.benchmark_type,
        i.market_cap_focus,
        i.provider,
        i.icon_url,
        COUNT(DISTINCT CASE WHEN c.is_active = 1 THEN c.symbol END) AS active_constituents
    FROM indices i
    LEFT JOIN index_constituents c ON i.index_id = c.index_id
    GROUP BY i.index_id, i.symbol, i.name, i.benchmark_type, i.market_cap_focus, i.provider, i.icon_url
    ORDER BY 
        CASE i.index_id
            WHEN 'SP500' THEN 1
            WHEN 'NASDAQ100' THEN 2
            WHEN 'DJIA' THEN 3
            WHEN 'SP400' THEN 4
            WHEN 'SP600' THEN 5
            ELSE 6
        END;
    """
    with get_db() as conn:
        rows = conn.execute(sql).fetchall()
        return [dict(r) for r in rows]


@with_local_fallback
def get_index_constituents(index_id: str, limit: int = 100, offset: int = 0) -> Dict[str, Any]:
    """Fetch constituents for a benchmark index."""
    idx = index_id.upper()
    view_map = {
        "SP500": "v_sp500",
        "NASDAQ100": "v_nasdaq100",
        "DJIA": "v_dow30",
        "SP400": "v_midcap_stocks",
        "SP600": "v_smallcap_stocks",
    }

    with get_db() as conn:
        if idx in view_map:
            view_name = view_map[idx]
            count_sql = f"SELECT COUNT(*) FROM {view_name}"
            total = conn.execute(count_sql).fetchone()[0]
            
            if conn.is_mssql:
                data_sql = f"""
                SELECT * FROM {view_name}
                ORDER BY market_capitalization DESC
                OFFSET ? ROWS FETCH NEXT ? ROWS ONLY;
                """
                rows = conn.execute(data_sql, (offset, limit)).fetchall()
            else:
                data_sql = f"""
                SELECT * FROM {view_name}
                LIMIT ? OFFSET ?;
                """
                rows = conn.execute(data_sql, (limit, offset)).fetchall()
        else:
            count_sql = "SELECT COUNT(*) FROM index_constituents WHERE index_id = ? AND is_active = 1"
            total = conn.execute(count_sql, (idx,)).fetchone()[0]

            if conn.is_mssql:
                data_sql = """
                SELECT 
                    c.symbol,
                    CASE 
                        WHEN s.name LIKE '%Class%' THEN s.name 
                        ELSE COALESCE(p.name, s.name) 
                    END AS company_name,
                    p.market_capitalization,
                    p.market_cap_tier,
                    COALESCE(c.sector, p.sector) AS sector,
                    COALESCE(c.sub_industry, p.sub_industry) AS sub_industry,
                    p.logo_url,
                    p.current_price,
                    p.price_change_pct,
                    p.weburl,
                    c.date_added
                FROM index_constituents c
                JOIN stocks s ON c.symbol = s.symbol
                LEFT JOIN company_profiles p ON c.symbol = p.symbol
                WHERE c.index_id = ? AND c.is_active = 1
                ORDER BY p.market_capitalization DESC
                OFFSET ? ROWS FETCH NEXT ? ROWS ONLY;
                """
                rows = conn.execute(data_sql, (idx, offset, limit)).fetchall()
            else:
                data_sql = """
                SELECT 
                    c.symbol,
                    CASE 
                        WHEN s.name LIKE '%Class%' THEN s.name 
                        ELSE COALESCE(p.name, s.name) 
                    END AS company_name,
                    p.market_capitalization,
                    p.market_cap_tier,
                    COALESCE(c.sector, p.sector) AS sector,
                    COALESCE(c.sub_industry, p.sub_industry) AS sub_industry,
                    p.logo_url,
                    p.current_price,
                    p.price_change_pct,
                    p.weburl,
                    c.date_added
                FROM index_constituents c
                JOIN stocks s ON c.symbol = s.symbol
                LEFT JOIN company_profiles p ON c.symbol = p.symbol
                WHERE c.index_id = ? AND c.is_active = 1
                ORDER BY p.market_capitalization DESC NULLS LAST
                LIMIT ? OFFSET ?;
                """
                rows = conn.execute(data_sql, (idx, limit, offset)).fetchall()

        return {
            "index_id": idx,
            "total": total,
            "limit": limit,
            "offset": offset,
            "constituents": [dict(r) for r in rows]
        }


@with_local_fallback
def get_market_cap_tiers() -> List[Dict[str, Any]]:
    """Fetch market cap tier breakdown."""
    with get_db() as conn:
        if conn.is_mssql:
            sql = "SELECT * FROM v_market_cap_summary ORDER BY min_cap_usd DESC;"
        else:
            sql = "SELECT * FROM v_market_cap_summary ORDER BY min_cap_usd DESC NULLS LAST;"
        rows = conn.execute(sql).fetchall()
        return [dict(r) for r in rows]


@with_local_fallback
def get_stocks_by_tier(tier_code: str, limit: int = 100, offset: int = 0) -> Dict[str, Any]:
    """Fetch stocks within a specific market cap tier."""
    tier = tier_code.upper()
    sql_count = "SELECT COUNT(*) FROM company_profiles WHERE market_cap_tier = ?"
    
    with get_db() as conn:
        total = conn.execute(sql_count, (tier,)).fetchone()[0]

        if conn.is_mssql:
            sql_data = """
            SELECT 
                p.symbol,
                p.name AS company_name,
                p.market_capitalization,
                p.market_cap_tier,
                p.sector,
                p.industry,
                p.logo_url,
                p.current_price,
                p.price_change,
                p.price_change_pct,
                p.weburl,
                s.exchange_mic
            FROM company_profiles p
            LEFT JOIN stocks s ON p.symbol = s.symbol
            WHERE p.market_cap_tier = ?
            ORDER BY p.market_capitalization DESC
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY;
            """
            rows = conn.execute(sql_data, (tier, offset, limit)).fetchall()
        else:
            sql_data = """
            SELECT 
                p.symbol,
                p.name AS company_name,
                p.market_capitalization,
                p.market_cap_tier,
                p.sector,
                p.industry,
                p.logo_url,
                p.current_price,
                p.price_change,
                p.price_change_pct,
                p.weburl,
                s.exchange_mic
            FROM company_profiles p
            LEFT JOIN stocks s ON p.symbol = s.symbol
            WHERE p.market_cap_tier = ?
            ORDER BY p.market_capitalization DESC NULLS LAST
            LIMIT ? OFFSET ?;
            """
            rows = conn.execute(sql_data, (tier, limit, offset)).fetchall()

        return {
            "tier_code": tier,
            "total": total,
            "limit": limit,
            "offset": offset,
            "stocks": [dict(r) for r in rows]
        }


@with_local_fallback
def get_stock_profile(symbol: str) -> Optional[Dict[str, Any]]:
    """Fetch local enriched stock profile from DB."""
    sym = symbol.strip().upper()
    sql = """
    SELECT 
        s.symbol,
        COALESCE(p.name, s.name) AS name,
        s.display_symbol,
        s.asset_type,
        s.exchange_mic,
        s.currency,
        p.market_capitalization,
        p.market_cap_tier,
        p.shares_outstanding,
        p.floating_shares,
        p.logo_url,
        p.industry,
        p.sector,
        p.sub_industry,
        p.headquarters,
        p.cik,
        p.ipo_date,
        p.weburl,
        p.phone,
        p.exchange,
        p.country,
        p.current_price,
        p.price_change,
        p.price_change_pct,
        p.last_profile_sync
    FROM stocks s
    LEFT JOIN company_profiles p ON s.symbol = p.symbol
    WHERE s.symbol = ?;
    """
    with get_db() as conn:
        row = conn.execute(sql, (sym,)).fetchone()
        return dict(row) if row else None


# ============================================================================
# Investor Profiles, Holdings & Transactions
# ============================================================================

@with_local_fallback
def get_all_investors(
    investor_type: Optional[str] = None,
    category: Optional[str] = None,
    query: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> Dict[str, Any]:
    """List all investor profiles, optionally filtered by type, category, or search term."""
    with get_db() as conn:
        conditions = []
        params = []

        if query:
            pat = f"%{query.strip()}%"
            conditions.append("(name LIKE ? OR organization LIKE ? OR role LIKE ? OR company_symbol LIKE ?)")
            params.extend([pat, pat, pat, pat])

        if investor_type:
            inv_type = investor_type.upper().strip()
            if inv_type in ("INSTITUTION", "INSTITUTIONAL"):
                conditions.append("UPPER(investor_type) IN ('INSTITUTION', 'INSTITUTIONAL')")
            else:
                conditions.append("UPPER(investor_type) = ?")
                params.append(inv_type)

        if category:
            cat_pat = f"%{category.strip()}%"
            conditions.append("category LIKE ?")
            params.append(cat_pat)

        where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
        
        count_sql = f"SELECT COUNT(*) FROM v_investor_profiles_summary {where_clause};"
        total = conn.execute(count_sql, tuple(params)).fetchone()[0]

        if conn.is_mssql:
            sql = f"""
            SELECT * FROM v_investor_profiles_summary
            {where_clause}
            ORDER BY total_portfolio_value DESC
            OFFSET ? ROWS FETCH NEXT ? ROWS ONLY;
            """
            data_params = tuple(params + [offset, limit])
        else:
            sql = f"""
            SELECT * FROM v_investor_profiles_summary
            {where_clause}
            ORDER BY total_portfolio_value DESC NULLS LAST
            LIMIT ? OFFSET ?;
            """
            data_params = tuple(params + [limit, offset])

        rows = conn.execute(sql, data_params).fetchall()
        return {
            "total": total,
            "investors": [dict(r) for r in rows]
        }


@with_local_fallback
def get_investor_detail(investor_id: str) -> Optional[Dict[str, Any]]:
    """Fetch complete investor profile by slug/ID."""
    with get_db() as conn:
        row = conn.execute("SELECT * FROM investor_profiles WHERE investor_id = ?;", (investor_id,)).fetchone()
        return dict(row) if row else None


@with_local_fallback
def get_investor_portfolio(investor_id: str) -> List[Dict[str, Any]]:
    """Fetch all reported portfolio holdings for an investor."""
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT h.*, COALESCE(p.logo_url, '') AS logo_url, COALESCE(p.current_price, 0) AS current_stock_price
            FROM investor_holdings h
            LEFT JOIN company_profiles p ON h.symbol = p.symbol
            WHERE h.investor_id = ?
            ORDER BY h.market_value DESC, h.shares DESC;
            """,
            (investor_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@with_local_fallback
def get_investor_transactions(investor_id: str, limit: int = 50) -> List[Dict[str, Any]]:
    """Fetch recent SEC insider transactions or 13F changes for an investor."""
    with get_db() as conn:
        if conn.is_mssql:
            sql = """
            SELECT * FROM investor_activity
            WHERE investor_id = ?
            ORDER BY transaction_date DESC, activity_id DESC
            OFFSET 0 ROWS FETCH NEXT ? ROWS ONLY;
            """
        else:
            sql = """
            SELECT * FROM investor_activity
            WHERE investor_id = ?
            ORDER BY transaction_date DESC, activity_id DESC
            LIMIT ?;
            """
        rows = conn.execute(sql, (investor_id, limit)).fetchall()
        return [dict(r) for r in rows]


@with_local_fallback
def get_investor_categories() -> List[Dict[str, Any]]:
    """Fetch all distinct categories and their profile counts from the database."""
    with get_db() as conn:
        sql = """
        SELECT category, COUNT(*) as count
        FROM investor_profiles
        WHERE category IS NOT NULL AND category != ''
        GROUP BY category
        ORDER BY count DESC;
        """
        rows = conn.execute(sql).fetchall()
        return [{"category": r["category"], "count": r["count"]} for r in rows]


# ============================================================================
# Persistent Analytics & Summary Cache Layer (SQLite Persistent Storage)
# ============================================================================

def get_cached_analytics(cache_key: str) -> Optional[Dict[str, Any]]:
    """Retrieve persistent cached analysis with timestamp from SQLite cache."""
    try:
        conn = sqlite3.connect(str(DATABASE_PATH), timeout=10.0)
        conn.row_factory = sqlite3.Row
        cur = conn.cursor()
        cur.execute(
            "SELECT cache_key, index_id, data, updated_at, timestamp_unix FROM index_analytics_cache WHERE cache_key = ?",
            (cache_key,)
        )
        row = cur.fetchone()
        if not row:
            conn.close()
            return None
        import json
        data = json.loads(row["data"])
        updated_at_str = str(row["updated_at"]) if row["updated_at"] else None
        res = {
            "cache_key": row["cache_key"],
            "index_id": row["index_id"],
            "data": data,
            "updated_at": updated_at_str,
            "timestamp_unix": float(row["timestamp_unix"])
        }
        conn.close()
        return res
    except Exception as e:
        logger.warning(f"Error reading from SQLite index_analytics_cache: {e}")
        return None


def set_cached_analytics(cache_key: str, index_id: str, data: Dict[str, Any], timestamp_unix: float) -> bool:
    """Save persistent cached analysis with timestamp to SQLite cache."""
    try:
        import json
        json_data = json.dumps(data)
        conn = sqlite3.connect(str(DATABASE_PATH), timeout=10.0)
        cur = conn.cursor()
        cur.execute("""
            CREATE TABLE IF NOT EXISTS index_analytics_cache (
                cache_key TEXT PRIMARY KEY,
                index_id TEXT NOT NULL,
                data TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                timestamp_unix REAL NOT NULL
            );
        """)
        cur.execute("DELETE FROM index_analytics_cache WHERE cache_key = ?", (cache_key,))
        cur.execute(
            "INSERT INTO index_analytics_cache (cache_key, index_id, data, updated_at, timestamp_unix) VALUES (?, ?, ?, CURRENT_TIMESTAMP, ?)",
            (cache_key, index_id, json_data, timestamp_unix)
        )
        conn.commit()
        conn.close()
        return True
    except Exception as e:
        logger.warning(f"Error saving to SQLite index_analytics_cache: {e}")
        return False
