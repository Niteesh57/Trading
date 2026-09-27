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

-- 10. Investor Profiles (Individuals, Institutions & Politicians)
CREATE TABLE IF NOT EXISTS investor_profiles (
    investor_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    investor_type TEXT NOT NULL DEFAULT 'INDIVIDUAL',
    category TEXT DEFAULT 'Executive',
    role TEXT,
    organization TEXT,
    company_symbol TEXT,
    cik TEXT,
    photo_url TEXT,
    bio TEXT,
    wikipedia_url TEXT,
    portfolio_date TEXT,
    total_portfolio_value REAL DEFAULT 0,
    holdings_count INTEGER DEFAULT 0,
    net_worth_estimate TEXT,
    aum REAL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 11. Investor Portfolio Holdings (SEC Form 4 & Form 13F Positions)
CREATE TABLE IF NOT EXISTS investor_holdings (
    holding_id INTEGER PRIMARY KEY AUTOINCREMENT,
    investor_id TEXT NOT NULL REFERENCES investor_profiles(investor_id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    company_name TEXT NOT NULL,
    shares REAL NOT NULL,
    market_value REAL,
    portfolio_pct REAL,
    shares_change REAL DEFAULT 0,
    shares_change_pct REAL DEFAULT 0,
    reported_date TEXT,
    filing_date TEXT,
    source TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(investor_id, symbol)
);

-- 12. Investor Insider Activity & SEC Transactions (Form 4 & 13F adjustments)
CREATE TABLE IF NOT EXISTS investor_activity (
    activity_id INTEGER PRIMARY KEY AUTOINCREMENT,
    investor_id TEXT NOT NULL REFERENCES investor_profiles(investor_id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    company_name TEXT,
    transaction_type TEXT NOT NULL,
    transaction_code TEXT,
    shares REAL NOT NULL,
    share_price REAL,
    total_value REAL,
    shares_owned_after REAL,
    transaction_date TEXT NOT NULL,
    filing_date TEXT,
    sec_form TEXT DEFAULT 'Form 4',
    sec_accession_num TEXT,
    sec_filing_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 13. High-Performance Indexes for Investors
CREATE INDEX IF NOT EXISTS idx_investors_type ON investor_profiles(investor_type);
CREATE INDEX IF NOT EXISTS idx_investors_symbol ON investor_profiles(company_symbol);
CREATE INDEX IF NOT EXISTS idx_investors_name ON investor_profiles(name);
CREATE INDEX IF NOT EXISTS idx_investors_cik ON investor_profiles(cik);

CREATE INDEX IF NOT EXISTS idx_investors_cat ON investor_profiles(category);
CREATE INDEX IF NOT EXISTS idx_holdings_investor ON investor_holdings(investor_id);
CREATE INDEX IF NOT EXISTS idx_holdings_sym ON investor_holdings(symbol);
CREATE INDEX IF NOT EXISTS idx_holdings_val ON investor_holdings(market_value);

CREATE INDEX IF NOT EXISTS idx_activity_investor ON investor_activity(investor_id);
CREATE INDEX IF NOT EXISTS idx_activity_sym ON investor_activity(symbol);
CREATE INDEX IF NOT EXISTS idx_activity_date ON investor_activity(transaction_date);

-- 14. Analytical Views for Investors
CREATE VIEW IF NOT EXISTS v_investor_profiles_summary AS
SELECT 
    p.investor_id,
    p.name,
    p.investor_type,
    p.category,
    p.role,
    p.organization,
    p.company_symbol,
    p.photo_url,
    p.portfolio_date,
    p.total_portfolio_value,
    p.holdings_count,
    p.net_worth_estimate,
    (SELECT symbol || ' (' || ROUND(portfolio_pct, 1) || '%)' 
     FROM investor_holdings h 
     WHERE h.investor_id = p.investor_id 
     ORDER BY h.market_value DESC LIMIT 1) AS top_holding
FROM investor_profiles p
ORDER BY p.total_portfolio_value DESC;

CREATE VIEW IF NOT EXISTS v_top_insider_activity AS
SELECT 
    a.activity_id,
    p.name AS investor_name,
    p.investor_type,
    p.category,
    p.role,
    p.organization,
    a.symbol,
    a.company_name,
    a.transaction_type,
    a.shares,
    a.share_price,
    a.total_value,
    a.transaction_date,
    a.filing_date,
    a.sec_form,
    a.sec_filing_url
FROM investor_activity a
JOIN investor_profiles p ON a.investor_id = p.investor_id
ORDER BY a.transaction_date DESC;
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


# ============================================================================
# Investor Profiles, Holdings & Activity Operations
# ============================================================================

def ensure_investor_tables(conn) -> None:
    """Ensures investor tables, indexes, and views exist in the SQLite database."""
    cursor = conn.cursor()
    cursor.executescript("""
    CREATE TABLE IF NOT EXISTS investor_profiles (
        investor_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        investor_type TEXT NOT NULL CHECK(investor_type IN ('INDIVIDUAL', 'INSTITUTIONAL')),
        role TEXT,
        organization TEXT,
        company_symbol TEXT,
        cik TEXT,
        photo_url TEXT,
        bio TEXT,
        wikipedia_url TEXT,
        portfolio_date TEXT,
        total_portfolio_value REAL DEFAULT 0,
        holdings_count INTEGER DEFAULT 0,
        net_worth_estimate TEXT,
        aum REAL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS investor_holdings (
        holding_id INTEGER PRIMARY KEY AUTOINCREMENT,
        investor_id TEXT NOT NULL REFERENCES investor_profiles(investor_id) ON DELETE CASCADE,
        symbol TEXT NOT NULL,
        company_name TEXT NOT NULL,
        shares REAL NOT NULL,
        market_value REAL,
        portfolio_pct REAL,
        shares_change REAL DEFAULT 0,
        shares_change_pct REAL DEFAULT 0,
        reported_date TEXT,
        filing_date TEXT,
        source TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(investor_id, symbol)
    );

    CREATE TABLE IF NOT EXISTS investor_activity (
        activity_id INTEGER PRIMARY KEY AUTOINCREMENT,
        investor_id TEXT NOT NULL REFERENCES investor_profiles(investor_id) ON DELETE CASCADE,
        symbol TEXT NOT NULL,
        company_name TEXT,
        transaction_type TEXT NOT NULL,
        transaction_code TEXT,
        shares REAL NOT NULL,
        share_price REAL,
        total_value REAL,
        shares_owned_after REAL,
        transaction_date TEXT NOT NULL,
        filing_date TEXT,
        sec_form TEXT DEFAULT 'Form 4',
        sec_accession_num TEXT,
        sec_filing_url TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_investors_type ON investor_profiles(investor_type);
    CREATE INDEX IF NOT EXISTS idx_investors_symbol ON investor_profiles(company_symbol);
    CREATE INDEX IF NOT EXISTS idx_investors_name ON investor_profiles(name);
    CREATE INDEX IF NOT EXISTS idx_investors_cik ON investor_profiles(cik);

    CREATE INDEX IF NOT EXISTS idx_holdings_investor ON investor_holdings(investor_id);
    CREATE INDEX IF NOT EXISTS idx_holdings_sym ON investor_holdings(symbol);
    CREATE INDEX IF NOT EXISTS idx_holdings_val ON investor_holdings(market_value);

    CREATE INDEX IF NOT EXISTS idx_activity_investor ON investor_activity(investor_id);
    CREATE INDEX IF NOT EXISTS idx_activity_sym ON investor_activity(symbol);
    CREATE INDEX IF NOT EXISTS idx_activity_date ON investor_activity(transaction_date);

    CREATE VIEW IF NOT EXISTS v_investor_profiles_summary AS
    SELECT 
        p.investor_id,
        p.name,
        p.investor_type,
        p.role,
        p.organization,
        p.company_symbol,
        p.photo_url,
        p.portfolio_date,
        p.total_portfolio_value,
        p.holdings_count,
        p.net_worth_estimate,
        (SELECT symbol || ' (' || ROUND(portfolio_pct, 1) || '%)' 
         FROM investor_holdings h 
         WHERE h.investor_id = p.investor_id 
         ORDER BY h.market_value DESC LIMIT 1) AS top_holding
    FROM investor_profiles p
    ORDER BY p.total_portfolio_value DESC;

    CREATE VIEW IF NOT EXISTS v_top_insider_activity AS
    SELECT 
        a.activity_id,
        p.name AS investor_name,
        p.investor_type,
        p.role,
        p.organization,
        a.symbol,
        a.company_name,
        a.transaction_type,
        a.shares,
        a.share_price,
        a.total_value,
        a.transaction_date,
        a.filing_date,
        a.sec_form,
        a.sec_filing_url
    FROM investor_activity a
    JOIN investor_profiles p ON a.investor_id = p.investor_id
    ORDER BY a.transaction_date DESC;
    """)


def upsert_investor_profile(conn, profile: Dict[str, Any]) -> None:
    """Upsert an investor profile (Jensen Huang, Warren Buffett, D. E. Shaw, etc.)."""
    ensure_investor_tables(conn)
    cursor = conn.cursor()
    p_data = dict(profile)
    p_data.setdefault("category", "Executive")
    p_data.setdefault("role", None)
    p_data.setdefault("organization", None)
    p_data.setdefault("company_symbol", None)
    p_data.setdefault("cik", None)
    p_data.setdefault("photo_url", None)
    p_data.setdefault("bio", None)
    p_data.setdefault("wikipedia_url", None)
    p_data.setdefault("portfolio_date", datetime.utcnow().strftime("%Y-%m-%d"))
    p_data.setdefault("total_portfolio_value", 0.0)
    p_data.setdefault("holdings_count", 0)
    p_data.setdefault("net_worth_estimate", None)
    p_data.setdefault("aum", None)
    cursor.execute(
        """
        INSERT INTO investor_profiles (
            investor_id, name, investor_type, category, role, organization, company_symbol,
            cik, photo_url, bio, wikipedia_url, portfolio_date,
            total_portfolio_value, holdings_count, net_worth_estimate, aum, updated_at
        ) VALUES (
            :investor_id, :name, :investor_type, :category, :role, :organization, :company_symbol,
            :cik, :photo_url, :bio, :wikipedia_url, :portfolio_date,
            :total_portfolio_value, :holdings_count, :net_worth_estimate, :aum, CURRENT_TIMESTAMP
        )
        ON CONFLICT(investor_id) DO UPDATE SET
            name = excluded.name,
            investor_type = excluded.investor_type,
            category = COALESCE(excluded.category, investor_profiles.category),
            role = COALESCE(excluded.role, investor_profiles.role),
            organization = COALESCE(excluded.organization, investor_profiles.organization),
            company_symbol = COALESCE(excluded.company_symbol, investor_profiles.company_symbol),
            cik = COALESCE(excluded.cik, investor_profiles.cik),
            photo_url = COALESCE(excluded.photo_url, investor_profiles.photo_url),
            bio = COALESCE(excluded.bio, investor_profiles.bio),
            wikipedia_url = COALESCE(excluded.wikipedia_url, investor_profiles.wikipedia_url),
            portfolio_date = COALESCE(excluded.portfolio_date, investor_profiles.portfolio_date),
            total_portfolio_value = COALESCE(excluded.total_portfolio_value, investor_profiles.total_portfolio_value),
            holdings_count = COALESCE(excluded.holdings_count, investor_profiles.holdings_count),
            net_worth_estimate = COALESCE(excluded.net_worth_estimate, investor_profiles.net_worth_estimate),
            aum = COALESCE(excluded.aum, investor_profiles.aum),
            updated_at = CURRENT_TIMESTAMP;
        """,
        p_data,
    )


def upsert_investor_holdings(conn, investor_id: str, holdings: List[Dict[str, Any]]) -> None:
    """Upsert portfolio holdings for an investor (SEC Form 4 or Form 13F)."""
    ensure_investor_tables(conn)
    cursor = conn.cursor()
    cursor.execute("DELETE FROM investor_holdings WHERE investor_id = ?;", (investor_id,))
    for h in holdings:
        data = {
            "investor_id": investor_id,
            "symbol": h.get("symbol", "").upper().strip(),
            "company_name": h.get("company_name") or h.get("name") or h.get("symbol", ""),
            "shares": float(h.get("shares") or 0),
            "market_value": float(h.get("market_value") or 0) if h.get("market_value") is not None else None,
            "portfolio_pct": float(h.get("portfolio_pct") or 0) if h.get("portfolio_pct") is not None else None,
            "shares_change": float(h.get("shares_change") or 0),
            "shares_change_pct": float(h.get("shares_change_pct") or 0),
            "reported_date": h.get("reported_date"),
            "filing_date": h.get("filing_date"),
            "source": h.get("source", "SEC"),
        }
        cursor.execute(
            """
            INSERT INTO investor_holdings (
                investor_id, symbol, company_name, shares, market_value,
                portfolio_pct, shares_change, shares_change_pct, reported_date,
                filing_date, source, created_at
            ) VALUES (
                :investor_id, :symbol, :company_name, :shares, :market_value,
                :portfolio_pct, :shares_change, :shares_change_pct, :reported_date,
                :filing_date, :source, CURRENT_TIMESTAMP
            )
            ON CONFLICT(investor_id, symbol) DO UPDATE SET
                company_name = excluded.company_name,
                shares = excluded.shares,
                market_value = COALESCE(excluded.market_value, investor_holdings.market_value),
                portfolio_pct = COALESCE(excluded.portfolio_pct, investor_holdings.portfolio_pct),
                shares_change = excluded.shares_change,
                shares_change_pct = excluded.shares_change_pct,
                reported_date = COALESCE(excluded.reported_date, investor_holdings.reported_date),
                filing_date = COALESCE(excluded.filing_date, investor_holdings.filing_date),
                source = excluded.source;
            """,
            data,
        )

    # Recalculate total_portfolio_value and holdings_count on profile
    cursor.execute(
        """
        UPDATE investor_profiles
        SET total_portfolio_value = (SELECT COALESCE(SUM(market_value), 0) FROM investor_holdings WHERE investor_id = ?),
            holdings_count = (SELECT COUNT(*) FROM investor_holdings WHERE investor_id = ?),
            updated_at = CURRENT_TIMESTAMP
        WHERE investor_id = ?;
        """,
        (investor_id, investor_id, investor_id),
    )


def insert_investor_activity(conn, investor_id: str, activities: List[Dict[str, Any]]) -> int:
    """Insert SEC insider transactions or 13F adjustment activity."""
    ensure_investor_tables(conn)
    cursor = conn.cursor()
    inserted = 0
    for act in activities:
        data = {
            "investor_id": investor_id,
            "symbol": act.get("symbol", "").upper().strip(),
            "company_name": act.get("company_name") or act.get("symbol", ""),
            "transaction_type": act.get("transaction_type", "OTHER").upper(),
            "transaction_code": act.get("transaction_code"),
            "shares": float(act.get("shares") or 0),
            "share_price": float(act.get("share_price") or 0) if act.get("share_price") is not None else None,
            "total_value": float(act.get("total_value") or 0) if act.get("total_value") is not None else None,
            "shares_owned_after": float(act.get("shares_owned_after") or 0) if act.get("shares_owned_after") is not None else None,
            "transaction_date": act.get("transaction_date") or datetime.utcnow().strftime("%Y-%m-%d"),
            "filing_date": act.get("filing_date"),
            "sec_form": act.get("sec_form", "Form 4"),
            "sec_accession_num": act.get("sec_accession_num"),
            "sec_filing_url": act.get("sec_filing_url"),
        }
        # Deduplicate on (investor_id, symbol, transaction_date, shares, transaction_type)
        cursor.execute(
            """
            SELECT 1 FROM investor_activity
            WHERE investor_id = :investor_id AND symbol = :symbol
              AND transaction_date = :transaction_date AND shares = :shares
              AND transaction_type = :transaction_type;
            """,
            data,
        )
        if not cursor.fetchone():
            cursor.execute(
                """
                INSERT INTO investor_activity (
                    investor_id, symbol, company_name, transaction_type, transaction_code,
                    shares, share_price, total_value, shares_owned_after,
                    transaction_date, filing_date, sec_form, sec_accession_num, sec_filing_url
                ) VALUES (
                    :investor_id, :symbol, :company_name, :transaction_type, :transaction_code,
                    :shares, :share_price, :total_value, :shares_owned_after,
                    :transaction_date, :filing_date, :sec_form, :sec_accession_num, :sec_filing_url
                );
                """,
                data,
            )
            inserted += 1
    return inserted


def get_investor_profile(conn, investor_id: str) -> Optional[Dict[str, Any]]:
    """Retrieve full investor profile by slug/id."""
    ensure_investor_tables(conn)
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM investor_profiles WHERE investor_id = ?;", (investor_id,))
    row = cursor.fetchone()
    return dict(row) if row else None


def get_investor_holdings(conn, investor_id: str) -> List[Dict[str, Any]]:
    """Retrieve all holdings for an investor ordered by market value descending."""
    ensure_investor_tables(conn)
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


def get_investor_activity(conn, investor_id: str, limit: int = 100) -> List[Dict[str, Any]]:
    """Retrieve recent SEC insider & portfolio transactions for an investor."""
    ensure_investor_tables(conn)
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


def list_investor_profiles(conn, investor_type: Optional[str] = None) -> List[Dict[str, Any]]:
    """List all investor profiles with summary metrics."""
    ensure_investor_tables(conn)
    cursor = conn.cursor()
    if investor_type:
        cursor.execute(
            """
            SELECT * FROM v_investor_profiles_summary
            WHERE investor_type = ?
            ORDER BY total_portfolio_value DESC;
            """,
            (investor_type.upper(),),
        )
    else:
        cursor.execute("SELECT * FROM v_investor_profiles_summary ORDER BY total_portfolio_value DESC;")
    return [dict(r) for r in cursor.fetchall()]


def search_investors(conn, query: str) -> List[Dict[str, Any]]:
    """Search investors by name, organization, role, or ticker."""
    ensure_investor_tables(conn)
    cursor = conn.cursor()
    pattern = f"%{query.strip()}%"
    cursor.execute(
        """
        SELECT * FROM v_investor_profiles_summary
        WHERE name LIKE ? OR organization LIKE ? OR role LIKE ? OR company_symbol LIKE ?
        ORDER BY total_portfolio_value DESC LIMIT 20;
        """,
        (pattern, pattern, pattern, pattern),
    )
    return [dict(r) for r in cursor.fetchall()]
