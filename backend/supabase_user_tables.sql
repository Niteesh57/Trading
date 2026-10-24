-- ==============================================================================
-- Supabase Migration: User Authentication & Platform Tables
-- Project: Market Intelligence & Technicals Platform (pcbtqkftqbgtnelginzo)
--
-- Instructions:
-- 1. Open Supabase SQL Editor:
--    https://supabase.com/dashboard/project/pcbtqkftqbgtnelginzo/sql/new
-- 2. Paste this entire file into the editor.
-- 3. Click "Run" (or press Ctrl+Enter).
-- 4. In terminal, run: python backend/migrate_to_supabase.py --verify
-- ==============================================================================

-- 1. Users Table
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

-- 2. User Watchlists Table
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

-- 3. User Virtual Portfolios Table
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

-- 4. User Portfolio Positions Table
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

-- 5. User Custom Indicator Strategy Presets Table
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

-- 6. User Audit & Security Activity Logs Table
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
-- Indexes
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_users_username ON public.users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_user_watchlists_user ON public.user_watchlists(user_id);
CREATE INDEX IF NOT EXISTS idx_user_portfolios_user ON public.user_portfolios(user_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_positions_sym ON public.user_portfolio_positions(symbol);
CREATE INDEX IF NOT EXISTS idx_user_indicator_presets_user ON public.user_indicator_presets(user_id);
CREATE INDEX IF NOT EXISTS idx_user_audit_logs_user ON public.user_audit_logs(user_id);

-- ==============================================================================
-- Row Level Security (RLS) & PostgREST Grants
-- ==============================================================================
DO $$
DECLARE
    tbl text;
    user_tables text[] := ARRAY[
        'users',
        'user_watchlists',
        'user_portfolios',
        'user_portfolio_positions',
        'user_indicator_presets',
        'user_audit_logs'
    ];
BEGIN
    FOREACH tbl IN ARRAY user_tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        
        -- Drop existing policies if they exist to allow clean re-runs
        EXECUTE format('DROP POLICY IF EXISTS "Allow public read access" ON public.%I;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "Allow public write access" ON public.%I;', tbl);
        
        -- Create read policy for public API
        EXECUTE format('CREATE POLICY "Allow public read access" ON public.%I FOR SELECT TO anon, authenticated USING (true);', tbl);
        
        -- Create write policy for data ingest & mutations
        EXECUTE format('CREATE POLICY "Allow public write access" ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', tbl);
        
        -- Explicit grants
        EXECUTE format('GRANT ALL ON public.%I TO anon, authenticated, service_role;', tbl);
    END LOOP;
END $$;

-- Grant usage on all sequences
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
