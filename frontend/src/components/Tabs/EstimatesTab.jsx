import React, { useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Target,
  DollarSign,
  BarChart3,
  Calendar,
  Layers,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertCircle,
  Clock,
  Activity,
  Zap,
  Info
} from 'lucide-react';
import { formatCurrency, formatLargeNumber, formatPercent } from '../../utils/formatters';
import { EstimatesTabSkeleton } from '../ui_layouts/GlassSkeleton';

// Human-friendly mapping for yfinance period codes
const PERIOD_LABELS = {
  '0q': { title: 'Current Quarter', tag: '0Q', desc: 'Current Fiscal Quarter' },
  '+1q': { title: 'Next Quarter', tag: '+1Q', desc: 'Next Fiscal Quarter' },
  '0y': { title: 'Current Year', tag: '0Y', desc: 'Current Fiscal Year' },
  '+1y': { title: 'Next Year', tag: '+1Y', desc: 'Next Fiscal Year' },
  'LTG': { title: 'Long-Term Growth', tag: '5Y', desc: 'Next 5 Years Projected' },
};

export default function EstimatesTab({ estimatesData, currentPrice, loading }) {
  const [activeSubView, setActiveSubView] = useState('all'); // 'all', 'eps', 'revenue', 'revisions'

  if (loading) {
    return <EstimatesTabSkeleton />;
  }

  if (!estimatesData || !estimatesData.has_estimates) {
    return (
      <div className="tab-content-panel">
        <div
          className="stats-card"
          style={{
            padding: '3rem 1.5rem',
            textAlign: 'center',
            background: '#161616',
            border: '1px solid #27272a',
            borderRadius: '16px',
          }}
        >
          <AlertCircle size={36} color="#94a3b8" style={{ margin: '0 auto 1rem' }} />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', marginBottom: '0.5rem' }}>
            No Forward Analyst Estimates Available
          </h3>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8', maxWidth: '420px', margin: '0 auto' }}>
            Consensus EPS, revenue targets, and earnings revision models are typically published for major US-listed equities with Wall Street sell-side analyst coverage.
          </p>
        </div>
      </div>
    );
  }

  const {
    earnings_estimate = [],
    revenue_estimate = [],
    eps_trend = [],
    eps_revisions = [],
    growth_estimates = []
  } = estimatesData;

  // Extract key summary metrics
  const nextQtrEps = earnings_estimate.find((e) => e.period === '+1q') || earnings_estimate[0];
  const nextQtrRev = revenue_estimate.find((r) => r.period === '+1q') || revenue_estimate[0];
  const curYearEps = earnings_estimate.find((e) => e.period === '0y') || earnings_estimate[1];
  const curYearRev = revenue_estimate.find((r) => r.period === '0y') || revenue_estimate[1];

  // Revision momentum summary (aggregate upward vs downward across all periods)
  const totalUp30 = eps_revisions.reduce((sum, r) => sum + (Number(r.upLast30days) || 0), 0);
  const totalDown30 = eps_revisions.reduce((sum, r) => sum + (Number(r.downLast30days) || 0), 0);
  const totalUp7 = eps_revisions.reduce((sum, r) => sum + (Number(r.upLast7days) || 0), 0);
  const totalDown7 = eps_revisions.reduce((sum, r) => sum + (Number(r.downLast7Days) || 0), 0);

  const revisionSentiment = totalUp30 > totalDown30 ? 'Bullish' : totalUp30 < totalDown30 ? 'Bearish' : 'Neutral';

  return (
    <div className="tab-content-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── 1. Top Highlights KPI Bento Grid ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem' }}>
        {/* Card 1: Next Quarter Consensus EPS */}
        <div
          className="stats-card"
          style={{
            padding: '1.25rem 1.4rem',
            background: '#1c1c1c',
            border: '1px solid #27272a',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
            marginBottom: 0,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
              Next Quarter EPS
            </span>
            <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(56,189,248,0.12)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.25)', fontWeight: 800 }}>
              {nextQtrEps?.period ? PERIOD_LABELS[nextQtrEps.period]?.tag || nextQtrEps.period : 'QTR'}
            </span>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.75rem', fontWeight: 800, color: '#ffffff', marginBottom: '0.35rem' }}>
            {nextQtrEps?.avg !== undefined && nextQtrEps?.avg !== null ? `$${nextQtrEps.avg.toFixed(2)}` : '—'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
            {nextQtrEps?.growth !== undefined && nextQtrEps?.growth !== null ? (
              <span style={{ color: nextQtrEps.growth >= 0 ? '#10b981' : '#ef4444', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '2px' }}>
                {nextQtrEps.growth >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {nextQtrEps.growth >= 0 ? '+' : ''}{(nextQtrEps.growth * 100).toFixed(1)}% YoY
              </span>
            ) : null}
            <span style={{ color: '#94a3b8' }}>
              ({nextQtrEps?.numberOfAnalysts || 0} analysts)
            </span>
          </div>
        </div>

        {/* Card 2: Next Quarter Consensus Revenue */}
        <div
          className="stats-card"
          style={{
            padding: '1.25rem 1.4rem',
            background: '#1c1c1c',
            border: '1px solid #27272a',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
            marginBottom: 0,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
              Next Quarter Sales
            </span>
            <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(26,255,117,0.12)', color: '#1aff75', border: '1px solid rgba(26,255,117,0.25)', fontWeight: 800 }}>
              {nextQtrRev?.period ? PERIOD_LABELS[nextQtrRev.period]?.tag || nextQtrRev.period : 'QTR'}
            </span>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.75rem', fontWeight: 800, color: '#ffffff', marginBottom: '0.35rem' }}>
            {nextQtrRev?.avg ? formatLargeNumber(nextQtrRev.avg) : '—'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
            {nextQtrRev?.growth !== undefined && nextQtrRev?.growth !== null ? (
              <span style={{ color: nextQtrRev.growth >= 0 ? '#10b981' : '#ef4444', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '2px' }}>
                {nextQtrRev.growth >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                {nextQtrRev.growth >= 0 ? '+' : ''}{(nextQtrRev.growth * 100).toFixed(1)}% YoY
              </span>
            ) : null}
            <span style={{ color: '#94a3b8' }}>
              ({nextQtrRev?.numberOfAnalysts || 0} analysts)
            </span>
          </div>
        </div>

        {/* Card 3: Full-Year EPS Forecast */}
        <div
          className="stats-card"
          style={{
            padding: '1.25rem 1.4rem',
            background: '#1c1c1c',
            border: '1px solid #27272a',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
            marginBottom: 0,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
              Full-Year Projected EPS
            </span>
            <span style={{ fontSize: '0.68rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(192,132,252,0.12)', color: '#c084fc', border: '1px solid rgba(192,132,252,0.25)', fontWeight: 800 }}>
              {curYearEps?.period ? PERIOD_LABELS[curYearEps.period]?.tag || curYearEps.period : 'FY'}
            </span>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.75rem', fontWeight: 800, color: '#ffffff', marginBottom: '0.35rem' }}>
            {curYearEps?.avg !== undefined && curYearEps?.avg !== null ? `$${curYearEps.avg.toFixed(2)}` : '—'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
            {curYearEps?.growth !== undefined && curYearEps?.growth !== null ? (
              <span style={{ color: curYearEps.growth >= 0 ? '#10b981' : '#ef4444', fontWeight: 700 }}>
                {curYearEps.growth >= 0 ? '+' : ''}{(curYearEps.growth * 100).toFixed(1)}% vs Prior FY
              </span>
            ) : (
              <span style={{ color: '#94a3b8' }}>Prior: ${curYearEps?.yearAgoEps?.toFixed(2) || '—'}</span>
            )}
          </div>
        </div>

        {/* Card 4: 30-Day Revision Sentiment */}
        <div
          className="stats-card"
          style={{
            padding: '1.25rem 1.4rem',
            background: '#1c1c1c',
            border: '1px solid #27272a',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
            marginBottom: 0,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <span style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
              Analyst Revision Momentum
            </span>
            <span
              style={{
                fontSize: '0.68rem',
                padding: '2px 8px',
                borderRadius: '6px',
                background: revisionSentiment === 'Bullish' ? 'rgba(26,255,117,0.12)' : revisionSentiment === 'Bearish' ? 'rgba(239,68,68,0.12)' : 'rgba(148,163,184,0.12)',
                color: revisionSentiment === 'Bullish' ? '#1aff75' : revisionSentiment === 'Bearish' ? '#ef4444' : '#94a3b8',
                border: revisionSentiment === 'Bullish' ? '1px solid rgba(26,255,117,0.25)' : revisionSentiment === 'Bearish' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(148,163,184,0.25)',
                fontWeight: 800,
              }}
            >
              {revisionSentiment}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginBottom: '0.35rem' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.75rem', fontWeight: 800, color: '#10b981' }}>
              +{totalUp30}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.2rem', fontWeight: 700, color: '#ef4444' }}>
              -{totalDown30}
            </span>
          </div>
          <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
            Up vs Down revisions in last 30 days
          </div>
        </div>
      </div>

      {/* ── 2. Segmented Sub-View Switch (Institutional Black Bar) ── */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          alignItems: 'center',
          padding: '0.55rem 0.85rem',
          borderRadius: '12px',
          background: '#141418',
          border: '1px solid #27272a',
        }}
      >
        {[
          { id: 'all', label: 'Complete Forecast', icon: Layers },
          { id: 'eps', label: 'EPS Consensus', icon: DollarSign },
          { id: 'revenue', label: 'Revenue Forecast', icon: BarChart3 },
          { id: 'revisions', label: 'Revisions & Trend', icon: Activity },
          { id: 'growth', label: 'Benchmark Growth', icon: Target },
        ].map((btn) => {
          const Icon = btn.icon;
          const isActive = activeSubView === btn.id;
          return (
            <button
              key={btn.id}
              onClick={() => setActiveSubView(btn.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 13px',
                borderRadius: '9px',
                fontSize: '0.78rem',
                fontWeight: isActive ? 800 : 600,
                border: '1px solid',
                borderColor: isActive ? '#ffffff' : '#2e2e38',
                background: isActive ? '#ffffff' : '#1c1c22',
                color: isActive ? '#000000' : '#cbd5e1',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={13} color={isActive ? '#000000' : undefined} />
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── 3. EPS Consensus Detail Table ── */}
      {(activeSubView === 'all' || activeSubView === 'eps') && earnings_estimate.length > 0 && (
        <div
          className="stats-card"
          style={{
            padding: '1.4rem 1.6rem',
            background: '#161616',
            border: '1px solid #27272a',
            borderRadius: '16px',
            marginBottom: 0,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <DollarSign size={18} color="#38bdf8" />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
                Quarterly & Annual EPS Consensus
              </h3>
            </div>
            <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
              Consensus estimates from sell-side analysts
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="financials-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #27272a', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem' }}>Period</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Consensus Avg</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Low Estimate</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>High Estimate</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Year Ago EPS</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Projected Growth</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'center' }}>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {earnings_estimate.map((row, idx) => {
                  const meta = PERIOD_LABELS[row.period] || { title: row.period, tag: row.period, desc: '' };
                  const growthPct = row.growth !== null && row.growth !== undefined ? row.growth * 100 : null;
                  return (
                    <tr
                      key={idx}
                      style={{
                        borderBottom: '1px solid #202024',
                        transition: 'background 0.15s ease',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#1c1c24'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <td style={{ padding: '12px', fontWeight: 600, color: '#ffffff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '4px', background: '#222228', color: '#38bdf8', border: '1px solid #2e2e38', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                            {meta.tag}
                          </span>
                          <div>
                            <div>{meta.title}</div>
                            {meta.desc && <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 400 }}>{meta.desc}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff', fontSize: '0.95rem' }}>
                        {row.avg !== null && row.avg !== undefined ? `$${row.avg.toFixed(2)}` : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#ef4444' }}>
                        {row.low !== null && row.low !== undefined ? `$${row.low.toFixed(2)}` : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#10b981' }}>
                        {row.high !== null && row.high !== undefined ? `$${row.high.toFixed(2)}` : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#94a3b8' }}>
                        {row.yearAgoEps !== null && row.yearAgoEps !== undefined ? `$${row.yearAgoEps.toFixed(2)}` : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {growthPct !== null ? (
                          <span style={{ color: growthPct >= 0 ? '#10b981' : '#ef4444' }}>
                            {growthPct >= 0 ? '+' : ''}{growthPct.toFixed(1)}%
                          </span>
                        ) : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.78rem', padding: '3px 8px', borderRadius: '8px', background: '#1c1c22', border: '1px solid #282830', color: '#cbd5e1', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                          {row.numberOfAnalysts || '—'} analysts
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── 4. Revenue Forecast Detail Table ── */}
      {(activeSubView === 'all' || activeSubView === 'revenue') && revenue_estimate.length > 0 && (
        <div
          className="stats-card"
          style={{
            padding: '1.4rem 1.6rem',
            background: '#161616',
            border: '1px solid #27272a',
            borderRadius: '16px',
            marginBottom: 0,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <BarChart3 size={18} color="#1aff75" />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
                Quarterly & Annual Revenue Forecast
              </h3>
            </div>
            <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
              Consensus sales projections
            </span>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="financials-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #27272a', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem' }}>Period</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Consensus Sales</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Low Sales</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>High Sales</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Year Ago Sales</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Projected Growth</th>
                  <th style={{ padding: '10px 12px', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'center' }}>Coverage</th>
                </tr>
              </thead>
              <tbody>
                {revenue_estimate.map((row, idx) => {
                  const meta = PERIOD_LABELS[row.period] || { title: row.period, tag: row.period, desc: '' };
                  const growthPct = row.growth !== null && row.growth !== undefined ? row.growth * 100 : null;
                  return (
                    <tr
                      key={idx}
                      style={{
                        borderBottom: '1px solid #202024',
                        transition: 'background 0.15s ease',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#1c1c24'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <td style={{ padding: '12px', fontWeight: 600, color: '#ffffff' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '4px', background: '#222228', color: '#1aff75', border: '1px solid #2e2e38', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                            {meta.tag}
                          </span>
                          <div>
                            <div>{meta.title}</div>
                            {meta.desc && <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 400 }}>{meta.desc}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff', fontSize: '0.95rem' }}>
                        {row.avg ? formatLargeNumber(row.avg) : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#94a3b8' }}>
                        {row.low ? formatLargeNumber(row.low) : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#10b981' }}>
                        {row.high ? formatLargeNumber(row.high) : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#94a3b8' }}>
                        {row.yearAgoRevenue ? formatLargeNumber(row.yearAgoRevenue) : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {growthPct !== null ? (
                          <span style={{ color: growthPct >= 0 ? '#10b981' : '#ef4444' }}>
                            {growthPct >= 0 ? '+' : ''}{growthPct.toFixed(1)}%
                          </span>
                        ) : '—'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <span style={{ fontSize: '0.78rem', padding: '3px 8px', borderRadius: '8px', background: '#1c1c22', border: '1px solid #282830', color: '#cbd5e1', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                          {row.numberOfAnalysts || '—'} analysts
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── 5. Side-by-Side: EPS Trend Historical Walk & Revisions Breakdown ── */}
      {(activeSubView === 'all' || activeSubView === 'revisions') && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
          {/* Module A: EPS Trend (Last 90 Days) */}
          {eps_trend.length > 0 && (
            <div
              className="stats-card"
              style={{
                padding: '1.4rem 1.6rem',
                background: '#161616',
                border: '1px solid #27272a',
                borderRadius: '16px',
                marginBottom: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.1rem' }}>
                <Clock size={16} color="#38bdf8" />
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
                  EPS Estimate Trend (90-Day Trajectory)
                </h3>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #27272a', color: '#94a3b8' }}>
                      <th style={{ padding: '8px 6px', textAlign: 'left', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem' }}>Period</th>
                      <th style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem' }}>Current</th>
                      <th style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem' }}>7d Ago</th>
                      <th style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem' }}>30d Ago</th>
                      <th style={{ padding: '8px 6px', textAlign: 'right', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem' }}>90d Ago</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eps_trend.map((row, idx) => {
                      const meta = PERIOD_LABELS[row.period] || { tag: row.period, title: row.period };
                      const delta90 = (row.current !== null && row['90daysAgo'] !== null && row['90daysAgo'] !== undefined)
                        ? row.current - row['90daysAgo']
                        : null;
                      return (
                        <tr
                          key={idx}
                          style={{ borderBottom: '1px solid #202024' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#1c1c24'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                        >
                          <td style={{ padding: '10px 6px', fontWeight: 600, color: '#ffffff' }}>
                            <span style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '4px', background: '#222228', color: '#38bdf8', border: '1px solid #2e2e38', fontFamily: 'var(--font-mono)', fontWeight: 700, marginRight: '6px' }}>
                              {meta.tag}
                            </span>
                            {meta.title}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff' }}>
                            {row.current !== null && row.current !== undefined ? `$${row.current.toFixed(2)}` : '—'}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#94a3b8' }}>
                            {row['7daysAgo'] !== null && row['7daysAgo'] !== undefined ? `$${row['7daysAgo'].toFixed(2)}` : '—'}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#94a3b8' }}>
                            {row['30daysAgo'] !== null && row['30daysAgo'] !== undefined ? `$${row['30daysAgo'].toFixed(2)}` : '—'}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'right', fontFamily: 'var(--font-mono)' }}>
                            <span style={{ color: delta90 > 0 ? '#10b981' : delta90 < 0 ? '#ef4444' : '#94a3b8' }}>
                              {row['90daysAgo'] !== null && row['90daysAgo'] !== undefined ? `$${row['90daysAgo'].toFixed(2)}` : '—'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Module B: EPS Revisions Breakdown */}
          {eps_revisions.length > 0 && (
            <div
              className="stats-card"
              style={{
                padding: '1.4rem 1.6rem',
                background: '#161616',
                border: '1px solid #27272a',
                borderRadius: '16px',
                marginBottom: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.1rem' }}>
                <Activity size={16} color="#10b981" />
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
                  Analyst Revisions (Up vs Down)
                </h3>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #27272a', color: '#94a3b8' }}>
                      <th style={{ padding: '8px 6px', textAlign: 'left', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem' }}>Period</th>
                      <th style={{ padding: '8px 6px', textAlign: 'center', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem', color: '#10b981' }}>Up (7d)</th>
                      <th style={{ padding: '8px 6px', textAlign: 'center', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem', color: '#10b981' }}>Up (30d)</th>
                      <th style={{ padding: '8px 6px', textAlign: 'center', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem', color: '#ef4444' }}>Down (7d)</th>
                      <th style={{ padding: '8px 6px', textAlign: 'center', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.72rem', color: '#ef4444' }}>Down (30d)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {eps_revisions.map((row, idx) => {
                      const meta = PERIOD_LABELS[row.period] || { tag: row.period, title: row.period };
                      return (
                        <tr
                          key={idx}
                          style={{ borderBottom: '1px solid #202024' }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#1c1c24'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                        >
                          <td style={{ padding: '10px 6px', fontWeight: 600, color: '#ffffff' }}>
                            <span style={{ fontSize: '0.72rem', padding: '2px 6px', borderRadius: '4px', background: '#222228', color: '#10b981', border: '1px solid #2e2e38', fontFamily: 'var(--font-mono)', fontWeight: 700, marginRight: '6px' }}>
                              {meta.tag}
                            </span>
                            {meta.title}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#10b981' }}>
                            {row.upLast7days || 0}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#10b981' }}>
                            {row.upLast30days || 0}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ef4444' }}>
                            {row.downLast7Days || 0}
                          </td>
                          <td style={{ padding: '10px 6px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ef4444' }}>
                            {row.downLast30days || 0}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 6. Growth Estimates vs S&P 500 Benchmark ── */}
      {(activeSubView === 'all' || activeSubView === 'growth') && growth_estimates.length > 0 && (
        <div
          className="stats-card"
          style={{
            padding: '1.4rem 1.6rem',
            background: '#161616',
            border: '1px solid #27272a',
            borderRadius: '16px',
            marginBottom: 0,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Target size={18} color="#c084fc" />
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', margin: 0 }}>
                Growth Rates vs S&P 500 Index Benchmark
              </h3>
            </div>
            <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
              Projected expansion rate comparison
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            {growth_estimates.map((item, idx) => {
              const meta = PERIOD_LABELS[item.period] || { title: item.period, tag: item.period };
              const stockVal = item.stockTrend !== null && item.stockTrend !== undefined ? item.stockTrend * 100 : null;
              const indexVal = item.indexTrend !== null && item.indexTrend !== undefined ? item.indexTrend * 100 : null;
              const outperforming = stockVal !== null && indexVal !== null ? stockVal >= indexVal : null;

              return (
                <div
                  key={idx}
                  style={{
                    padding: '1rem 1.15rem',
                    borderRadius: '12px',
                    border: '1px solid #27272a',
                    background: '#141418',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#ffffff' }}>
                      {meta.title}
                    </span>
                    <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(192,132,252,0.12)', color: '#c084fc', border: '1px solid rgba(192,132,252,0.25)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      {meta.tag}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Stock Growth</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', fontWeight: 800, color: stockVal !== null ? (stockVal >= 0 ? '#10b981' : '#ef4444') : '#94a3b8' }}>
                      {stockVal !== null ? `${stockVal >= 0 ? '+' : ''}${stockVal.toFixed(1)}%` : 'N/A'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>S&P 500 Benchmark</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.86rem', fontWeight: 600, color: '#cbd5e1' }}>
                      {indexVal !== null ? `${indexVal >= 0 ? '+' : ''}${indexVal.toFixed(1)}%` : '—'}
                    </span>
                  </div>

                  {outperforming !== null && (
                    <div style={{ marginTop: '0.35rem', paddingTop: '0.5rem', borderTop: '1px dashed #27272a', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', color: outperforming ? '#10b981' : '#ef4444', fontWeight: 700 }}>
                      {outperforming ? <CheckCircle2 size={12} /> : <Info size={12} />}
                      <span>{outperforming ? 'Outperforming Market' : 'Lagging Market'}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
