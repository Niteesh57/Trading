import sqlite3
from contextlib import contextmanager
from typing import List, Dict, Any, Optional
from ..config import DATABASE_PATH

@contextmanager
def get_db():
    """Context manager for SQLite database connection."""
    conn = sqlite3.connect(str(DATABASE_PATH), timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA cache_size = -32000;")
    try:
        yield conn
    finally:
        conn.close()

def search_stocks(query: str, limit: int = 25) -> List[Dict[str, Any]]:
    """
    Search stocks by ticker symbol or company name.
    Prioritizes exact ticker matches, prefix ticker matches, then name matches.
    """
    clean_q = query.strip().upper()
    if not clean_q:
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
    pattern_prefix = f"{clean_q}%"
    pattern_contains = f"%{clean_q}%"
    
    with get_db() as conn:
        cursor = conn.cursor()
        rows = cursor.execute(
            sql, 
            (clean_q, pattern_prefix, pattern_prefix, pattern_prefix, pattern_contains, limit)
        ).fetchall()
        return [dict(r) for r in rows]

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
    GROUP BY i.index_id, i.symbol, i.name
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
            
            data_sql = f"""
            SELECT * FROM {view_name}
            LIMIT ? OFFSET ?;
            """
            rows = conn.execute(data_sql, (limit, offset)).fetchall()
        else:
            count_sql = "SELECT COUNT(*) FROM index_constituents WHERE index_id = ? AND is_active = 1"
            total = conn.execute(count_sql, (idx,)).fetchone()[0]

            data_sql = """
            SELECT 
                c.symbol,
                COALESCE(p.name, s.name) AS company_name,
                p.market_capitalization,
                p.market_cap_tier,
                COALESCE(p.sector, c.sector) AS sector,
                p.sub_industry,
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

def get_market_cap_tiers() -> List[Dict[str, Any]]:
    """Fetch market cap tier breakdown."""
    sql = "SELECT * FROM v_market_cap_summary ORDER BY min_cap_usd DESC NULLS LAST;"
    with get_db() as conn:
        rows = conn.execute(sql).fetchall()
        return [dict(r) for r in rows]

def get_stocks_by_tier(tier_code: str, limit: int = 100, offset: int = 0) -> Dict[str, Any]:
    """Fetch stocks within a specific market cap tier."""
    tier = tier_code.upper()
    sql_count = "SELECT COUNT(*) FROM company_profiles WHERE market_cap_tier = ?"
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
    with get_db() as conn:
        total = conn.execute(sql_count, (tier,)).fetchone()[0]
        rows = conn.execute(sql_data, (tier, limit, offset)).fetchall()
        return {
            "tier_code": tier,
            "total": total,
            "limit": limit,
            "offset": offset,
            "stocks": [dict(r) for r in rows]
        }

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

def get_all_investors(
    investor_type: Optional[str] = None,
    category: Optional[str] = None,
    query: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> List[Dict[str, Any]]:
    """List all investor profiles, optionally filtered by type, category, or search term."""
    with get_db() as conn:
        cursor = conn.cursor()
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
        cursor.execute(count_sql, tuple(params))
        total = cursor.fetchone()[0]

        sql = f"""
        SELECT * FROM v_investor_profiles_summary
        {where_clause}
        ORDER BY total_portfolio_value DESC NULLS LAST
        LIMIT ? OFFSET ?;
        """
        params.extend([limit, offset])
        cursor.execute(sql, tuple(params))
        return {
            "total": total,
            "investors": [dict(r) for r in cursor.fetchall()]
        }


def get_investor_detail(investor_id: str) -> Optional[Dict[str, Any]]:
    """Fetch complete investor profile by slug/ID."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM investor_profiles WHERE investor_id = ?;", (investor_id,))
        row = cursor.fetchone()
        return dict(row) if row else None


def get_investor_portfolio(investor_id: str) -> List[Dict[str, Any]]:
    """Fetch all reported portfolio holdings for an investor."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT h.*, COALESCE(p.logo_url, '') AS logo_url, COALESCE(p.current_price, 0) AS current_stock_price
            FROM investor_holdings h
            LEFT JOIN company_profiles p ON h.symbol = p.symbol
            WHERE h.investor_id = ?
            ORDER BY h.market_value DESC, h.shares DESC;
            """,
            (investor_id,),
        )
        return [dict(r) for r in cursor.fetchall()]


def get_investor_transactions(investor_id: str, limit: int = 50) -> List[Dict[str, Any]]:
    """Fetch recent SEC insider transactions or 13F changes for an investor."""
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT * FROM investor_activity
            WHERE investor_id = ?
            ORDER BY transaction_date DESC, activity_id DESC
            LIMIT ?;
            """,
            (investor_id, limit),
        )
        return [dict(r) for r in cursor.fetchall()]


def get_investor_categories() -> List[Dict[str, Any]]:
    """Fetch all distinct categories and their profile counts from the database."""
    with get_db() as conn:
        cursor = conn.cursor()
        sql = """
        SELECT category, COUNT(*) as count
        FROM investor_profiles
        WHERE category IS NOT NULL AND category != ''
        GROUP BY category
        ORDER BY count DESC;
        """
        rows = cursor.execute(sql).fetchall()
        return [{"category": r["category"], "count": r["count"]} for r in rows]

