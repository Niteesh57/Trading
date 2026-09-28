import React, { useState, useEffect } from 'react';
import { DollarSign, FileText, Calendar, CheckCircle2, TrendingUp, TrendingDown, Layers, BarChart3, ArrowUp, ArrowDown, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency, formatLargeNumber, formatPercent } from '../../utils/formatters';
import { getFinancialMetricTrend } from '../../utils/financialMetricsUtils';
import { IosGlassIcon } from '../ui_layouts/IosGlassIcon';
import { TableSkeleton, GlassSkeleton } from '../ui_layouts/GlassSkeleton';

export default function FinancialsTab({ financials, loading }) {
  const [statementType, setStatementType] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_financials_statement') || 'income_statement';
    } catch (e) {
      return 'income_statement';
    }
  });
  const [timeframe, setTimeframe] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_financials_timeframe') || 'quarterly';
    } catch (e) {
      return 'quarterly';
    }
  });
  const [comparisonMode, setComparisonMode] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_financials_comparison') || 'sequential';
    } catch (e) {
      return 'sequential';
    }
  });

  // Sync to localStorage
  React.useEffect(() => {
    try {
      localStorage.setItem('quantpulse_financials_statement', statementType);
      localStorage.setItem('quantpulse_financials_timeframe', timeframe);
      localStorage.setItem('quantpulse_financials_comparison', comparisonMode);
    } catch (e) {}
  }, [statementType, timeframe, comparisonMode]);

  if (loading || !financials) {
    return (
      <div className="tab-content-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Controls strip skeleton */}
        <div className="glass-panel-elevated" style={{ padding: '1rem 1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <GlassSkeleton width="34px" height="34px" borderRadius="10px" />
            <div style={{ display: 'flex', gap: '6px' }}>
              <GlassSkeleton width="130px" height="32px" borderRadius="10px" />
              <GlassSkeleton width="110px" height="32px" borderRadius="10px" />
              <GlassSkeleton width="110px" height="32px" borderRadius="10px" />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <GlassSkeleton width="90px" height="32px" borderRadius="10px" />
            <GlassSkeleton width="110px" height="32px" borderRadius="10px" />
          </div>
        </div>

        {/* Financial table skeleton */}
        <TableSkeleton rows={8} cols={6} />
      </div>
    );
  }

  if (!financials) return null;

  const currentStatement = financials[statementType]?.[timeframe] || { periods: [], metrics: [] };
  const { periods = [], metrics = [] } = currentStatement;
  const earningsHistory = financials.earnings_history || [];

  return (
    <div className="tab-content-panel">
      {/* 1. Statement Controls Strip with Liquid Glass & iOS Segmented Control */}
      <div className="glass-panel-elevated" style={{ padding: '1rem 1.25rem', marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          {/* Statement Type Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <IosGlassIcon icon={FileText} variant="green" size={32} />
            <div className="timeframe-button-group glass-segmented-control">
              <button
                className={`timeframe-btn ${statementType === 'income_statement' ? 'active' : ''}`}
                onClick={() => setStatementType('income_statement')}
              >
                Income Statement
              </button>
              <button
                className={`timeframe-btn ${statementType === 'balance_sheet' ? 'active' : ''}`}
                onClick={() => setStatementType('balance_sheet')}
              >
                Balance Sheet
              </button>
              <button
                className={`timeframe-btn ${statementType === 'cash_flow' ? 'active' : ''}`}
                onClick={() => setStatementType('cash_flow')}
              >
                Cash Flow
              </button>
            </div>
          </div>

          {/* Timeframe & Comparison Mode Selector */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Periodicity:
              </span>
              <div className="timeframe-button-group glass-segmented-control">
                <button
                  className={`timeframe-btn ${timeframe === 'quarterly' ? 'active' : ''}`}
                  onClick={() => setTimeframe('quarterly')}
                >
                  Quarterly
                </button>
                <button
                  className={`timeframe-btn ${timeframe === 'annual' ? 'active' : ''}`}
                  onClick={() => setTimeframe('annual')}
                >
                  Annual
                </button>
              </div>
            </div>

            {timeframe === 'quarterly' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Compare vs:
                </span>
                <div className="timeframe-button-group glass-segmented-control">
                  <button
                    className={`timeframe-btn ${comparisonMode === 'sequential' ? 'active' : ''}`}
                    onClick={() => setComparisonMode('sequential')}
                    title="Compare against preceding quarter (QoQ)"
                  >
                    Prior Quarter
                  </button>
                  <button
                    className={`timeframe-btn ${comparisonMode === 'yoy' ? 'active' : ''}`}
                    onClick={() => setComparisonMode('yoy')}
                    title="Compare against same quarter of prior year (YoY)"
                  >
                    Prior Year
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Financial Statement Table with Smooth Staggered Animation & Glassy Finish */}
      <div className="glass-panel-elevated" style={{ padding: '0', overflow: 'hidden', marginBottom: '1.5rem' }}>
        <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <IosGlassIcon icon={BarChart3} variant="blue" size={32} />
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', textTransform: 'capitalize' }}>
                {statementType.replace('_', ' ')}
              </h3>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Reporting format: Standardized GAAP • Currency: USD ({timeframe}) • Variance vs {timeframe === 'annual' ? 'prior year' : comparisonMode === 'yoy' ? 'same quarter prior year' : 'prior quarter'}
              </div>
            </div>
          </div>

          {/* Interactive Legend for Financial Indicators */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem', background: 'rgba(241, 245, 249, 0.75)', padding: '5px 12px', borderRadius: '10px', border: '1px solid rgba(226, 232, 240, 0.8)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 600, color: '#047857' }} title="Favorable increase: Revenue, Profit, Operating Cash Flow, or Equity increased">
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '16px', height: '16px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#10b981' }}>
                <ArrowUp size={10} strokeWidth={3} />
              </span>
              <span>Growth</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 600, color: '#b91c1c' }} title="Risky increase: Debt, Operating Expense, Cost of Revenue, or Impairment increased">
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '16px', height: '16px', borderRadius: '50%', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#ef4444' }}>
                <ArrowUp size={10} strokeWidth={3} />
              </span>
              <span>Risky Rise (Debt/Cost)</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 600, color: '#047857' }} title="Favorable reduction: Debt reduced, Costs or Operating Expenses trimmed">
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '16px', height: '16px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.35)', color: '#10b981' }}>
                <ArrowDown size={10} strokeWidth={3} />
              </span>
              <span>Favorable Trim (Debt/Cost)</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', fontWeight: 600, color: '#b91c1c' }} title="Adverse drop: Revenue, Net Income, Operating Cash Flow, or Equity declined">
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '16px', height: '16px', borderRadius: '50%', backgroundColor: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.35)', color: '#ef4444' }}>
                <ArrowDown size={10} strokeWidth={3} />
              </span>
              <span>Decline</span>
            </div>

            <span className="ios-badge-capsule" style={{ marginLeft: '4px' }}>
              {periods.length} Periods
            </span>
          </div>
        </div>

        <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
          {metrics.length === 0 ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No statement data available for this timeframe.
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`${statementType}-${timeframe}-${comparisonMode}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <table className="styled-data-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: '260px', position: 'sticky', left: 0, backgroundColor: 'rgba(248, 250, 252, 0.95)', backdropFilter: 'blur(8px)', zIndex: 10 }}>
                        Financial Metric
                      </th>
                      {periods.map((p) => (
                        <th key={p} style={{ textAlign: 'right', minWidth: '140px' }}>
                          {p}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.map((m, idx) => (
                      <motion.tr
                        key={m.name}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.18, delay: Math.min(idx * 0.015, 0.3) }}
                      >
                        <td style={{ fontWeight: 600, fontSize: '0.82rem', position: 'sticky', left: 0, backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(8px)', borderRight: '1px solid var(--border-subtle)', color: 'var(--text-main)' }}>
                          {m.name}
                        </td>
                        {periods.map((p, pIdx) => {
                          const val = m.values?.[p];
                          // Determine previous period to compare against:
                          // In Quarterly mode: if 'yoy' selected, compare to period 4 quarters prior (pIdx + 4); otherwise adjacent prior quarter (pIdx + 1)
                          // In Annual mode: adjacent prior year (pIdx + 1)
                          const prevPeriod = timeframe === 'quarterly' && comparisonMode === 'yoy'
                            ? periods[pIdx + 4]
                            : periods[pIdx + 1];
                          const prevVal = prevPeriod ? m.values?.[prevPeriod] : undefined;
                          const trend = getFinancialMetricTrend(m.name, val, prevVal, statementType);

                          return (
                            <td key={p} style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                                <span>{val !== null && val !== undefined ? formatLargeNumber(val) : '—'}</span>
                                {trend && (
                                  <span
                                    className={`financial-trend-indicator ${trend.badgeClass}`}
                                    title={`${trend.label}\nvs ${prevPeriod}: ${trend.delta > 0 ? '+' : ''}${formatLargeNumber(trend.delta)}${trend.pctChange !== null ? ` (${trend.pctChange > 0 ? '+' : ''}${trend.pctChange.toFixed(1)}%)` : ''}`}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      width: '18px',
                                      height: '18px',
                                      borderRadius: '50%',
                                      backgroundColor: trend.bgColor,
                                      border: `1px solid ${trend.borderColor}`,
                                      color: trend.color,
                                      flexShrink: 0,
                                      cursor: 'help',
                                      transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                                    }}
                                  >
                                    {trend.direction === 'up' ? (
                                      <ArrowUp size={11} strokeWidth={2.8} />
                                    ) : (
                                      <ArrowDown size={11} strokeWidth={2.8} />
                                    )}
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* 3. Quarterly Earnings History & EPS Surprises with iOS Glass Badges */}
      {earningsHistory && earningsHistory.length > 0 && (
        <div className="glass-panel-elevated" style={{ padding: '0', overflow: 'hidden' }}>
          <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <IosGlassIcon icon={Calendar} variant="purple" size={32} />
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                Earnings History & EPS Surprises
              </h3>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Consensus Wall Street estimates vs. actual reported quarterly GAAP/Non-GAAP EPS
              </div>
            </div>
          </div>

          <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th>Quarter Ending</th>
                  <th>EPS Estimate</th>
                  <th>EPS Reported</th>
                  <th>Surprise %</th>
                </tr>
              </thead>
              <tbody>
                {earningsHistory.slice(0, 8).map((eh, i) => {
                  const surprise = eh.surprisePercent ?? eh.surprise_percent;
                  const isBeat = (surprise || 0) >= 0;
                  return (
                    <motion.tr
                      key={i}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.15, delay: i * 0.03 }}
                    >
                      <td style={{ fontWeight: 600 }}>
                        {eh.index || eh.quarter || eh.period || `Q${i + 1}`}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        {eh.epsEstimate !== undefined ? `$${Number(eh.epsEstimate).toFixed(2)}` : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {eh.epsActual !== undefined ? `$${Number(eh.epsActual).toFixed(2)}` : '—'}
                      </td>
                      <td>
                        {surprise !== null && surprise !== undefined ? (
                          <span className={`ios-beat-miss-pill ${isBeat ? 'beat' : 'miss'}`}>
                            {isBeat ? '+' : ''}{formatPercent(surprise * 100)} {isBeat ? 'Beat' : 'Miss'}
                          </span>
                        ) : '—'}
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
