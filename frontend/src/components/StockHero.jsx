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

  return (
    <div className="modern-stock-hero glass-panel-elevated">
      {/* Specular Highlight for Liquid Glass finish */}
      <div className="liquid-glass-specular" />

      {/* Top Banner: Logo, Symbol, Badges, and Price */}
      <div className="hero-top-row">
        {/* Left: Company Identity using Untitled UI AvatarLogo and MUI Chips */}
        <div className="hero-identity-group">
          <AvatarLogo
            src={overview.logo_url}
            alt={overview.name}
            symbol={symbol}
            size={56}
            borderRadius={14}
          />

          <div className="hero-name-meta">
            <div className="hero-symbol-line">
              <h1 className="hero-symbol-title">{symbol}</h1>
              <Chip
                label={overview.exchange || 'US'}
                size="small"
                variant="outlined"
                sx={{ height: 22, fontSize: '0.68rem', fontWeight: 700 }}
              />
              {overview.marketCapTier && (
                <Chip
                  label={`${overview.marketCapTier} CAP`}
                  size="small"
                  color="primary"
                  variant="outlined"
                  sx={{ height: 22, fontSize: '0.68rem', fontWeight: 700 }}
                />
              )}
            </div>

            <div className="hero-company-name">{overview.name}</div>

            <div className="hero-chips-row">
              {overview.sector && overview.sector !== 'N/A' && (
                <Chip
                  label={overview.sector}
                  size="small"
                  sx={{ height: 20, fontSize: '0.68rem', fontWeight: 600, backgroundColor: 'rgba(241, 245, 249, 0.8)', color: '#475569' }}
                />
              )}
              {overview.industry && overview.industry !== 'N/A' && (
                <Chip
                  label={overview.industry}
                  size="small"
                  sx={{ height: 20, fontSize: '0.68rem', fontWeight: 600, backgroundColor: 'rgba(248, 250, 252, 0.8)', color: '#64748b' }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Price & 52-Week Slider with Untitled UI TrendBadge */}
        <div className="hero-pricing-group">
          <div className="hero-price-display">
            <div className="hero-price-label">Real-Time Price (USD)</div>
            <div className="hero-current-price-val">
              {formatCurrency(overview.currentPrice)}
            </div>
            {overview.priceChange !== null && (
              <TrendBadge
                value={priceChangeText}
                isPositive={isPositive}
                size="md"
              />
            )}
          </div>

          {/* Untitled UI 52-Week Range Slider */}
          {low52 && high52 && (
            <div className="hero-52w-slider-card">
              <div className="range-slider-header">
                <span className="range-label">52-Week Range</span>
                <span className="range-percent-text">{rangePercent.toFixed(0)}% of range</span>
              </div>

              <div className="range-slider-track">
                <div
                  className="range-slider-thumb"
                  style={{ left: `${rangePercent}%` }}
                  title={`Current: ${formatCurrency(currPrice)}`}
                />
              </div>

              <div className="range-slider-endpoints">
                <span>Low: {formatCurrency(low52)}</span>
                <span>High: {formatCurrency(high52)}</span>
              </div>
            </div>
          )}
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
          value={overview.peRatio ? overview.peRatio.toFixed(2) : '—'}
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
          value={overview.avgVolume ? formatVolume(overview.avgVolume) : '—'}
          icon={BarChart2}
          iconVariant="cyan"
        />
      </div>
    </div>
  );
}
