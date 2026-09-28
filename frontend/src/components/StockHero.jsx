import React from 'react';
import { Chip } from '@mui/material';
import { Coins, Activity, TrendingUp, Zap, BarChart2 } from 'lucide-react';
import { AvatarLogo } from './untitledui/AvatarLogo';
import { MetricCard, TrendBadge } from './untitledui/MetricCard';
import { formatCurrency, formatPercent, formatLargeNumber, formatVolume } from '../utils/formatters';

export default function StockHero({ overview, loading }) {
  if (!overview && loading) {
    return (
      <div className="stock-hero-skeleton glass-panel-elevated" style={{ padding: '2rem' }}>
        <div className="skeleton-line" style={{ width: '40%', height: '24px' }} />
        <div className="skeleton-line" style={{ width: '20%', height: '16px', marginTop: '12px' }} />
      </div>
    );
  }

  if (!overview) return null;

  const isPositive = (overview.priceChange || 0) >= 0;
  const priceChangeText = `${isPositive ? '+' : ''}${formatCurrency(overview.priceChange)} (${formatPercent(overview.priceChangePct)})`;

  // 52-Week Range calculation
  const low52 = overview.fiftyTwoWeekLow;
  const high52 = overview.fiftyTwoWeekHigh;
  const currPrice = overview.currentPrice;
  let rangePercent = 50;
  if (low52 && high52 && currPrice && high52 > low52) {
    rangePercent = Math.max(0, Math.min(100, ((currPrice - low52) / (high52 - low52)) * 100));
  }

  const symbol = overview.symbol || '';

  // Safe fallback resolution for financial multiples
  const ttmPe = overview.trailingPE ?? overview.peRatio;
  const avgVol = overview.averageVolume ?? overview.avgVolume;

  return (
    <div className="modern-stock-hero glass-panel-elevated">
      {/* Top Banner: Balanced 3-Column Layout (Identity | Range Module | Price) */}
      <div className="hero-top-row">
        {/* 1. Left Column: Company Identity */}
        <div className="hero-identity-group">
          <AvatarLogo
            src={overview.logo_url}
            alt={overview.name}
            symbol={symbol}
            size={60}
            borderRadius={16}
          />

          <div className="hero-name-meta">
            <div className="hero-symbol-line">
              <h1 className="hero-symbol-title">{symbol}</h1>
              <Chip
                label={overview.exchange || 'US'}
                size="small"
                variant="outlined"
                sx={{
                  height: 22,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  borderColor: 'rgba(226,232,240,0.80)',
                  background: 'rgba(255,255,255,0.70)',
                  backdropFilter: 'blur(8px)',
                }}
              />
              {overview.marketCapTier && (
                <Chip
                  label={`${overview.marketCapTier} CAP`}
                  size="small"
                  color="primary"
                  variant="outlined"
                  sx={{
                    height: 22,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    borderColor: 'rgba(59,130,246,0.35)',
                    background: 'rgba(239,246,255,0.80)',
                    backdropFilter: 'blur(8px)',
                  }}
                />
              )}
            </div>

            <div className="hero-company-name">{overview.name}</div>

            <div className="hero-chips-row">
              {overview.sector && overview.sector !== 'N/A' && (
                <Chip
                  label={overview.sector}
                  size="small"
                  sx={{
                    height: 22,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    background: 'rgba(241, 245, 249, 0.85)',
                    color: '#475569',
                    border: '1px solid rgba(226,232,240,0.65)',
                    backdropFilter: 'blur(8px)',
                  }}
                />
              )}
              {overview.industry && overview.industry !== 'N/A' && (
                <Chip
                  label={overview.industry}
                  size="small"
                  sx={{
                    height: 22,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    background: 'rgba(248,250,252,0.85)',
                    backdropFilter: 'blur(8px)',
                    color: '#64748b',
                    border: '1px solid rgba(226,232,240,0.65)',
                  }}
                />
              )}
            </div>
          </div>
        </div>

        {/* 2. Center Column: Market Range & Intraday Position Module (fills center void) */}
        {low52 && high52 && (
          <div className="hero-center-range-module">
            <div className="hero-range-glass-card">
              {/* Range Card Header */}
              <div className="range-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className="range-indicator-beacon" />
                  <span className="range-label-title">52-Week Market Position</span>
                </div>
                <span className="range-pct-badge">{rangePercent.toFixed(0)}% of 52W</span>
              </div>

              {/* Range Slider Track with Frosted Glass Disc */}
              <div className="range-track-container">
                <div className="range-track-bg" />
                <div
                  className="range-track-fill"
                  style={{ width: `${rangePercent}%` }}
                />
                <div
                  className="range-track-disc"
                  style={{ left: `${rangePercent}%` }}
                  title={`Current: ${formatCurrency(currPrice)}`}
                />
              </div>

              {/* Endpoints & Context Row */}
              <div className="range-endpoints-row">
                <div className="range-endpoint-item low">
                  <span className="range-endpoint-lbl">52W LOW</span>
                  <span className="range-endpoint-val">{formatCurrency(low52)}</span>
                </div>

                {overview.dayLow && overview.dayHigh && (
                  <div className="range-endpoint-item day-range-badge" title="Intraday session range">
                    <span className="range-endpoint-lbl">DAY RANGE</span>
                    <span className="range-endpoint-val-day">
                      {formatCurrency(overview.dayLow)} – {formatCurrency(overview.dayHigh)}
                    </span>
                  </div>
                )}

                <div className="range-endpoint-item high">
                  <span className="range-endpoint-lbl">52W HIGH</span>
                  <span className="range-endpoint-val">{formatCurrency(high52)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. Right Column: Real-Time Price & Momentum Badge */}
        <div className="hero-pricing-column">
          <div className="hero-price-display">
            <span className="hero-price-label">Real-Time Price (USD)</span>
            <div className="hero-current-price-val">
              {formatCurrency(overview.currentPrice)}
            </div>
            {overview.priceChange !== null && overview.priceChange !== undefined && (
              <TrendBadge
                value={priceChangeText}
                isPositive={isPositive}
                size="md"
              />
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Key Metric Stat Cards with Apple iOS-style squircle icons */}
      <div className="hero-metrics-grid">
        <MetricCard
          label="Market Capitalization"
          value={overview.marketCap ? formatLargeNumber(overview.marketCap) : '—'}
          icon={Coins}
          iconVariant="blue"
        />

        <MetricCard
          label="P/E Ratio (TTM)"
          value={ttmPe ? ttmPe.toFixed(2) : '—'}
          icon={Activity}
          iconVariant="purple"
        />

        <MetricCard
          label="Forward P/E"
          value={overview.forwardPE ? overview.forwardPE.toFixed(2) : '—'}
          icon={TrendingUp}
          iconVariant="green"
        />

        <MetricCard
          label="Beta (Volatility)"
          value={overview.beta ? overview.beta.toFixed(2) : '—'}
          icon={Zap}
          iconVariant="amber"
        />

        <MetricCard
          label="Average Volume (3M)"
          value={avgVol ? formatVolume(avgVol) : '—'}
          icon={BarChart2}
          iconVariant="cyan"
        />
      </div>
    </div>
  );
}
