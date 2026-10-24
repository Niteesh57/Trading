-- ============================================================================
-- QuantPulse Big Implementation Plan - Supabase PostgreSQL Schema Migration
-- ============================================================================

-- 1. Strategy Presets Table
CREATE TABLE IF NOT EXISTS public.user_strategy_presets (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    indicators JSONB NOT NULL DEFAULT '[]',
    timeframe VARCHAR(20) DEFAULT '1d',
    is_default BOOLEAN DEFAULT false,
    is_shared BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_strategy_presets_user ON public.user_strategy_presets(user_id);
CREATE INDEX IF NOT EXISTS idx_user_strategy_presets_shared ON public.user_strategy_presets(is_shared);

-- 2. User Indicator Settings Table
CREATE TABLE IF NOT EXISTS public.user_indicator_settings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    indicator_id VARCHAR(200) NOT NULL,
    params JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, indicator_id)
);

CREATE INDEX IF NOT EXISTS idx_user_indicator_settings_user ON public.user_indicator_settings(user_id);

-- 3. Enhance Portfolios Table
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'options_portfolios') THEN
        ALTER TABLE public.options_portfolios
            ADD COLUMN IF NOT EXISTS portfolio_type VARCHAR(50) DEFAULT 'options',
            ADD COLUMN IF NOT EXISTS benchmark_symbol VARCHAR(20) DEFAULT 'SPY',
            ADD COLUMN IF NOT EXISTS target_allocation JSONB DEFAULT '{}',
            ADD COLUMN IF NOT EXISTS risk_tolerance VARCHAR(20) DEFAULT 'moderate';
    END IF;
END $$;

-- 4. Admin Audit Log Table
CREATE TABLE IF NOT EXISTS public.admin_audit_log (
    id BIGSERIAL PRIMARY KEY,
    admin_user_id UUID REFERENCES auth.users(id),
    action VARCHAR(100) NOT NULL,
    target_user_id UUID,
    target_resource VARCHAR(200),
    details JSONB DEFAULT '{}',
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin ON public.admin_audit_log(admin_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_action ON public.admin_audit_log(action);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created ON public.admin_audit_log(created_at DESC);

-- Enable RLS on newly created tables
ALTER TABLE public.user_strategy_presets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_indicator_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

-- Strategy Presets RLS Policies
CREATE POLICY "Users can manage own presets" 
    ON public.user_strategy_presets 
    FOR ALL 
    USING (auth.uid() = user_id);

CREATE POLICY "Users can view shared presets" 
    ON public.user_strategy_presets 
    FOR SELECT 
    USING (is_shared = true);

-- Indicator Settings RLS Policies
CREATE POLICY "Users can manage own indicator settings" 
    ON public.user_indicator_settings 
    FOR ALL 
    USING (auth.uid() = user_id);

-- Admin Audit Log RLS Policies
CREATE POLICY "Admins can view audit logs" 
    ON public.admin_audit_log 
    FOR SELECT 
    USING (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' 
        OR (auth.jwt() ->> 'email') = 'admin517@gmail.com'
    );

CREATE POLICY "Admins can insert audit logs" 
    ON public.admin_audit_log 
    FOR INSERT 
    WITH CHECK (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin' 
        OR (auth.jwt() ->> 'email') = 'admin517@gmail.com'
    );
