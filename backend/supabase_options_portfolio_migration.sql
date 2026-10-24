-- ==============================================================================
-- Migration: Options Contract Trading Portfolio & Watchlists (Drop Presets)
-- Supabase Project: pcbtqkftqbgtnelginzo
-- ==============================================================================

-- 1. Drop Strategy Presets completely as requested
DROP TABLE IF EXISTS public.user_indicator_presets CASCADE;

-- 2. Drop existing simple positions table if present
DROP TABLE IF EXISTS public.user_portfolio_positions CASCADE;

-- 3. Recreate user_portfolio_positions with full options contracts support
CREATE TABLE IF NOT EXISTS public.user_portfolio_positions (
    id BIGSERIAL PRIMARY KEY,
    portfolio_id BIGINT NOT NULL REFERENCES public.user_portfolios(id) ON DELETE CASCADE,
    user_id VARCHAR(36) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    symbol VARCHAR(20) NOT NULL,
    asset_type VARCHAR(10) NOT NULL DEFAULT 'OPTION', -- 'OPTION' or 'STOCK'
    option_type VARCHAR(10),                          -- 'CALL' or 'PUT'
    strike_price NUMERIC(12, 2),
    expiration_date DATE,
    contract_symbol VARCHAR(50),
    action VARCHAR(10) NOT NULL DEFAULT 'BUY',       -- 'BUY' (Long) or 'SELL' (Short)
    contracts INTEGER NOT NULL DEFAULT 1,
    entry_price NUMERIC(12, 4) NOT NULL,             -- Premium per share paid/received
    current_price NUMERIC(12, 4),                    -- Latest marked price
    close_price NUMERIC(12, 4),                      -- Price when squared off or settled at expiry
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',      -- 'OPEN', 'CLOSED', 'EXPIRED'
    realized_pl NUMERIC(14, 2) DEFAULT 0,
    unrealized_pl NUMERIC(14, 2) DEFAULT 0,
    open_date TIMESTAMPTZ DEFAULT NOW(),
    close_date TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. High-performance indexes for live updates, monthly aggregation, and expiry checks
CREATE INDEX IF NOT EXISTS idx_pos_user_status ON public.user_portfolio_positions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_pos_portfolio ON public.user_portfolio_positions(portfolio_id);
CREATE INDEX IF NOT EXISTS idx_pos_symbol ON public.user_portfolio_positions(symbol);
CREATE INDEX IF NOT EXISTS idx_pos_expiry ON public.user_portfolio_positions(expiration_date, status);
CREATE INDEX IF NOT EXISTS idx_pos_monthly_pnl ON public.user_portfolio_positions(user_id, close_date, status);
