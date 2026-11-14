"""
Database access layer.

One SQLAlchemy engine, chosen by DB_MODE:
  - DB_MODE=local  -> SQLite file at LOCAL_DB_PATH
  - otherwise      -> Supabase Postgres at DATABASE_URL (required)

There is no fallback: if the configured database is unavailable, queries raise.

SQL in this module (and the repositories) uses named parameters (:name) and only
syntax shared by Postgres and SQLite, e.g. ON CONFLICT, RETURNING, NULLS LAST.
"""
import datetime as _dt
import json
import logging
import threading
import time
from contextlib import contextmanager
from decimal import Decimal
from typing import Any, Dict, Iterator, List, Optional, Tuple

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import bindparam, create_engine, event, exc as sa_exc, text
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.engine.url import make_url

from ..config import DATABASE_URL, DB_MODE, LOCAL_DB_PATH

logger = logging.getLogger(__name__)

_engine: Optional[Engine] = None
_engine_lock = threading.Lock()
_IDLE_VERIFY_SECONDS = 30  # re-check a pooled connection only if unused for this long


class DatabaseConfigError(RuntimeError):
    """Raised when the database settings are missing or invalid."""


def _build_engine() -> Engine:
    if DB_MODE == "local":
        if not LOCAL_DB_PATH.exists():
            raise DatabaseConfigError(f"DB_MODE=local but the SQLite file does not exist: {LOCAL_DB_PATH}")
        engine = create_engine(
            f"sqlite:///{LOCAL_DB_PATH.as_posix()}",
            connect_args={"check_same_thread": False, "timeout": 10},
        )

        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _record):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA journal_mode = WAL")
            cur.execute("PRAGMA synchronous = NORMAL")
            cur.close()

        logger.info(f"[DB] Using local SQLite database: {LOCAL_DB_PATH}")
        return engine

    if not DATABASE_URL:
        raise DatabaseConfigError(
            "DATABASE_URL is not set. Set it to the Supabase Session pooler connection string, "
            "or set DB_MODE=local to use the local SQLite file."
        )

    url = make_url(DATABASE_URL)
    if url.drivername in ("postgres", "postgresql"):
        url = url.set(drivername="postgresql+psycopg")
    if not url.drivername.startswith("postgresql"):
        raise DatabaseConfigError(f"DATABASE_URL must be a PostgreSQL URL, got '{url.drivername}'.")
    if "sslmode" not in url.query:
        url = url.update_query_dict({"sslmode": "require"})

    engine = create_engine(
        url,
        pool_size=5,
        max_overflow=5,
        pool_recycle=300,
        # prepare_threshold=None keeps psycopg compatible with Supabase's transaction pooler too.
        # TCP keepalives stop NATs/pooler from silently dropping idle connections.
        connect_args={
            "connect_timeout": 10,
            "prepare_threshold": None,
            "keepalives": 1,
            "keepalives_idle": 30,
            "keepalives_interval": 10,
            "keepalives_count": 3,
        },
    )

    # pool_pre_ping would add a full network round trip (~300 ms to Supabase) to EVERY query.
    # Instead, only verify a connection that has been sitting idle long enough to have gone stale.
    @event.listens_for(engine, "checkout")
    def _verify_if_idle(dbapi_conn, record, proxy):
        last_used = record.info.get("last_used")
        if last_used is not None and time.monotonic() - last_used > _IDLE_VERIFY_SECONDS:
            try:
                dbapi_conn.execute("SELECT 1")
                dbapi_conn.rollback()
            except Exception:
                raise sa_exc.DisconnectionError("stale connection")  # pool discards it and retries

    @event.listens_for(engine, "checkin")
    def _mark_used(dbapi_conn, record):
        record.info["last_used"] = time.monotonic()

    logger.info(f"[DB] Using Supabase Postgres at {url.host}:{url.port}/{url.database}")
    return engine


def prewarm_pool(connections: int = 4) -> None:
    """Open pool connections in parallel so the first page load doesn't pay ~1.5 s per new connection."""
    engine = get_engine()
    if engine.dialect.name != "postgresql":
        return
    try:
        with ThreadPoolExecutor(max_workers=connections) as pool:
            opened = list(pool.map(lambda _: engine.connect(), range(connections)))
        for conn in opened:
            conn.close()
        logger.info(f"[DB] Pre-warmed {len(opened)} database connections.")
    except Exception as e:
        logger.warning(f"[DB] Connection pre-warm skipped: {e}")


def get_engine() -> Engine:
    """Return the process-wide engine, creating it on first use."""
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                _engine = _build_engine()
    return _engine


def dialect_name() -> str:
    return get_engine().dialect.name


@contextmanager
def get_db() -> Iterator[Connection]:
    """Transactional connection: commits on success, rolls back on error.
    Use for multi-statement writes that must succeed or fail together."""
    with get_engine().begin() as conn:
        yield conn


@contextmanager
def read_db() -> Iterator[Connection]:
    """Autocommit connection: no BEGIN/COMMIT round trips. Use for reads and single statements."""
    with get_engine().connect() as conn:
        conn = conn.execution_options(isolation_level="AUTOCOMMIT")
        yield conn


# ============================================================================
# Query helpers (normalize rows into plain JSON-friendly dicts)
# ============================================================================

def _plain(value: Any) -> Any:
    if isinstance(value, (_dt.datetime, _dt.date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    return value


def _row_dict(row: Any) -> Dict[str, Any]:
    return {k: _plain(v) for k, v in row._mapping.items()}


# Without an explicit `conn`, each helper runs its single statement in autocommit mode
# (one statement is atomic on its own), which saves two network round trips per call.

def query_all(sql: str, params: Optional[Dict[str, Any]] = None, conn: Optional[Connection] = None) -> List[Dict[str, Any]]:
    if conn is not None:
        return [_row_dict(r) for r in conn.execute(text(sql), params or {})]
    with read_db() as c:
        return [_row_dict(r) for r in c.execute(text(sql), params or {})]


def query_one(sql: str, params: Optional[Dict[str, Any]] = None, conn: Optional[Connection] = None) -> Optional[Dict[str, Any]]:
    rows = query_all(sql, params, conn)
    return rows[0] if rows else None


def query_value(sql: str, params: Optional[Dict[str, Any]] = None, conn: Optional[Connection] = None) -> Any:
    if conn is not None:
        return _plain(conn.execute(text(sql), params or {}).scalar())
    with read_db() as c:
        return _plain(c.execute(text(sql), params or {}).scalar())


def execute(sql: str, params: Optional[Dict[str, Any]] = None, conn: Optional[Connection] = None) -> int:
    """Run a write statement; returns the affected row count."""
    if conn is not None:
        return conn.execute(text(sql), params or {}).rowcount
    with read_db() as c:
        return c.execute(text(sql), params or {}).rowcount


def load_json(value: Any, default: Any) -> Any:
    """Decode a JSON column: Postgres JSONB arrives decoded, SQLite arrives as text."""
    if value is None:
        return default
    if isinstance(value, (list, dict)):
        return value
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def check_db_health() -> Dict[str, Any]:
    """Report connectivity to the configured database."""
    result: Dict[str, Any] = {"db_mode": DB_MODE, "database": None, "connected": False, "error": None}
    try:
        engine = get_engine()
        result["database"] = "sqlite" if engine.dialect.name == "sqlite" else "supabase_postgres"
        result["connected"] = query_value("SELECT 1") == 1
    except Exception as e:
        result["error"] = str(e)
    result["status"] = "healthy" if result["connected"] else "unhealthy"
    return result


# ============================================================================
# Stocks & Indices
# ============================================================================

def search_stocks(query: str, limit: int = 25) -> List[Dict[str, Any]]:
    """
    Search stocks by ticker symbol or company name.
    Prioritizes exact ticker matches, prefix ticker matches, then name matches.
    """
    q = query.strip().upper()
    if not q:
        return []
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
            WHEN UPPER(s.symbol) = :q THEN 1
            WHEN UPPER(s.symbol) LIKE :prefix THEN 2
            WHEN UPPER(s.name) LIKE :prefix THEN 3
            ELSE 4
        END AS relevance
    FROM stocks s
    LEFT JOIN company_profiles p ON s.symbol = p.symbol
    WHERE UPPER(s.symbol) LIKE :prefix OR UPPER(s.name) LIKE :contains
    ORDER BY relevance ASC, p.market_capitalization DESC NULLS LAST
    LIMIT :limit
    """
    return query_all(sql, {"q": q, "prefix": f"{q}%", "contains": f"%{q}%", "limit": limit})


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
        END
    """
    return query_all(sql)


_INDEX_VIEWS = {
    "SP500": "v_sp500",
    "NASDAQ100": "v_nasdaq100",
    "DJIA": "v_dow30",
    "SP400": "v_midcap_stocks",
    "SP600": "v_smallcap_stocks",
}


# Index membership only changes when the data pipeline runs, but the UI requests it on
# every page view (~1.2 s each against Supabase), so keep it in memory briefly.
_CONSTITUENTS_TTL_SECONDS = 300
_constituents_cache: Dict[Tuple[str, int, int], Tuple[float, Dict[str, Any]]] = {}
_constituents_lock = threading.Lock()


def get_index_constituents(index_id: str, limit: int = 100, offset: int = 0) -> Dict[str, Any]:
    """Fetch constituents for a benchmark index (cached for a few minutes)."""
    key = (index_id.upper(), limit, offset)
    now = time.monotonic()
    with _constituents_lock:
        hit = _constituents_cache.get(key)
        if hit and now - hit[0] < _CONSTITUENTS_TTL_SECONDS:
            return hit[1]
    data = _load_index_constituents(index_id, limit, offset)
    with _constituents_lock:
        _constituents_cache[key] = (now, data)
    return data


def _load_index_constituents(index_id: str, limit: int, offset: int) -> Dict[str, Any]:
    idx = index_id.upper()
    page = {"limit": limit, "offset": offset}

    with read_db() as conn:
        if idx in _INDEX_VIEWS:
            view = _INDEX_VIEWS[idx]  # whitelisted name, safe to interpolate
            total = query_value(f"SELECT COUNT(*) FROM {view}", conn=conn)
            rows = query_all(
                f"SELECT * FROM {view} ORDER BY market_capitalization DESC NULLS LAST LIMIT :limit OFFSET :offset",
                page, conn=conn,
            )
        else:
            total = query_value(
                "SELECT COUNT(*) FROM index_constituents WHERE index_id = :idx AND is_active = 1",
                {"idx": idx}, conn=conn,
            )
            rows = query_all(
                """
                SELECT
                    c.symbol,
                    CASE WHEN s.name LIKE '%Class%' THEN s.name ELSE COALESCE(p.name, s.name) END AS company_name,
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
                WHERE c.index_id = :idx AND c.is_active = 1
                ORDER BY p.market_capitalization DESC NULLS LAST
                LIMIT :limit OFFSET :offset
                """,
                {"idx": idx, **page}, conn=conn,
            )

    return {"index_id": idx, "total": total, "limit": limit, "offset": offset, "constituents": rows}


def get_index_constituent_counts() -> Dict[str, int]:
    """Active constituent count per index_id."""
    rows = query_all(
        "SELECT index_id, COUNT(DISTINCT symbol) AS cnt FROM index_constituents WHERE is_active = 1 GROUP BY index_id"
    )
    return {r["index_id"]: int(r["cnt"]) for r in rows}


def get_market_cap_tiers() -> List[Dict[str, Any]]:
    """Fetch market cap tier breakdown."""
    return query_all("SELECT * FROM v_market_cap_summary ORDER BY min_cap_usd DESC NULLS LAST")


def get_stocks_by_tier(tier_code: str, limit: int = 100, offset: int = 0) -> Dict[str, Any]:
    """Fetch stocks within a specific market cap tier."""
    tier = tier_code.upper()
    with read_db() as conn:
        total = query_value("SELECT COUNT(*) FROM company_profiles WHERE market_cap_tier = :tier", {"tier": tier}, conn=conn)
        rows = query_all(
            """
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
            WHERE p.market_cap_tier = :tier
            ORDER BY p.market_capitalization DESC NULLS LAST
            LIMIT :limit OFFSET :offset
            """,
            {"tier": tier, "limit": limit, "offset": offset}, conn=conn,
        )
    return {"tier_code": tier, "total": total, "limit": limit, "offset": offset, "stocks": rows}


_PROFILE_SELECT = """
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
"""

# Company profiles change rarely (the data pipeline refreshes them), so cache them briefly
# in memory. This avoids a database round trip on every ticker page view.
_PROFILE_TTL_SECONDS = 600
_profile_cache: Dict[str, Tuple[float, Optional[Dict[str, Any]]]] = {}
_profile_cache_lock = threading.Lock()


def get_stock_profile(symbol: str) -> Optional[Dict[str, Any]]:
    """Fetch the enriched stock profile for a symbol."""
    return get_stock_profiles([symbol]).get(symbol.strip().upper())


def get_stock_profiles(symbols: List[str]) -> Dict[str, Optional[Dict[str, Any]]]:
    """Fetch profiles for many symbols with at most one query. Returns {SYMBOL: profile or None}."""
    wanted = {s.strip().upper() for s in symbols if s and s.strip()}
    now = time.monotonic()
    result: Dict[str, Optional[Dict[str, Any]]] = {}

    with _profile_cache_lock:
        for sym in wanted:
            hit = _profile_cache.get(sym)
            if hit and now - hit[0] < _PROFILE_TTL_SECONDS:
                result[sym] = hit[1]
    missing = sorted(wanted - result.keys())

    if missing:
        stmt = text(_PROFILE_SELECT + " WHERE s.symbol IN :symbols").bindparams(bindparam("symbols", expanding=True))
        with read_db() as conn:
            rows = [_row_dict(r) for r in conn.execute(stmt, {"symbols": missing})]
        found = {r["symbol"]: r for r in rows}
        with _profile_cache_lock:
            for sym in missing:
                result[sym] = found.get(sym)
                _profile_cache[sym] = (now, result[sym])

    # Return copies so callers can't mutate cached entries.
    return {k: (dict(v) if v else None) for k, v in result.items()}


def get_company_logos() -> Dict[str, str]:
    """Map of symbol -> logo_url for every company that has a logo."""
    rows = query_all("SELECT symbol, logo_url FROM company_profiles WHERE logo_url IS NOT NULL AND logo_url != ''")
    return {r["symbol"].strip().upper(): r["logo_url"].strip() for r in rows if r["symbol"] and r["logo_url"]}


# ============================================================================
# Investor Profiles, Holdings & Transactions
# ============================================================================

def get_all_investors(
    investor_type: Optional[str] = None,
    category: Optional[str] = None,
    query: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> Dict[str, Any]:
    """List investor profiles, optionally filtered by type, category, or search term."""
    conditions: List[str] = []
    params: Dict[str, Any] = {}

    if query:
        params["q"] = f"%{query.strip().lower()}%"
        conditions.append(
            "(LOWER(name) LIKE :q OR LOWER(organization) LIKE :q OR LOWER(role) LIKE :q OR LOWER(company_symbol) LIKE :q)"
        )

    if investor_type:
        inv_type = investor_type.upper().strip()
        if inv_type in ("INSTITUTION", "INSTITUTIONAL"):
            conditions.append("UPPER(investor_type) IN ('INSTITUTION', 'INSTITUTIONAL')")
        else:
            conditions.append("UPPER(investor_type) = :inv_type")
            params["inv_type"] = inv_type

    if category:
        params["cat"] = f"%{category.strip().lower()}%"
        conditions.append("LOWER(category) LIKE :cat")

    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""

    with read_db() as conn:
        total = query_value(f"SELECT COUNT(*) FROM v_investor_profiles_summary {where}", params, conn=conn)
        rows = query_all(
            f"""
            SELECT * FROM v_investor_profiles_summary
            {where}
            ORDER BY total_portfolio_value DESC NULLS LAST
            LIMIT :limit OFFSET :offset
            """,
            {**params, "limit": limit, "offset": offset}, conn=conn,
        )
    return {"total": total, "investors": rows}


def get_investor_detail(investor_id: str) -> Optional[Dict[str, Any]]:
    """Fetch an investor profile by slug/ID."""
    return query_one("SELECT * FROM investor_profiles WHERE investor_id = :id", {"id": investor_id})


def get_investor_portfolio(investor_id: str) -> List[Dict[str, Any]]:
    """Fetch all reported holdings for an investor."""
    return query_all(
        """
        SELECT h.*, COALESCE(p.logo_url, '') AS logo_url, COALESCE(p.current_price, 0) AS current_stock_price
        FROM investor_holdings h
        LEFT JOIN company_profiles p ON h.symbol = p.symbol
        WHERE h.investor_id = :id
        ORDER BY h.market_value DESC, h.shares DESC
        """,
        {"id": investor_id},
    )


def get_investor_transactions(investor_id: str, limit: int = 50) -> List[Dict[str, Any]]:
    """Fetch recent SEC insider transactions or 13F changes for an investor."""
    return query_all(
        """
        SELECT * FROM investor_activity
        WHERE investor_id = :id
        ORDER BY transaction_date DESC, activity_id DESC
        LIMIT :limit
        """,
        {"id": investor_id, "limit": limit},
    )


def get_investor_categories() -> List[Dict[str, Any]]:
    """Distinct investor categories with profile counts."""
    rows = query_all(
        """
        SELECT category, COUNT(*) AS count
        FROM investor_profiles
        WHERE category IS NOT NULL AND category != ''
        GROUP BY category
        ORDER BY count DESC
        """
    )
    return [{"category": r["category"], "count": int(r["count"])} for r in rows]


# ============================================================================
# Persistent analytics cache
# ============================================================================

def get_cached_analytics(cache_key: str) -> Optional[Dict[str, Any]]:
    """Retrieve a cached analysis payload."""
    try:
        row = query_one(
            "SELECT cache_key, index_id, data, updated_at, timestamp_unix FROM index_analytics_cache WHERE cache_key = :k",
            {"k": cache_key},
        )
        if not row:
            return None
        return {
            "cache_key": row["cache_key"],
            "index_id": row["index_id"],
            "data": load_json(row["data"], {}),
            "updated_at": str(row["updated_at"]) if row["updated_at"] else None,
            "timestamp_unix": float(row["timestamp_unix"]),
        }
    except Exception as e:
        logger.warning(f"[DB] Error reading index_analytics_cache: {e}")
        return None


def set_cached_analytics(cache_key: str, index_id: str, data: Dict[str, Any], timestamp_unix: float) -> bool:
    """Insert or replace a cached analysis payload."""
    try:
        execute(
            """
            INSERT INTO index_analytics_cache (cache_key, index_id, data, updated_at, timestamp_unix)
            VALUES (:k, :idx, :data, CURRENT_TIMESTAMP, :ts)
            ON CONFLICT (cache_key) DO UPDATE SET
                index_id = excluded.index_id,
                data = excluded.data,
                updated_at = CURRENT_TIMESTAMP,
                timestamp_unix = excluded.timestamp_unix
            """,
            {"k": cache_key, "idx": index_id, "data": json.dumps(data), "ts": timestamp_unix},
        )
        return True
    except Exception as e:
        logger.warning(f"[DB] Error saving index_analytics_cache: {e}")
        return False
