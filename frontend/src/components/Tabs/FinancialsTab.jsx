import React, { useState } from 'react';
import { DollarSign, FileText, Calendar, CheckCircle2, TrendingUp, TrendingDown } from 'lucide-react';
import { formatCurrency, formatLargeNumber, formatPercent } from '../../utils/formatters';

export default function FinancialsTab({ financials, loading }) {
  const [statementType, setStatementType] = useState('income_statement'); // 'income_statement', 'balance_sheet', 'cash_flow'
  const [timeframe, setTimeframe] = useState('quarterly'); // 'quarterly' or 'annual'

  if (!financials && loading) {
    return (
      <div className="tab-content-panel">
        <div className="spinner-container">
          <div>Loading financial statements...</div>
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
      {/* Statement Controls */}
      <div className="stats-card" style={{ padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          {/* Statement Type Selector */}
          <div className="timeframe-button-group">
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

          {/* Timeframe Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>Periodicity:</span>
            <div className="timeframe-button-group">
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

      {/* Financial Statement Table */}
      <div className="stats-card" style={{ padding: '0', overflow: 'hidden' }}>
        <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-light)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <FileText size={18} color="var(--primary)" />
          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)', textTransform: 'capitalize' }}>
            {statementType.replace('_', ' ')} ({timeframe})
          </h3>
        </div>

        <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
          {metrics.length === 0 ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              No statement data available for this timeframe.
            </div>
          ) : (
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '240px', position: 'sticky', left: 0, backgroundColor: '#f8fafc', zIndex: 10 }}>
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
                {metrics.map((m) => (
                  <tr key={m.name}>
                    <td style={{ fontWeight: 600, fontSize: '0.82rem', position: 'sticky', left: 0, backgroundColor: '#ffffff', borderRight: '1px solid var(--border-subtle)', color: 'var(--text-main)' }}>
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
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Quarterly Earnings History & Surprises */}
      {earningsHistory && earningsHistory.length > 0 && (
        <div className="stats-card">
          <div className="card-title">
            <Calendar size={18} color="var(--primary)" />
            Earnings History & EPS Surprises
          </div>

          <div className="data-table-container">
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
                    <tr key={i}>
                      <td style={{ fontWeight: 600 }}>
                        {eh.index || eh.quarter || eh.period || `Q${i + 1}`}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>
                        {eh.epsEstimate !== undefined ? `$${Number(eh.epsEstimate).toFixed(2)}` : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                        {eh.epsActual !== undefined ? `$${Number(eh.epsActual).toFixed(2)}` : '—'}
                      </td>
                      <td>
                        {surprise !== null && surprise !== undefined ? (
                          <span className={`badge-pill ${isBeat ? 'badge-tier' : ''}`} style={{ color: isBeat ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                            {formatPercent(surprise * 100)} {isBeat ? 'Beat' : 'Miss'}
                          </span>
                        ) : '—'}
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
  );
}
