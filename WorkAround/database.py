"""
Production-grade SQLite Database Manager for Stock Universe & Indices
"""
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from typing import Dict, List, Optional, Tuple, Any

from WorkAround.config import DATABASE_PATH, EXCHANGE_REGISTRY, MARKET_CAP_TIERS, INDEX_DEFINITIONS


SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

-- 1. Exchange Registry
CREATE TABLE IF NOT EXISTS exchanges (
    mic TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    country TEXT NOT NULL DEFAULT 'US',
    currency TEXT NOT NULL DEFAULT 'USD',
    timezone TEXT DEFAULT 'America/New_York'
);

-- 2. Market Cap Tier Lookup Table
CREATE TABLE IF NOT EXISTS market_cap_tiers (
    tier_code TEXT PRIMARY KEY,
    tier_name TEXT NOT NULL,
    min_cap_usd REAL,
    max_cap_usd REAL,
    description TEXT
);

-- 3. Master Stock Universe Table
CREATE TABLE IF NOT EXISTS stocks (
    symbol TEXT PRIMARY KEY,
    display_symbol TEXT,
    name TEXT NOT NULL,
    asset_type TEXT,
    exchange_mic TEXT REFERENCES exchanges(mic),
    currency TEXT DEFAULT 'USD',
    figi TEXT,
    share_class_figi TEXT,
    isin TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Benchmark Indices Table
CREATE TABLE IF NOT EXISTS indices (
    index_id TEXT PRIMARY KEY,
    symbol TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    benchmark_type TEXT NOT NULL,
    market_cap_focus TEXT,
    provider TEXT NOT NULL,
    description TEXT,
    icon_url TEXT,
    website TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Company Profiles Table (Finnhub Enriched Data)
CREATE TABLE IF NOT EXISTS company_profiles (
    symbol TEXT PRIMARY KEY REFERENCES stocks(symbol) ON DELETE CASCADE,
    name TEXT,
    market_capitalization REAL,
    market_cap_tier TEXT REFERENCES market_cap_tiers(tier_code),
    shares_outstanding REAL,
    floating_shares REAL,
    logo_url TEXT,
    industry TEXT,
    sector TEXT,
    sub_industry TEXT,
    headquarters TEXT,
    cik TEXT,
    ipo_date TEXT,
    weburl TEXT,
    phone TEXT,
    exchange TEXT,
    country TEXT DEFAULT 'US',
    currency TEXT DEFAULT 'USD',
    current_price REAL,
    price_change REAL,
    price_change_pct REAL,
    last_profile_sync TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Index Constituents Many-to-Many Table
CREATE TABLE IF NOT EXISTS index_constituents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    index_id TEXT NOT NULL REFERENCES indices(index_id) ON DELETE CASCADE,
    symbol TEXT NOT NULL REFERENCES stocks(symbol) ON DELETE CASCADE,
    weight REAL,
    date_added TEXT,
    date_removed TEXT,
    sector TEXT,
    sub_industry TEXT,
    is_active INTEGER DEFAULT 1,
    last_synced_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(index_id, symbol)
);

-- 7. Index Adjustments & Changes Log (Audit Trail for Rebalancing)
CREATE TABLE IF NOT EXISTS index_changes_log (
    change_id INTEGER PRIMARY KEY AUTOINCREMENT,
    index_id TEXT NOT NULL REFERENCES indices(index_id),
    symbol TEXT NOT NULL,
    company_name TEXT,
    action TEXT NOT NULL CHECK(action IN ('ADDED', 'REMOVED', 'WEIGHT_CHANGE', 'REACTIVATED')),
    effective_date TEXT,
    notes TEXT,
    detected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 8. High Performance Indexes
CREATE INDEX IF NOT EXISTS idx_stocks_symbol ON stocks(symbol);
CREATE INDEX IF NOT EXISTS idx_stocks_exchange ON stocks(exchange_mic);
CREATE INDEX IF NOT EXISTS idx_stocks_type ON stocks(asset_type);
CREATE INDEX IF NOT EXISTS idx_stocks_active ON stocks(is_active);

CREATE INDEX IF NOT EXISTS idx_profiles_tier ON company_profiles(market_cap_tier);
CREATE INDEX IF NOT EXISTS idx_profiles_mcap ON company_profiles(market_capitalization);
CREATE INDEX IF NOT EXISTS idx_profiles_industry ON company_profiles(industry);
CREATE INDEX IF NOT EXISTS idx_profiles_sector ON company_profiles(sector);

CREATE INDEX IF NOT EXISTS idx_constituents_idx_sym ON index_constituents(index_id, symbol);
CREATE INDEX IF NOT EXISTS idx_constituents_active ON index_constituents(index_id, is_active);
CREATE INDEX IF NOT EXISTS idx_changes_log_idx ON index_changes_log(index_id, detected_at);

-- 9. Analytical SQL Views
CREATE VIEW IF NOT EXISTS v_sp500 AS
SELECT 
    c.symbol,
    COALESCE(p.name, s.name) AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(p.sector, c.sector) AS sector,
    COALESCE(p.sub_industry, c.sub_industry) AS sub_industry,
    p.logo_url,
    p.current_price,
    p.weburl,
    c.date_added
FROM index_constituents c
JOIN stocks s ON c.symbol = s.symbol
LEFT JOIN company_profiles p ON c.symbol = p.symbol
WHERE c.index_id = 'SP500' AND c.is_active = 1
ORDER BY p.market_capitalization DESC;

CREATE VIEW IF NOT EXISTS v_nasdaq100 AS
SELECT 
    c.symbol,
    COALESCE(p.name, s.name) AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(p.sector, c.sector) AS sector,
    COALESCE(p.sub_industry, c.sub_industry) AS sub_industry,
    p.logo_url,
    p.current_price,
    p.weburl,
    c.date_added
FROM index_constituents c
JOIN stocks s ON c.symbol = s.symbol
LEFT JOIN company_profiles p ON c.symbol = p.symbol
WHERE c.index_id = 'NASDAQ100' AND c.is_active = 1
ORDER BY p.market_capitalization DESC;

CREATE VIEW IF NOT EXISTS v_dow30 AS
SELECT 
    c.symbol,
    COALESCE(p.name, s.name) AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(p.sector, c.sector) AS sector,
    p.logo_url,
    p.current_price,
    p.weburl,
    c.date_added
FROM index_constituents c
JOIN stocks s ON c.symbol = s.symbol
LEFT JOIN company_profiles p ON c.symbol = p.symbol
WHERE c.index_id = 'DJIA' AND c.is_active = 1
ORDER BY p.market_capitalization DESC;

CREATE VIEW IF NOT EXISTS v_midcap_stocks AS
SELECT 
    s.symbol,
    COALESCE(p.name, s.name) AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(p.sector, c.sector) AS sector,
    p.industry,
    p.logo_url,
    p.current_price,
    p.weburl
FROM stocks s
LEFT JOIN company_profiles p ON s.symbol = p.symbol
LEFT JOIN index_constituents c ON s.symbol = c.symbol AND c.index_id = 'SP400' AND c.is_active = 1
WHERE p.market_cap_tier = 'MID' OR c.symbol IS NOT NULL
ORDER BY p.market_capitalization DESC;

CREATE VIEW IF NOT EXISTS v_smallcap_stocks AS
SELECT 
    s.symbol,
    COALESCE(p.name, s.name) AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(p.sector, c.sector) AS sector,
    p.industry,
    p.logo_url,
    p.current_price,
    p.weburl
FROM stocks s
LEFT JOIN company_profiles p ON s.symbol = p.symbol
LEFT JOIN index_constituents c ON s.symbol = c.symbol AND c.index_id = 'SP600' AND c.is_active = 1
WHERE p.market_cap_tier = 'SMALL' OR c.symbol IS NOT NULL
ORDER BY p.market_capitalization DESC;

CREATE VIEW IF NOT EXISTS v_market_cap_summary AS
SELECT 
    t.tier_code,
    t.tier_name,
    t.min_cap_usd,
    t.max_cap_usd,
    COUNT(p.symbol) AS stock_count,
    ROUND(COALESCE(SUM(p.market_capitalization), 0) / 1e12, 3) AS total_market_cap_trillions_usd,
    ROUND(COALESCE(AVG(p.market_capitalization), 0) / 1e9, 2) AS avg_market_cap_billions_usd
FROM market_cap_tiers t
LEFT JOIN company_profiles p ON t.tier_code = p.market_cap_tier
GROUP BY t.tier_code, t.tier_name
ORDER BY t.min_cap_usd DESC;

CREATE VIEW IF NOT EXISTS v_indices_overview AS
SELECT 
    i.index_id,
    i.symbol,
    i.name,
    i.benchmark_type,
    i.market_cap_focus,
    i.provider,
    i.icon_url,
    COUNT(DISTINCT CASE WHEN c.is_active = 1 THEN c.symbol END) AS active_constituents,
    COUNT(DISTINCT CASE WHEN c.is_active = 0 THEN c.symbol END) AS removed_constituents,
    COUNT(DISTINCT l.change_id) AS total_logged_adjustments
FROM indices i
LEFT JOIN index_constituents c ON i.index_id = c.index_id
LEFT JOIN index_changes_log l ON i.index_id = l.index_id
GROUP BY i.index_id, i.symbol, i.name;
"""


@contextmanager
def get_db(db_path=DATABASE_PATH):
    """Production SQLite connection context with WAL mode and row factory."""
    conn = sqlite3.connect(str(db_path), timeout=30.0)
    conn.row_factory = sqlite3.Row
    # High performance pragmas
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA cache_size = -64000;")  # 64MB memory cache
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path=DATABASE_PATH) -> None:
    """Initialize database tables, views, indexes, and seed lookup data."""
    with get_db(db_path) as conn:
        cursor = conn.cursor()
        cursor.executescript(SCHEMA_SQL)

        # Seed Exchanges
        cursor.executemany(
            """
            INSERT INTO exchanges (mic, name, country, currency, timezone)
            VALUES (:mic, :name, :country, :currency, :timezone)
            ON CONFLICT(mic) DO UPDATE SET
                name = excluded.name,
                country = excluded.country,
                currency = excluded.currency,
                timezone = excluded.timezone;
            """,
            EXCHANGE_REGISTRY,
        )

        # Seed Market Cap Tiers
        cursor.executemany(
            """
            INSERT INTO market_cap_tiers (tier_code, tier_name, min_cap_usd, max_cap_usd, description)
            VALUES (:tier_code, :tier_name, :min_cap_usd, :max_cap_usd, :description)
            ON CONFLICT(tier_code) DO UPDATE SET
                tier_name = excluded.tier_name,
                min_cap_usd = excluded.min_cap_usd,
                max_cap_usd = excluded.max_cap_usd,
                description = excluded.description;
            """,
            MARKET_CAP_TIERS,
        )

        # Seed Benchmark Indices
        indices_data = [
            {
                "index_id": idx["index_id"],
                "symbol": idx["symbol"],
                "name": idx["name"],
                "benchmark_type": idx["benchmark_type"],
                "market_cap_focus": idx["market_cap_focus"],
                "provider": idx["provider"],
                "description": idx["description"],
                "icon_url": idx["icon_url"],
                "website": idx["website"],
            }
            for idx in INDEX_DEFINITIONS
        ]
        cursor.executemany(
            """
            INSERT INTO indices (index_id, symbol, name, benchmark_type, market_cap_focus, provider, description, icon_url, website)
            VALUES (:index_id, :symbol, :name, :benchmark_type, :market_cap_focus, :provider, :description, :icon_url, :website)
            ON CONFLICT(index_id) DO UPDATE SET
                symbol = excluded.symbol,
                name = excluded.name,
                benchmark_type = excluded.benchmark_type,
                market_cap_focus = excluded.market_cap_focus,
                provider = excluded.provider,
                description = excluded.description,
                icon_url = excluded.icon_url,
                website = excluded.website,
                updated_at = CURRENT_TIMESTAMP;
            """,
            indices_data,
        )


def compute_market_cap_tier(cap_usd: Optional[float]) -> Optional[str]:
    """Calculate the market cap tier code from cap value in USD."""
    if cap_usd is None or cap_usd <= 0:
        return None
    for tier in MARKET_CAP_TIERS:
        min_c = tier["min_cap_usd"]
        max_c = tier["max_cap_usd"]
        if max_c is None:
            if cap_usd >= min_c:
                return tier["tier_code"]
        elif min_c <= cap_usd < max_c:
            return tier["tier_code"]
    return "NANO"


def bulk_upsert_stocks(conn: sqlite3.Connection, stocks: List[Dict[str, Any]]) -> int:
    """Bulk upsert stock universe symbols."""
    sql = """
    INSERT INTO stocks (
        symbol, display_symbol, name, asset_type, exchange_mic, currency,
        figi, share_class_figi, isin, is_active, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
    ON CONFLICT(symbol) DO UPDATE SET
        display_symbol = COALESCE(NULLIF(excluded.display_symbol, ''), stocks.display_symbol),
        name = COALESCE(NULLIF(excluded.name, ''), stocks.name),
        asset_type = COALESCE(NULLIF(excluded.asset_type, ''), stocks.asset_type),
        exchange_mic = CASE 
            WHEN excluded.exchange_mic IS NOT NULL AND excluded.exchange_mic != 'UNKNOWN' 
            THEN excluded.exchange_mic 
            ELSE stocks.exchange_mic 
        END,
        currency = COALESCE(NULLIF(excluded.currency, ''), stocks.currency),
        figi = COALESCE(excluded.figi, stocks.figi),
        share_class_figi = COALESCE(excluded.share_class_figi, stocks.share_class_figi),
        isin = COALESCE(excluded.isin, stocks.isin),
        is_active = 1,
        updated_at = CURRENT_TIMESTAMP;
    """
    cursor = conn.cursor()
    # Ensure all distinct MICs in stocks exist in exchanges table
    valid_mics = {r[0] for r in cursor.execute("SELECT mic FROM exchanges").fetchall()}
    all_mics = {s.get("exchange_mic") or s.get("mic") for s in stocks if s.get("exchange_mic") or s.get("mic")}
    missing_mics = all_mics - valid_mics
    for m in missing_mics:
        if m:
            cursor.execute(
                "INSERT OR IGNORE INTO exchanges (mic, name, country, currency) VALUES (?, ?, 'US', 'USD')",
                (m, f"Exchange {m}")
            )

    rows = [
        (
            s["symbol"],
            s.get("display_symbol") or s["symbol"],
            s.get("name") or s.get("description") or s["symbol"],
            s.get("asset_type") or s.get("type"),
            s.get("exchange_mic") or s.get("mic") or "UNKNOWN",
            s.get("currency") or "USD",
            s.get("figi"),
            s.get("share_class_figi") or s.get("shareClassFIGI"),
            s.get("isin"),
        )
        for s in stocks
        if s.get("symbol")
    ]
    cursor.executemany(sql, rows)
    return len(rows)


def upsert_company_profile(
    conn: sqlite3.Connection,
    profile: Dict[str, Any],
) -> bool:
    """
    Upsert enriched company profile details with calculated market cap tier.
    Saves all tiers: MEGA, LARGE, MID, SMALL, MICRO, and NANO.
    If profile is empty or market capitalization is missing/zero, returns False (does not save).
    Returns True on successful save.
    """
    symbol = profile["symbol"]
    # Finnhub marketCapitalization is given in Millions USD
    mcap_reported = profile.get("market_capitalization")
    if mcap_reported is None or mcap_reported <= 0:
        return False

    mcap_usd = mcap_reported * 1_000_000 if mcap_reported < 1e9 else mcap_reported
    tier = compute_market_cap_tier(mcap_usd)
    if not tier:
        tier = "NANO"

    sql = """
    INSERT INTO company_profiles (
        symbol, name, market_capitalization, market_cap_tier, shares_outstanding,
        floating_shares, logo_url, industry, sector, sub_industry, headquarters,
        cik, ipo_date, weburl, phone, exchange, country, currency,
        current_price, price_change, price_change_pct, last_profile_sync, updated_at
    )
    VALUES (
        :symbol, :name, :mcap_usd, :tier, :shares_outstanding,
        :floating_shares, :logo_url, :industry, :sector, :sub_industry, :headquarters,
        :cik, :ipo_date, :weburl, :phone, :exchange, :country, :currency,
        :current_price, :price_change, :price_change_pct, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    )
    ON CONFLICT(symbol) DO UPDATE SET
        name = COALESCE(excluded.name, company_profiles.name),
        market_capitalization = COALESCE(excluded.market_capitalization, company_profiles.market_capitalization),
        market_cap_tier = COALESCE(excluded.market_cap_tier, company_profiles.market_cap_tier),
        shares_outstanding = COALESCE(excluded.shares_outstanding, company_profiles.shares_outstanding),
        floating_shares = COALESCE(excluded.floating_shares, company_profiles.floating_shares),
        logo_url = COALESCE(excluded.logo_url, company_profiles.logo_url),
        industry = COALESCE(excluded.industry, company_profiles.industry),
        sector = COALESCE(excluded.sector, company_profiles.sector),
        sub_industry = COALESCE(excluded.sub_industry, company_profiles.sub_industry),
        headquarters = COALESCE(excluded.headquarters, company_profiles.headquarters),
        cik = COALESCE(excluded.cik, company_profiles.cik),
        ipo_date = COALESCE(excluded.ipo_date, company_profiles.ipo_date),
        weburl = COALESCE(excluded.weburl, company_profiles.weburl),
        phone = COALESCE(excluded.phone, company_profiles.phone),
        exchange = COALESCE(excluded.exchange, company_profiles.exchange),
        current_price = COALESCE(excluded.current_price, company_profiles.current_price),
        price_change = COALESCE(excluded.price_change, company_profiles.price_change),
        price_change_pct = COALESCE(excluded.price_change_pct, company_profiles.price_change_pct),
        last_profile_sync = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP;
    """
    params = {
        "symbol": symbol,
        "name": profile.get("name"),
        "mcap_usd": mcap_usd,
        "tier": tier,
        "shares_outstanding": profile.get("shares_outstanding") or profile.get("shareOutstanding"),
        "floating_shares": profile.get("floating_shares") or profile.get("floatingShare"),
        "logo_url": profile.get("logo_url") or profile.get("logo"),
        "industry": profile.get("industry") or profile.get("finnhubIndustry"),
        "sector": profile.get("sector") or profile.get("gics_sector"),
        "sub_industry": profile.get("sub_industry") or profile.get("gics_sub_industry"),
        "headquarters": profile.get("headquarters"),
        "cik": profile.get("cik"),
        "ipo_date": profile.get("ipo_date") or profile.get("ipo"),
        "weburl": profile.get("weburl"),
        "phone": profile.get("phone"),
        "exchange": profile.get("exchange"),
        "country": profile.get("country", "US"),
        "currency": profile.get("currency", "USD"),
        "current_price": profile.get("current_price"),
        "price_change": profile.get("price_change"),
        "price_change_pct": profile.get("price_change_pct"),
    }
    conn.execute(sql, params)
    return True


def reconcile_index_constituents(
    conn: sqlite3.Connection,
    index_id: str,
    scraped_constituents: List[Dict[str, Any]]
) -> Dict[str, Any]:
    """
    Rebalance and reconcile index constituents.
    Detects additions, removals, and changes between existing active constituents
    in the database and the newly scraped list.
    Automatically logs all adjustments to `index_changes_log`.
    """
    cursor = conn.cursor()
    today_str = datetime.now().strftime("%Y-%m-%d")

    # Map scraped list by symbol
    scraped_map = {item["symbol"]: item for item in scraped_constituents if item.get("symbol")}
    scraped_symbols = set(scraped_map.keys())

    # Ensure all scraped stocks exist in `stocks` master table (to prevent foreign key failure)
    new_stocks_to_insert = []
    for sym, item in scraped_map.items():
        new_stocks_to_insert.append({
            "symbol": sym,
            "display_symbol": sym,
            "name": item.get("name") or item.get("company") or item.get("security") or sym,
            "asset_type": "Common Stock",
            "exchange_mic": "UNKNOWN",
            "currency": "USD",
        })
    bulk_upsert_stocks(conn, new_stocks_to_insert)

    # Fetch currently active constituents in DB for this index
    cursor.execute(
        "SELECT symbol, date_added, sector, sub_industry, weight FROM index_constituents WHERE index_id = ? AND is_active = 1",
        (index_id,),
    )
    current_active_rows = cursor.fetchall()
    current_active_symbols = {row["symbol"] for row in current_active_rows}

    # Fetch previously inactive constituents (if any)
    cursor.execute(
        "SELECT symbol FROM index_constituents WHERE index_id = ? AND is_active = 0",
        (index_id,),
    )
    previous_inactive_symbols = {row["symbol"] for row in cursor.fetchall()}

    added_symbols = scraped_symbols - current_active_symbols
    removed_symbols = current_active_symbols - scraped_symbols
    retained_symbols = current_active_symbols & scraped_symbols

    # 1. Process Additions
    for sym in added_symbols:
        meta = scraped_map[sym]
        date_added = meta.get("date_added") or today_str
        sector = meta.get("sector")
        sub_industry = meta.get("sub_industry")
        weight = meta.get("weight")
        company_name = meta.get("name") or meta.get("company") or meta.get("security")

        if sym in previous_inactive_symbols:
            # Reactivate
            cursor.execute(
                """
                UPDATE index_constituents 
                SET is_active = 1, date_added = ?, date_removed = NULL, sector = COALESCE(?, sector),
                    sub_industry = COALESCE(?, sub_industry), weight = COALESCE(?, weight), last_synced_at = CURRENT_TIMESTAMP
                WHERE index_id = ? AND symbol = ?;
                """,
                (date_added, sector, sub_industry, weight, index_id, sym),
            )
            action = "REACTIVATED"
        else:
            # Insert new
            cursor.execute(
                """
                INSERT INTO index_constituents (index_id, symbol, date_added, sector, sub_industry, weight, is_active, last_synced_at)
                VALUES (?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
                ON CONFLICT(index_id, symbol) DO UPDATE SET
                    is_active = 1,
                    date_added = excluded.date_added,
                    date_removed = NULL,
                    sector = COALESCE(excluded.sector, index_constituents.sector),
                    sub_industry = COALESCE(excluded.sub_industry, index_constituents.sub_industry),
                    weight = COALESCE(excluded.weight, index_constituents.weight),
                    last_synced_at = CURRENT_TIMESTAMP;
                """,
                (index_id, sym, date_added, sector, sub_industry, weight),
            )
            action = "ADDED"

        # Log change in audit trail
        cursor.execute(
            """
            INSERT INTO index_changes_log (index_id, symbol, company_name, action, effective_date, notes)
            VALUES (?, ?, ?, ?, ?, ?);
            """,
            (index_id, sym, company_name, action, today_str, f"Constituent {action.lower()} during index rebalancing/sync"),
        )

    # 2. Process Removals
    for sym in removed_symbols:
        cursor.execute(
            """
            UPDATE index_constituents
            SET is_active = 0, date_removed = ?, last_synced_at = CURRENT_TIMESTAMP
            WHERE index_id = ? AND symbol = ?;
            """,
            (today_str, index_id, sym),
        )
        # Log removal in audit trail
        cursor.execute(
            """
            INSERT INTO index_changes_log (index_id, symbol, company_name, action, effective_date, notes)
            VALUES (?, ?, ?, 'REMOVED', ?, 'Constituent removed during index rebalancing/sync');
            """,
            (index_id, sym, sym, today_str),
        )

    # 3. Update Retained Constituents (last_synced_at & metadata)
    for sym in retained_symbols:
        meta = scraped_map[sym]
        sector = meta.get("sector")
        sub_industry = meta.get("sub_industry")
        weight = meta.get("weight")
        cursor.execute(
            """
            UPDATE index_constituents
            SET sector = COALESCE(?, sector),
                sub_industry = COALESCE(?, sub_industry),
                weight = COALESCE(?, weight),
                last_synced_at = CURRENT_TIMESTAMP
            WHERE index_id = ? AND symbol = ?;
            """,
            (sector, sub_industry, weight, index_id, sym),
        )

    return {
        "index_id": index_id,
        "total_scraped": len(scraped_symbols),
        "retained": len(retained_symbols),
        "added": sorted(list(added_symbols)),
        "removed": sorted(list(removed_symbols)),
    }
