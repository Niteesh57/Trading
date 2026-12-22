"""
Database schema: the single source of truth for every table the app uses.

To change the schema, edit this file and restart the app. On startup,
`migrate.auto_migrate()` compares these definitions with the live database and:
  - creates tables that don't exist yet
  - adds columns that don't exist yet
  - creates indexes that don't exist yet
  - creates views that don't exist yet

It never drops or alters existing tables/columns, so data is never lost.
Renames, type changes, and removals are deliberately not automatic.

Types are chosen to work on both PostgreSQL (Supabase) and SQLite (DB_MODE=local).
"""
from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    SmallInteger,
    String,
    Table,
    Text,
    UniqueConstraint,
    false,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB

metadata = MetaData()

premium_ranking_runs = Table(
    "premium_ranking_runs", metadata,
    Column("id", String(36), primary_key=True),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("as_of", Date, nullable=False),
    Column("window_start", Date, nullable=False),
    Column("split_date", Date, nullable=False),
    Column("min_trades_per_period", Integer, nullable=False),
    Column("universe_count", Integer, nullable=False),
    Column("evaluated_count", Integer, nullable=False),
    Column("universe", String(80), nullable=False, server_default="All eligible stocks"),
    Column("no_history_count", Integer, nullable=False, server_default="0"),
    Column("published_at", DateTime(timezone=True), server_default=func.now(), nullable=False),
)

premium_stock_rankings = Table(
    "premium_stock_rankings", metadata,
    Column("run_id", String(36), ForeignKey("premium_ranking_runs.id", ondelete="CASCADE"), primary_key=True),
    Column("strategy", String(15), primary_key=True),
    Column("rank", Integer, primary_key=True),
    Column("symbol", String(50), nullable=False),
    Column("trade_count", Integer, nullable=False),
    Column("win_rate", Float, nullable=False),
    Column("net_return_pct", Float, nullable=False),
    Column("earlier_return_pct", Float, nullable=False),
    Column("recent_return_pct", Float, nullable=False),
    Column("data_through", Date, nullable=False),
    Column("score", Float),  # Momentum Leaders (p6): ranked by today's momentum score, not by past return
    UniqueConstraint("run_id", "strategy", "symbol", name="uq_premium_ranked_symbol"),
)

# --- Worker project tables (worker/): stored daily prices, indicators and run log -----------------
daily_bars = Table(
    "daily_bars", metadata,
    Column("symbol", String(50), primary_key=True),
    Column("day", Date, primary_key=True),
    Column("open", Float),
    Column("high", Float),
    Column("low", Float),
    Column("close", Float, nullable=False),
    Column("adj_close", Float),
    Column("volume", BigInteger),
    Index("idx_daily_bars_day", "day"),
)

indicator_daily = Table(
    "indicator_daily", metadata,
    Column("symbol", String(50), primary_key=True),
    Column("day", Date, primary_key=True),
    Column("indicator", String(20), primary_key=True),  # for example "rsi14"
    Column("value", Float, nullable=False),
    Index("idx_indicator_daily_screen", "indicator", "day", "value"),
)

worker_runs = Table(
    "worker_runs", metadata,
    Column("id", String(36), primary_key=True),
    Column("job", String(40), nullable=False),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("finished_at", DateTime(timezone=True)),
    Column("status", String(20), nullable=False),  # running, ok, partial, failed
    Column("symbols_total", Integer, server_default="0"),
    Column("symbols_done", Integer, server_default="0"),
    Column("symbols_failed", Integer, server_default="0"),
    Column("data_through", Date),
    Column("detail", Text),
    Index("idx_worker_runs_job", "job", "started_at"),
)

# Auto-increment integer primary key. SQLite only auto-increments plain INTEGER.
AutoId = BigInteger().with_variant(Integer(), "sqlite")

# JSON stored as JSONB on Postgres and as JSON text on SQLite.
# Write JSON strings (json.dumps); read with db.database.load_json().
JsonText = Text().with_variant(JSONB(), "postgresql")


def _created_at():
    return Column("created_at", DateTime(timezone=True), server_default=func.now())


def _updated_at():
    return Column("updated_at", DateTime(timezone=True), server_default=func.now())


# ==============================================================================
# Market & reference data (read by the app, loaded by the data pipeline)
# ==============================================================================

exchanges = Table(
    "exchanges", metadata,
    Column("mic", String(20), primary_key=True),
    Column("name", String(255), nullable=False),
    Column("country", String(50), nullable=False, server_default="US"),
    Column("currency", String(10), nullable=False, server_default="USD"),
    Column("timezone", String(100), server_default="America/New_York"),
)

market_cap_tiers = Table(
    "market_cap_tiers", metadata,
    Column("tier_code", String(20), primary_key=True),
    Column("tier_name", String(100), nullable=False),
    Column("min_cap_usd", Float),
    Column("max_cap_usd", Float),
    Column("description", Text),
)

stocks = Table(
    "stocks", metadata,
    Column("symbol", String(50), primary_key=True),
    Column("display_symbol", String(50)),
    Column("name", String(255), nullable=False),
    Column("asset_type", String(50)),
    Column("exchange_mic", String(20), ForeignKey("exchanges.mic", ondelete="SET NULL")),
    Column("currency", String(10), server_default="USD"),
    Column("figi", String(50)),
    Column("share_class_figi", String(50)),
    Column("isin", String(50)),
    Column("is_active", SmallInteger, server_default="1"),
    _created_at(),
    _updated_at(),
    Index("idx_stocks_name", "name"),
    Index("idx_stocks_exchange", "exchange_mic"),
)

indices = Table(
    "indices", metadata,
    Column("index_id", String(50), primary_key=True),
    Column("symbol", String(50), unique=True, nullable=False),
    Column("name", String(255), nullable=False),
    Column("benchmark_type", String(100), nullable=False),
    Column("market_cap_focus", String(100)),
    Column("provider", String(100), nullable=False),
    Column("description", Text),
    Column("icon_url", String(500)),
    Column("website", String(500)),
    _created_at(),
    _updated_at(),
)

company_profiles = Table(
    "company_profiles", metadata,
    Column("symbol", String(50), ForeignKey("stocks.symbol", ondelete="CASCADE"), primary_key=True),
    Column("name", String(255)),
    Column("market_capitalization", Float),
    Column("market_cap_tier", String(20), ForeignKey("market_cap_tiers.tier_code", ondelete="SET NULL")),
    Column("shares_outstanding", Float),
    Column("floating_shares", Float),
    Column("logo_url", String(500)),
    Column("industry", String(255)),
    Column("sector", String(255)),
    Column("sub_industry", String(255)),
    Column("headquarters", String(255)),
    Column("cik", String(50)),
    Column("ipo_date", String(50)),
    Column("weburl", String(500)),
    Column("phone", String(50)),
    Column("exchange", String(100)),
    Column("country", String(50), server_default="US"),
    Column("currency", String(10), server_default="USD"),
    Column("current_price", Float),
    Column("price_change", Float),
    Column("price_change_pct", Float),
    Column("last_profile_sync", DateTime(timezone=True), server_default=func.now()),
    _created_at(),
    _updated_at(),
    Index("idx_company_profiles_tier", "market_cap_tier"),
    Index("idx_company_profiles_cap", "market_capitalization"),
    Index("idx_company_profiles_sector", "sector"),
)

index_constituents = Table(
    "index_constituents", metadata,
    Column("id", AutoId, primary_key=True, autoincrement=True),
    Column("index_id", String(50), ForeignKey("indices.index_id", ondelete="CASCADE"), nullable=False),
    Column("symbol", String(50), ForeignKey("stocks.symbol", ondelete="CASCADE"), nullable=False),
    Column("weight", Float),
    Column("date_added", String(50)),
    Column("date_removed", String(50)),
    Column("sector", String(255)),
    Column("sub_industry", String(255)),
    Column("is_active", SmallInteger, server_default="1"),
    Column("last_synced_at", DateTime(timezone=True), server_default=func.now()),
    _created_at(),
    UniqueConstraint("index_id", "symbol", name="uq_index_constituent"),
    Index("idx_index_constituents_lookup", "index_id", "is_active", "symbol"),
)

index_changes_log = Table(
    "index_changes_log", metadata,
    Column("change_id", AutoId, primary_key=True, autoincrement=True),
    Column("index_id", String(50), ForeignKey("indices.index_id", ondelete="CASCADE"), nullable=False),
    Column("symbol", String(50), nullable=False),
    Column("company_name", String(255)),
    Column("action", String(50), nullable=False),
    Column("effective_date", String(50)),
    Column("notes", Text),
    Column("detected_at", DateTime(timezone=True), server_default=func.now()),
)

investor_profiles = Table(
    "investor_profiles", metadata,
    Column("investor_id", String(100), primary_key=True),
    Column("name", String(255), nullable=False),
    Column("investor_type", String(50), nullable=False, server_default="INDIVIDUAL"),
    Column("category", String(100), server_default="Executive"),
    Column("role", String(255)),
    Column("organization", String(255)),
    Column("company_symbol", String(50)),
    Column("cik", String(50)),
    Column("photo_url", String(500)),
    Column("bio", Text),
    Column("wikipedia_url", String(500)),
    Column("portfolio_date", String(50)),
    Column("total_portfolio_value", Float, server_default="0"),
    Column("holdings_count", Integer, server_default="0"),
    Column("net_worth_estimate", String(100)),
    Column("aum", Float),
    _created_at(),
    _updated_at(),
    Index("idx_investor_profiles_type", "investor_type"),
)

investor_holdings = Table(
    "investor_holdings", metadata,
    Column("holding_id", AutoId, primary_key=True, autoincrement=True),
    Column("investor_id", String(100), ForeignKey("investor_profiles.investor_id", ondelete="CASCADE"), nullable=False),
    Column("symbol", String(50), nullable=False),
    Column("company_name", String(255), nullable=False),
    Column("shares", Float, nullable=False),
    Column("market_value", Float),
    Column("portfolio_pct", Float),
    Column("shares_change", Float, server_default="0"),
    Column("shares_change_pct", Float, server_default="0"),
    Column("reported_date", String(50)),
    Column("filing_date", String(50)),
    Column("source", String(100)),
    _created_at(),
    UniqueConstraint("investor_id", "symbol", name="uq_investor_holding"),
    Index("idx_investor_holdings_investor", "investor_id"),
    Index("idx_investor_holdings_symbol", "symbol"),
)

investor_activity = Table(
    "investor_activity", metadata,
    Column("activity_id", AutoId, primary_key=True, autoincrement=True),
    Column("investor_id", String(100), ForeignKey("investor_profiles.investor_id", ondelete="CASCADE"), nullable=False),
    Column("symbol", String(50), nullable=False),
    Column("company_name", String(255)),
    Column("transaction_type", String(100), nullable=False),
    Column("transaction_code", String(50)),
    Column("shares", Float, nullable=False),
    Column("share_price", Float),
    Column("total_value", Float),
    Column("shares_owned_after", Float),
    Column("transaction_date", String(50), nullable=False),
    Column("filing_date", String(50)),
    Column("sec_form", String(50), server_default="Form 4"),
    Column("sec_accession_num", String(100)),
    Column("sec_filing_url", String(500)),
    _created_at(),
    Index("idx_investor_activity_investor", "investor_id"),
    Index("idx_investor_activity_symbol", "symbol"),
)

index_analytics_cache = Table(
    "index_analytics_cache", metadata,
    Column("cache_key", String(100), primary_key=True),
    Column("index_id", String(50), nullable=False),
    Column("data", Text, nullable=False),
    Column("updated_at", DateTime(timezone=True), server_default=func.now()),
    Column("timestamp_unix", Float, nullable=False),
)


# ==============================================================================
# Users & platform data (written by the app)
# ==============================================================================

users = Table(
    "users", metadata,
    Column("id", String(36), primary_key=True),
    Column("username", String(50), unique=True, nullable=False),
    Column("email", String(120), unique=True, nullable=False),
    Column("password_hash", String(255), nullable=False),
    Column("full_name", String(100)),
    Column("avatar_url", Text),
    Column("assistant_voice", JsonText),
    Column("role", String(20), server_default="user"),
    Column("plan", String(20), server_default="free"),
    Column("is_active", SmallInteger, server_default="1"),
    _created_at(),
    _updated_at(),
    Index("idx_users_username", "username"),
    Index("idx_users_email", "email"),
)

user_watchlists = Table(
    "user_watchlists", metadata,
    Column("id", AutoId, primary_key=True, autoincrement=True),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("name", String(100), nullable=False, server_default="My Watchlist"),
    Column("symbols", JsonText, server_default=text("'[]'")),
    Column("is_default", SmallInteger, server_default="1"),
    _created_at(),
    _updated_at(),
    UniqueConstraint("user_id", "name", name="uq_user_watchlist_name"),
    Index("idx_user_watchlists_user", "user_id"),
)

user_strategy_presets = Table(
    "user_strategy_presets", metadata,
    Column("id", String(36), primary_key=True),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("name", String(100), nullable=False),
    Column("description", Text),
    Column("indicators", JsonText, nullable=False, server_default=text("'[]'")),
    Column("timeframe", String(20), server_default="1d"),
    Column("rules", JsonText),
    Column("is_default", Boolean, server_default=false()),
    Column("is_shared", Boolean, server_default=false()),
    _created_at(),
    _updated_at(),
    Index("idx_usp_user", "user_id"),
    Index("idx_usp_shared", "is_shared"),
)

# A user's own trades. Positions and P&L are derived from these (average cost method); nothing else is stored.
portfolio_trades = Table(
    "portfolio_trades", metadata,
    Column("id", AutoId, primary_key=True, autoincrement=True),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("symbol", String(50), nullable=False),
    Column("side", String(4), nullable=False),  # buy or sell
    Column("quantity", Float, nullable=False),
    Column("price", Float, nullable=False),
    Column("fees", Float, nullable=False, server_default="0"),
    Column("traded_at", Date, nullable=False),
    Column("note", Text),
    _created_at(),
    _updated_at(),
    Index("idx_portfolio_trades_user", "user_id", "traded_at"),
    Index("idx_portfolio_trades_user_symbol", "user_id", "symbol"),
)

assistant_turns = Table(
    "assistant_turns", metadata,
    Column("id", AutoId, primary_key=True, autoincrement=True),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("request_id", String(36), nullable=False),
    Column("message", Text, nullable=False),
    Column("reply", Text, nullable=False),
    Column("actions", JsonText, nullable=False),
    Column("evidence", JsonText, nullable=False),
    Column("results", JsonText),
    _created_at(),
    UniqueConstraint("user_id", "request_id", name="uq_assistant_request"),
    Index("idx_assistant_user_history", "user_id", "id"),
)

# Super Formula chat sessions. Each row is one conversation as the chat page shows it (messages with their parts).
assistant_chat_sessions = Table(
    "assistant_chat_sessions", metadata,
    Column("id", String(36), primary_key=True),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("title", String(200), nullable=False, server_default="New chat"),
    Column("messages", JsonText, nullable=False),
    _created_at(),
    _updated_at(),
    Index("idx_assistant_chat_sessions_user", "user_id", "updated_at"),
)

# Lines, levels, Fibonacci and zones drawn on the full-screen chart. One row per user and symbol; `drawings`
# is the JSON list the chart draws (each with id, type, points [{time, price}], colour, label, source user|ai).
chart_drawings = Table(
    "chart_drawings", metadata,
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("symbol", String(50), primary_key=True),
    Column("drawings", JsonText, nullable=False),
    _created_at(),
    _updated_at(),
)

admin_audit_log = Table(
    "admin_audit_log", metadata,
    Column("id", AutoId, primary_key=True, autoincrement=True),
    Column("admin_user_id", String(36)),
    Column("action", String(100), nullable=False),
    Column("target_user_id", String(36)),
    Column("target_resource", String(255)),
    Column("details", JsonText, server_default=text("'{}'")),
    Column("ip_address", String(45)),
    _created_at(),
    Index("idx_admin_log_user", "admin_user_id"),
    Index("idx_admin_log_action", "action"),
)


# ==============================================================================
# Views (created only if missing; written in SQL common to Postgres and SQLite)
# ==============================================================================

def _index_view(index_id: str, with_sub_industry: bool = True) -> str:
    sub = "    COALESCE(c.sub_industry, p.sub_industry) AS sub_industry,\n" if with_sub_industry else ""
    return f"""
SELECT
    c.symbol,
    CASE WHEN s.name LIKE '%Class%' THEN s.name ELSE COALESCE(p.name, s.name) END AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(c.sector, p.sector) AS sector,
{sub}    p.logo_url,
    p.current_price,
    p.weburl,
    c.date_added
FROM index_constituents c
JOIN stocks s ON c.symbol = s.symbol
LEFT JOIN company_profiles p ON c.symbol = p.symbol
WHERE c.index_id = '{index_id}' AND c.is_active = 1
ORDER BY p.market_capitalization DESC NULLS LAST
"""


def _tier_view(tier: str, index_id: str) -> str:
    return f"""
SELECT
    s.symbol,
    CASE WHEN s.name LIKE '%Class%' THEN s.name ELSE COALESCE(p.name, s.name) END AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(c.sector, p.sector) AS sector,
    p.industry,
    p.logo_url,
    p.current_price,
    p.weburl
FROM stocks s
LEFT JOIN company_profiles p ON s.symbol = p.symbol
LEFT JOIN index_constituents c ON s.symbol = c.symbol AND c.index_id = '{index_id}' AND c.is_active = 1
WHERE p.market_cap_tier = '{tier}' OR c.symbol IS NOT NULL
ORDER BY p.market_capitalization DESC NULLS LAST
"""


VIEWS = {
    "v_sp500": _index_view("SP500"),
    "v_nasdaq100": _index_view("NASDAQ100"),
    "v_dow30": _index_view("DJIA", with_sub_industry=False),
    "v_midcap_stocks": _tier_view("MID", "SP400"),
    "v_smallcap_stocks": _tier_view("SMALL", "SP600"),
    "v_market_cap_summary": """
SELECT
    t.tier_code,
    t.tier_name,
    t.min_cap_usd,
    t.max_cap_usd,
    COUNT(p.symbol) AS stock_count,
    ROUND(CAST(COALESCE(SUM(p.market_capitalization), 0) / 1e12 AS NUMERIC), 3) AS total_market_cap_trillions_usd,
    ROUND(CAST(COALESCE(AVG(p.market_capitalization), 0) / 1e9 AS NUMERIC), 2) AS avg_market_cap_billions_usd
FROM market_cap_tiers t
LEFT JOIN company_profiles p ON t.tier_code = p.market_cap_tier
GROUP BY t.tier_code, t.tier_name, t.min_cap_usd, t.max_cap_usd
ORDER BY t.min_cap_usd DESC NULLS LAST
""",
    "v_investor_profiles_summary": """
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
    (SELECT h.symbol || ' (' || ROUND(CAST(h.portfolio_pct AS NUMERIC), 1) || '%)'
     FROM investor_holdings h
     WHERE h.investor_id = p.investor_id
     ORDER BY h.market_value DESC NULLS LAST
     LIMIT 1) AS top_holding
FROM investor_profiles p
ORDER BY p.total_portfolio_value DESC NULLS LAST
""",
}
