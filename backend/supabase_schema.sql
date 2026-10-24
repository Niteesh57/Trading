-- ==============================================================================
-- Supabase PostgreSQL Schema & Migration Script
-- Project: Market Intelligence & Technicals Platform
-- ==============================================================================
-- Instructions:
-- 1. Open your Supabase Dashboard: https://supabase.com/dashboard/project/pcbtqkftqbgtnelginzo
-- 2. Go to the "SQL Editor" in the left sidebar
-- 3. Click "New Query", paste this entire script, and click "Run" (Ctrl+Enter)
-- ==============================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ==============================================================================
-- 2. Create Core Tables
-- ==============================================================================

-- Exchanges
CREATE TABLE IF NOT EXISTS public.exchanges (
    mic VARCHAR(20) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    country VARCHAR(50) NOT NULL DEFAULT 'US',
    currency VARCHAR(10) NOT NULL DEFAULT 'USD',
    timezone VARCHAR(100) DEFAULT 'America/New_York'
);

-- Market Cap Tiers
CREATE TABLE IF NOT EXISTS public.market_cap_tiers (
    tier_code VARCHAR(20) PRIMARY KEY,
    tier_name VARCHAR(100) NOT NULL,
    min_cap_usd DOUBLE PRECISION,
    max_cap_usd DOUBLE PRECISION,
    description TEXT
);

-- Stocks Universe
CREATE TABLE IF NOT EXISTS public.stocks (
    symbol VARCHAR(50) PRIMARY KEY,
    display_symbol VARCHAR(50),
    name VARCHAR(255) NOT NULL,
    asset_type VARCHAR(50),
    exchange_mic VARCHAR(20) REFERENCES public.exchanges(mic) ON DELETE SET NULL,
    currency VARCHAR(10) DEFAULT 'USD',
    figi VARCHAR(50),
    share_class_figi VARCHAR(50),
    isin VARCHAR(50),
    is_active SMALLINT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indices Benchmarks
CREATE TABLE IF NOT EXISTS public.indices (
    index_id VARCHAR(50) PRIMARY KEY,
    symbol VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    benchmark_type VARCHAR(100) NOT NULL,
    market_cap_focus VARCHAR(100),
    provider VARCHAR(100) NOT NULL,
    description TEXT,
    icon_url VARCHAR(500),
    website VARCHAR(500),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Company Profiles
CREATE TABLE IF NOT EXISTS public.company_profiles (
    symbol VARCHAR(50) PRIMARY KEY REFERENCES public.stocks(symbol) ON DELETE CASCADE,
    name VARCHAR(255),
    market_capitalization DOUBLE PRECISION,
    market_cap_tier VARCHAR(20) REFERENCES public.market_cap_tiers(tier_code) ON DELETE SET NULL,
    shares_outstanding DOUBLE PRECISION,
    floating_shares DOUBLE PRECISION,
    logo_url VARCHAR(500),
    industry VARCHAR(255),
    sector VARCHAR(255),
    sub_industry VARCHAR(255),
    headquarters VARCHAR(255),
    cik VARCHAR(50),
    ipo_date VARCHAR(50),
    weburl VARCHAR(500),
    phone VARCHAR(50),
    exchange VARCHAR(100),
    country VARCHAR(50) DEFAULT 'US',
    currency VARCHAR(10) DEFAULT 'USD',
    current_price DOUBLE PRECISION,
    price_change DOUBLE PRECISION,
    price_change_pct DOUBLE PRECISION,
    last_profile_sync TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index Constituents
CREATE TABLE IF NOT EXISTS public.index_constituents (
    id BIGSERIAL PRIMARY KEY,
    index_id VARCHAR(50) NOT NULL REFERENCES public.indices(index_id) ON DELETE CASCADE,
    symbol VARCHAR(50) NOT NULL REFERENCES public.stocks(symbol) ON DELETE CASCADE,
    weight DOUBLE PRECISION,
    date_added VARCHAR(50),
    date_removed VARCHAR(50),
    sector VARCHAR(255),
    sub_industry VARCHAR(255),
    is_active SMALLINT DEFAULT 1,
    last_synced_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_index_constituent UNIQUE (index_id, symbol)
);

-- Index Changes Log
CREATE TABLE IF NOT EXISTS public.index_changes_log (
    change_id BIGSERIAL PRIMARY KEY,
    index_id VARCHAR(50) NOT NULL REFERENCES public.indices(index_id) ON DELETE CASCADE,
    symbol VARCHAR(50) NOT NULL,
    company_name VARCHAR(255),
    action VARCHAR(50) NOT NULL,
    effective_date VARCHAR(50),
    notes TEXT,
    detected_at TIMESTAMPTZ DEFAULT NOW()
);

-- Investor Profiles
CREATE TABLE IF NOT EXISTS public.investor_profiles (
    investor_id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    investor_type VARCHAR(50) NOT NULL DEFAULT 'INDIVIDUAL',
    category VARCHAR(100) DEFAULT 'Executive',
    role VARCHAR(255),
    organization VARCHAR(255),
    company_symbol VARCHAR(50),
    cik VARCHAR(50),
    photo_url VARCHAR(500),
    bio TEXT,
    wikipedia_url VARCHAR(500),
    portfolio_date VARCHAR(50),
    total_portfolio_value DOUBLE PRECISION DEFAULT 0,
    holdings_count INTEGER DEFAULT 0,
    net_worth_estimate VARCHAR(100),
    aum DOUBLE PRECISION,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Investor Holdings
CREATE TABLE IF NOT EXISTS public.investor_holdings (
    holding_id BIGSERIAL PRIMARY KEY,
    investor_id VARCHAR(100) NOT NULL REFERENCES public.investor_profiles(investor_id) ON DELETE CASCADE,
    symbol VARCHAR(50) NOT NULL,
    company_name VARCHAR(255) NOT NULL,
    shares DOUBLE PRECISION NOT NULL,
    market_value DOUBLE PRECISION,
    portfolio_pct DOUBLE PRECISION,
    shares_change DOUBLE PRECISION DEFAULT 0,
    shares_change_pct DOUBLE PRECISION DEFAULT 0,
    reported_date VARCHAR(50),
    filing_date VARCHAR(50),
    source VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_investor_holding UNIQUE (investor_id, symbol)
);

-- Investor Activity
CREATE TABLE IF NOT EXISTS public.investor_activity (
    activity_id BIGSERIAL PRIMARY KEY,
    investor_id VARCHAR(100) NOT NULL REFERENCES public.investor_profiles(investor_id) ON DELETE CASCADE,
    symbol VARCHAR(50) NOT NULL,
    company_name VARCHAR(255),
    transaction_type VARCHAR(100) NOT NULL,
    transaction_code VARCHAR(50),
    shares DOUBLE PRECISION NOT NULL,
    share_price DOUBLE PRECISION,
    total_value DOUBLE PRECISION,
    shares_owned_after DOUBLE PRECISION,
    transaction_date VARCHAR(50) NOT NULL,
    filing_date VARCHAR(50),
    sec_form VARCHAR(50) DEFAULT 'Form 4',
    sec_accession_num VARCHAR(100),
    sec_filing_url VARCHAR(500),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index Analytics Cache
CREATE TABLE IF NOT EXISTS public.index_analytics_cache (
    cache_key VARCHAR(100) PRIMARY KEY,
    index_id VARCHAR(50) NOT NULL,
    data TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    timestamp_unix DOUBLE PRECISION NOT NULL
);

-- ==============================================================================
-- 2b. User Authentication & Platform Tables
-- ==============================================================================

-- Users & Profiles
CREATE TABLE IF NOT EXISTS public.users (
    id VARCHAR(36) PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100),
    avatar_url TEXT,
    role VARCHAR(20) DEFAULT 'user',
    is_active SMALLINT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Watchlists
CREATE TABLE IF NOT EXISTS public.user_watchlists (
    id BIGSERIAL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL DEFAULT 'My Watchlist',
    symbols TEXT[] DEFAULT ARRAY[]::TEXT[],
    is_default SMALLINT DEFAULT 1,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_user_watchlist_name UNIQUE (user_id, name)
);

-- User Virtual Portfolios
CREATE TABLE IF NOT EXISTS public.user_portfolios (
    id BIGSERIAL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL DEFAULT 'Main Portfolio',
    currency VARCHAR(10) DEFAULT 'USD',
    initial_balance DOUBLE PRECISION DEFAULT 100000.0,
    cash_balance DOUBLE PRECISION DEFAULT 100000.0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_user_portfolio_name UNIQUE (user_id, name)
);

-- User Portfolio Positions
CREATE TABLE IF NOT EXISTS public.user_portfolio_positions (
    position_id BIGSERIAL PRIMARY KEY,
    portfolio_id BIGINT NOT NULL REFERENCES public.user_portfolios(id) ON DELETE CASCADE,
    symbol VARCHAR(50) NOT NULL,
    shares DOUBLE PRECISION NOT NULL,
    average_buy_price DOUBLE PRECISION NOT NULL,
    current_price DOUBLE PRECISION,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_portfolio_symbol UNIQUE (portfolio_id, symbol)
);

-- User Custom Indicator Strategy Presets
CREATE TABLE IF NOT EXISTS public.user_indicator_presets (
    preset_id BIGSERIAL PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    indicators JSONB NOT NULL,
    timeframe VARCHAR(20) DEFAULT '6mo',
    interval VARCHAR(20) DEFAULT '1d',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_user_preset_name UNIQUE (user_id, name)
);

-- User Audit & Security Activity Logs
CREATE TABLE IF NOT EXISTS public.user_audit_logs (
    log_id BIGSERIAL PRIMARY KEY,
    user_id VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    ip_address VARCHAR(45),
    user_agent TEXT,
    details JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 3. High-Performance Indexes
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_stocks_name ON public.stocks(name);
CREATE INDEX IF NOT EXISTS idx_stocks_exchange ON public.stocks(exchange_mic);
CREATE INDEX IF NOT EXISTS idx_company_profiles_tier ON public.company_profiles(market_cap_tier);
CREATE INDEX IF NOT EXISTS idx_company_profiles_cap ON public.company_profiles(market_capitalization DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_company_profiles_sector ON public.company_profiles(sector);
CREATE INDEX IF NOT EXISTS idx_index_constituents_lookup ON public.index_constituents(index_id, is_active, symbol);
CREATE INDEX IF NOT EXISTS idx_investor_holdings_investor ON public.investor_holdings(investor_id);
CREATE INDEX IF NOT EXISTS idx_investor_holdings_symbol ON public.investor_holdings(symbol);
CREATE INDEX IF NOT EXISTS idx_investor_activity_investor ON public.investor_activity(investor_id);
CREATE INDEX IF NOT EXISTS idx_investor_activity_symbol ON public.investor_activity(symbol);
CREATE INDEX IF NOT EXISTS idx_investor_profiles_type ON public.investor_profiles(investor_type);

-- User Indexes
CREATE INDEX IF NOT EXISTS idx_users_username ON public.users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_user_watchlists_user ON public.user_watchlists(user_id);
CREATE INDEX IF NOT EXISTS idx_user_portfolios_user ON public.user_portfolios(user_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_sym ON public.user_portfolio_positions(symbol);
CREATE INDEX IF NOT EXISTS idx_user_indicator_presets_user ON public.user_indicator_presets(user_id);
CREATE INDEX IF NOT EXISTS idx_user_audit_logs_user ON public.user_audit_logs(user_id);

-- Trigram search indexes for rapid symbol & name auto-complete
CREATE INDEX IF NOT EXISTS idx_stocks_symbol_trgm ON public.stocks USING gin (symbol gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_stocks_name_trgm ON public.stocks USING gin (name gin_trgm_ops);

-- ==============================================================================
-- 4. Analytical Views
-- ==============================================================================

CREATE OR REPLACE VIEW public.v_sp500 AS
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
    p.weburl,
    c.date_added
FROM public.index_constituents c
JOIN public.stocks s ON c.symbol = s.symbol
LEFT JOIN public.company_profiles p ON c.symbol = p.symbol
WHERE c.index_id = 'SP500' AND c.is_active = 1
ORDER BY p.market_capitalization DESC NULLS LAST;

CREATE OR REPLACE VIEW public.v_nasdaq100 AS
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
    p.weburl,
    c.date_added
FROM public.index_constituents c
JOIN public.stocks s ON c.symbol = s.symbol
LEFT JOIN public.company_profiles p ON c.symbol = p.symbol
WHERE c.index_id = 'NASDAQ100' AND c.is_active = 1
ORDER BY p.market_capitalization DESC NULLS LAST;

CREATE OR REPLACE VIEW public.v_dow30 AS
SELECT 
    c.symbol,
    CASE 
        WHEN s.name LIKE '%Class%' THEN s.name 
        ELSE COALESCE(p.name, s.name) 
    END AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(c.sector, p.sector) AS sector,
    p.logo_url,
    p.current_price,
    p.weburl,
    c.date_added
FROM public.index_constituents c
JOIN public.stocks s ON c.symbol = s.symbol
LEFT JOIN public.company_profiles p ON c.symbol = p.symbol
WHERE c.index_id = 'DJIA' AND c.is_active = 1
ORDER BY p.market_capitalization DESC NULLS LAST;

CREATE OR REPLACE VIEW public.v_midcap_stocks AS
SELECT 
    s.symbol,
    CASE 
        WHEN s.name LIKE '%Class%' THEN s.name 
        ELSE COALESCE(p.name, s.name) 
    END AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(c.sector, p.sector) AS sector,
    p.industry,
    p.logo_url,
    p.current_price,
    p.weburl
FROM public.stocks s
LEFT JOIN public.company_profiles p ON s.symbol = p.symbol
LEFT JOIN public.index_constituents c ON s.symbol = c.symbol AND c.index_id = 'SP400' AND c.is_active = 1
WHERE p.market_cap_tier = 'MID' OR c.symbol IS NOT NULL
ORDER BY p.market_capitalization DESC NULLS LAST;

CREATE OR REPLACE VIEW public.v_smallcap_stocks AS
SELECT 
    s.symbol,
    CASE 
        WHEN s.name LIKE '%Class%' THEN s.name 
        ELSE COALESCE(p.name, s.name) 
    END AS company_name,
    p.market_capitalization,
    p.market_cap_tier,
    COALESCE(c.sector, p.sector) AS sector,
    p.industry,
    p.logo_url,
    p.current_price,
    p.weburl
FROM public.stocks s
LEFT JOIN public.company_profiles p ON s.symbol = p.symbol
LEFT JOIN public.index_constituents c ON s.symbol = c.symbol AND c.index_id = 'SP600' AND c.is_active = 1
WHERE p.market_cap_tier = 'SMALL' OR c.symbol IS NOT NULL
ORDER BY p.market_capitalization DESC NULLS LAST;

CREATE OR REPLACE VIEW public.v_market_cap_summary AS
SELECT 
    t.tier_code,
    t.tier_name,
    t.min_cap_usd,
    t.max_cap_usd,
    COUNT(p.symbol) AS stock_count,
    ROUND((COALESCE(SUM(p.market_capitalization), 0) / 1e12)::numeric, 3) AS total_market_cap_trillions_usd,
    ROUND((COALESCE(AVG(p.market_capitalization), 0) / 1e9)::numeric, 2) AS avg_market_cap_billions_usd
FROM public.market_cap_tiers t
LEFT JOIN public.company_profiles p ON t.tier_code = p.market_cap_tier
GROUP BY t.tier_code, t.tier_name, t.min_cap_usd, t.max_cap_usd
ORDER BY t.min_cap_usd DESC NULLS LAST;

CREATE OR REPLACE VIEW public.v_indices_overview AS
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
FROM public.indices i
LEFT JOIN public.index_constituents c ON i.index_id = c.index_id
LEFT JOIN public.index_changes_log l ON i.index_id = l.index_id
GROUP BY i.index_id, i.symbol, i.name, i.benchmark_type, i.market_cap_focus, i.provider, i.icon_url;

CREATE OR REPLACE VIEW public.v_investor_profiles_summary AS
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
    (SELECT h.symbol || ' (' || ROUND(h.portfolio_pct::numeric, 1) || '%)' 
     FROM public.investor_holdings h 
     WHERE h.investor_id = p.investor_id 
     ORDER BY h.market_value DESC NULLS LAST 
     LIMIT 1) AS top_holding
FROM public.investor_profiles p
ORDER BY p.total_portfolio_value DESC NULLS LAST;

CREATE OR REPLACE VIEW public.v_top_insider_activity AS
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
FROM public.investor_activity a
JOIN public.investor_profiles p ON a.investor_id = p.investor_id
ORDER BY a.transaction_date DESC;

-- ==============================================================================
-- 5. Row Level Security (RLS) & PostgREST Grants for Anon / Authenticated Users
-- ==============================================================================
DO $$
DECLARE
    tbl text;
    tables text[] := ARRAY[
        'exchanges',
        'market_cap_tiers',
        'stocks',
        'indices',
        'company_profiles',
        'index_constituents',
        'index_changes_log',
        'investor_profiles',
        'investor_holdings',
        'investor_activity',
        'index_analytics_cache',
        'users',
        'user_watchlists',
        'user_portfolios',
        'user_portfolio_positions',
        'user_indicator_presets',
        'user_audit_logs'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        
        -- Drop existing policies if they exist to allow clean re-runs
        EXECUTE format('DROP POLICY IF EXISTS "Allow public read access" ON public.%I;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "Allow public write access" ON public.%I;', tbl);
        
        -- Create read policy for public API
        EXECUTE format('CREATE POLICY "Allow public read access" ON public.%I FOR SELECT TO anon, authenticated USING (true);', tbl);
        
        -- Create write policy for data ingest & migrations
        EXECUTE format('CREATE POLICY "Allow public write access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', tbl);
        
        -- Explicit grants
        EXECUTE format('GRANT ALL ON public.%I TO anon, authenticated, service_role;', tbl);
    END LOOP;
END $$;

-- Grant usage on all sequences
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
