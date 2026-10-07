import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Activity,
  CheckCircle2,
  AlertCircle,
  Building2,
  Globe,
  Users,
  MapPin,
  Tag,
  DollarSign,
  Calendar,
  Clock,
  Sparkles
} from 'lucide-react';
import { formatCurrency, formatPercent, formatLargeNumber, formatVolume } from '../../utils/formatters';
import { getTickerCalendarEvents } from '../../services/api';
import ValeyreTrendCard from './ValeyreTrendCard';

export default function OverviewTab({ overview, historyData }) {
  const [tickerCalendar, setTickerCalendar] = useState(null);
  const [loadingCalendar, setLoadingCalendar] = useState(false);

  useEffect(() => {
    if (!overview?.symbol) return;
    let isMounted = true;
    setLoadingCalendar(true);

    getTickerCalendarEvents(overview.symbol)
      .then((data) => {
        if (isMounted) setTickerCalendar(data);
      })
      .catch((err) => {
        console.error('Error fetching ticker calendar:', err);
      })
      .finally(() => {
        if (isMounted) setLoadingCalendar(false);
      });

    return () => { isMounted = false; };
  }, [overview?.symbol]);
  if (!overview) return null;

  const signals = historyData?.signals || {};
  const verdict = signals.summary || 'NEUTRAL';
  const score = signals.score ?? 50;

  const getVerdictClass = (v) => {
    switch (v) {
      case 'STRONG BUY': return 'strong-buy';
      case 'BUY': return 'buy';
      case 'SELL': return 'sell';
      case 'STRONG SELL': return 'strong-sell';
      default: return 'hold';
    }
  };

  return (
    <div className="tab-content-panel">
      {/* 1. Technical Analysis Signal Verdict Banner */}
      <div className="signal-verdict-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem' }}>
          <div className={`verdict-badge ${getVerdictClass(verdict)}`}>
            <Activity size={20} />
            <span>{verdict}</span>
          </div>

          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
              Algorithmic Technical Summary
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Confidence Score: <strong>{score} / 100</strong> • Multi-factor evaluation of RSI, 20/50/200 MAs & MACD
            </div>
          </div>
        </div>

        {/* Technical Signals Breakdown */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem' }}>
          <div>
            <span className="quick-stat-label">RSI (14) Indicator</span>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
              {signals.rsi_value ? `${signals.rsi_value.toFixed(1)}` : '—'}
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: '6px', fontWeight: 400 }}>
                ({signals.rsi_status || 'Neutral'})
              </span>
            </div>
          </div>

          <div>
            <span className="quick-stat-label">Moving Average Trend</span>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
              {signals.ma_status || 'Neutral'}
            </div>
          </div>

          <div>
            <span className="quick-stat-label">MACD Signal</span>
            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
              {signals.macd_status || 'Neutral'}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Valeyre-Grebenkov Anti-Cherry-Picking Optimal Trend Card */}
      <ValeyreTrendCard
        candles={historyData?.candles || []}
        traditionalSignals={signals}
        symbol={overview?.symbol || 'STOCK'}
      />

      {/* 3. Comprehensive Key Statistics Grid */}
      <div className="stats-card">
        <div className="card-title">
          <DollarSign size={18} color="var(--primary)" />
          Key Statistics & Valuation Multiples
        </div>

        <div className="metrics-table-grid">
          {/* Column 1: Valuation */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
              Valuation Multiples
            </div>
            <div className="metric-row">
              <span className="metric-name">Market Capitalization</span>
              <span className="metric-val">{formatLargeNumber(overview.marketCap)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Enterprise Value</span>
              <span className="metric-val">{formatLargeNumber(overview.enterpriseValue)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Trailing P/E</span>
              <span className="metric-val">{overview.trailingPE ? overview.trailingPE.toFixed(2) : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Forward P/E</span>
              <span className="metric-val">{overview.forwardPE ? overview.forwardPE.toFixed(2) : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">PEG Ratio (5 yr exp)</span>
              <span className="metric-val">{overview.pegRatio ? overview.pegRatio.toFixed(2) : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Price / Sales (ttm)</span>
              <span className="metric-val">{overview.priceToSalesTrailing12Months ? overview.priceToSalesTrailing12Months.toFixed(2) : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Price / Book</span>
              <span className="metric-val">{overview.priceToBook ? overview.priceToBook.toFixed(2) : '—'}</span>
            </div>
          </div>

          {/* Column 2: Trading Information */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
              Trading & Price History
            </div>
            <div className="metric-row">
              <span className="metric-name">Previous Close</span>
              <span className="metric-val">{formatCurrency(overview.previousClose)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Open Price</span>
              <span className="metric-val">{formatCurrency(overview.open)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Day's Range</span>
              <span className="metric-val">
                {overview.dayLow ? `${formatCurrency(overview.dayLow)} - ${formatCurrency(overview.dayHigh)}` : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-name">52-Week Range</span>
              <span className="metric-val">
                {overview.fiftyTwoWeekLow ? `${formatCurrency(overview.fiftyTwoWeekLow)} - ${formatCurrency(overview.fiftyTwoWeekHigh)}` : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-name">50-Day Moving Average</span>
              <span className="metric-val">{formatCurrency(overview.fiftyDayAverage)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">200-Day Moving Average</span>
              <span className="metric-val">{formatCurrency(overview.twoHundredDayAverage)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">3-Month Avg Volume</span>
              <span className="metric-val">{formatVolume(overview.averageVolume)}</span>
            </div>
          </div>

          {/* Column 3: Share Statistics & Financials */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
              Shares & Financial Health
            </div>
            <div className="metric-row">
              <span className="metric-name">Shares Outstanding</span>
              <span className="metric-val">{formatVolume(overview.sharesOutstanding)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Floating Shares</span>
              <span className="metric-val">{formatVolume(overview.floatShares)}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Short Ratio</span>
              <span className="metric-val">{overview.shortRatio ? overview.shortRatio.toFixed(2) : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Beta (5Y Monthly)</span>
              <span className="metric-val">{overview.beta ? overview.beta.toFixed(2) : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Trailing EPS</span>
              <span className="metric-val">{overview.trailingEps ? `$${overview.trailingEps.toFixed(2)}` : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Forward EPS</span>
              <span className="metric-val">{overview.forwardEps ? `$${overview.forwardEps.toFixed(2)}` : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Total Revenue (ttm)</span>
              <span className="metric-val">{formatLargeNumber(overview.revenue)}</span>
            </div>
          </div>

          {/* Column 4: Dividends & Margins */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary)', textTransform: 'uppercase', marginBottom: '0.5rem', letterSpacing: '0.04em' }}>
              Dividends & Profitability
            </div>
            <div className="metric-row">
              <span className="metric-name">Forward Annual Dividend</span>
              <span className="metric-val">{overview.dividendRate ? formatCurrency(overview.dividendRate) : '—'}</span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Dividend Yield</span>
              <span className="metric-val">
                {overview.dividendYield ? `${(overview.dividendYield * 100).toFixed(2)}%` : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Payout Ratio</span>
              <span className="metric-val">
                {overview.payoutRatio ? `${(overview.payoutRatio * 100).toFixed(2)}%` : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Profit Margin</span>
              <span className="metric-val">
                {overview.profitMargins ? `${(overview.profitMargins * 100).toFixed(2)}%` : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Operating Margin</span>
              <span className="metric-val">
                {overview.operatingMargins ? `${(overview.operatingMargins * 100).toFixed(2)}%` : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Return on Equity (ROE)</span>
              <span className="metric-val">
                {overview.returnOnEquity ? `${(overview.returnOnEquity * 100).toFixed(2)}%` : '—'}
              </span>
            </div>
            <div className="metric-row">
              <span className="metric-name">Return on Assets (ROA)</span>
              <span className="metric-val">
                {overview.returnOnAssets ? `${(overview.returnOnAssets * 100).toFixed(2)}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2.5. Upcoming Corporate Events & Financial Calendar */}
      <div className="stats-card">
        <div className="card-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Calendar size={18} color="var(--primary)" />
            <span>{overview.symbol} — Upcoming Events & Financial Calendar</span>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
            Yahoo Finance Calendars
          </span>
        </div>

        {tickerCalendar?.upcoming_events && tickerCalendar.upcoming_events.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.85rem', marginTop: '0.75rem' }}>
            {tickerCalendar.upcoming_events.map((ev, idx) => (
              <div
                key={idx}
                style={{
                  background: 'var(--bg-main, #f8fafc)',
                  border: '1px solid var(--border-light, #e2e8f0)',
                  borderLeft: `4px solid ${ev.event_type === 'dividend' ? '#10b981' : '#7c3aed'}`,
                  borderRadius: '10px',
                  padding: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, color: ev.event_type === 'dividend' ? '#047857' : '#6d28d9', textTransform: 'uppercase' }}>
                    {ev.badge || ev.event_type}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    {ev.status}
                  </span>
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {ev.title}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <Clock size={13} color="var(--primary)" />
                  <span>{ev.date} · {ev.time}</span>
                </div>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', margin: 0, marginTop: '0.2rem' }}>
                  {ev.description}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: '0.75rem 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {loadingCalendar ? 'Checking upcoming calendar dates...' : 'No upcoming dividend or earnings events scheduled in the immediate cycle.'}
          </div>
        )}
      </div>

      {/* 3. Company Business Summary */}
      <div className="stats-card">
        <div className="card-title">
          <Building2 size={18} color="var(--primary)" />
          About {overview.name}
        </div>

        {/* Company Meta Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          {overview.sector && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-main)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
              <Tag size={13} color="var(--primary)" />
              <span>Sector: <strong>{overview.sector}</strong></span>
            </div>
          )}

          {overview.industry && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-main)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
              <Tag size={13} color="var(--primary)" />
              <span>Industry: <strong>{overview.industry}</strong></span>
            </div>
          )}

          {overview.fullTimeEmployees && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-main)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
              <Users size={13} color="var(--primary)" />
              <span>Employees: <strong>{formatVolume(overview.fullTimeEmployees)}</strong></span>
            </div>
          )}

          {overview.city && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-main)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
              <MapPin size={13} color="var(--primary)" />
              <span>HQ: <strong>{overview.city}, {overview.state || overview.country}</strong></span>
            </div>
          )}

          {overview.website && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: 'var(--text-secondary)', background: 'var(--bg-main)', padding: '0.25rem 0.6rem', borderRadius: '4px' }}>
              <Globe size={13} color="var(--primary)" />
              <a href={overview.website} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>
                Official Website ↗
              </a>
            </div>
          )}
        </div>

        {/* Business Description */}
        <p style={{ fontSize: '0.85rem', lineHeight: 1.6, color: 'var(--text-secondary)', margin: 0 }}>
          {overview.description || overview.summary || overview.longBusinessSummary || 'No corporate description available for this ticker symbol.'}
        </p>
      </div>
    </div>
  );
}
