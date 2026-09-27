import React, { useState } from 'react';
import { DollarSign, FileText, Calendar, CheckCircle2, TrendingUp, TrendingDown, Layers, BarChart3 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatCurrency, formatLargeNumber, formatPercent } from '../../utils/formatters';
import { IosGlassIcon } from '../ui_layouts/IosGlassIcon';

export default function FinancialsTab({ financials, loading }) {
  const [statementType, setStatementType] = useState('income_statement'); // 'income_statement', 'balance_sheet', 'cash_flow'
  const [timeframe, setTimeframe] = useState('quarterly'); // 'quarterly' or 'annual'

  if (!financials && loading) {
    return (
      <div className="tab-content-panel">
        <div className="glass-loading-panel">
          <div className="loading-spinner-small" style={{ width: '28px', height: '28px', borderWidth: '3px' }} />
          <div style={{ marginTop: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Loading institutional financial statements & SEC filings...
          </div>
        </div>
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
        <div className="liquid-glass-specular" />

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

          {/* Timeframe Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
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
        </div>
      </div>

      {/* 2. Financial Statement Table with Smooth Staggered Animation & Glassy Finish */}
      <div className="glass-panel-elevated" style={{ padding: '0', overflow: 'hidden', marginBottom: '1.5rem' }}>
        <div className="liquid-glass-specular" />

        <div style={{ padding: '1rem 1.4rem', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <IosGlassIcon icon={BarChart3} variant="blue" size={32} />
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', textTransform: 'capitalize' }}>
                {statementType.replace('_', ' ')}
              </h3>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Reporting format: Standardized GAAP • Currency: USD ({timeframe})
              </div>
            </div>
          </div>

          <span className="ios-badge-capsule">
            {periods.length} Periods Reported
          </span>
        </div>

        <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
          {metrics.length === 0 ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No statement data available for this timeframe.
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`${statementType}-${timeframe}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
              >
                <table className="styled-data-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: '240px', position: 'sticky', left: 0, backgroundColor: 'rgba(248, 250, 252, 0.95)', backdropFilter: 'blur(8px)', zIndex: 10 }}>
                        Financial Metric
                      </th>
                      {periods.map((p) => (
                        <th key={p} style={{ textAlign: 'right', minWidth: '130px' }}>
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
                        {periods.map((p) => {
                          const val = m.values?.[p];
                          return (
                            <td key={p} style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                              {val !== null && val !== undefined ? formatLargeNumber(val) : '—'}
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
          <div className="liquid-glass-specular" />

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
