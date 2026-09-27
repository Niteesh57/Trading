import React, { useState } from 'react';
import {
  Calendar,
  Filter,
  Layers,
  Info,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  BarChart2,
  Table,
  Sparkles
} from 'lucide-react';
import { formatCurrency, formatPercent, formatVolume } from '../../utils/formatters';
import OptionsGraphs from './OptionsGraphs';
import OptionGeminiButton from '../Agent/OptionGeminiButton';
import OptionsAgentModal from '../Agent/OptionsAgentModal';

export default function OptionsTab({
  symbol = 'NVDA',
  optionsData,
  currentPrice,
  onSelectExpiration,
  loading,
}) {
  const [activeViewMode, setActiveViewMode] = useState('graphs'); // 'graphs', 'table', 'both'
  const [optionTypeView, setOptionTypeView] = useState('both'); // 'both', 'calls', 'puts'
  const [strikeFilter, setStrikeFilter] = useState('near'); // 'all', 'near', 'itm', 'otm'

  // Gemini Agent Modal state
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [selectedContractForAgent, setSelectedContractForAgent] = useState(null);

  const handleOpenAgent = (contract, type, strike) => {
    if (!contract && !strike) return;
    const fullContract = {
      ...(contract || {}),
      strike: strike || contract?.strike,
      optionType: type || contract?.optionType || 'put',
      expiration: selected_expiration,
    };
    setSelectedContractForAgent(fullContract);
    setAgentModalOpen(true);
  };

  if (!optionsData && loading) {
    return (
      <div className="tab-content-panel">
        <div className="spinner-container">
          <div>Loading option chains...</div>
        </div>
      </div>
    );
  }

  if (!optionsData || !optionsData.has_options) {
    return (
      <div className="tab-content-panel">
        <div className="stats-card" style={{ textAlign: 'center', padding: '3rem' }}>
          <Info size={32} color="var(--text-muted)" style={{ margin: '0 auto 0.75rem' }} />
          <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            No Options Available
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            This ticker symbol does not currently trade listed options on US exchanges.
          </p>
        </div>
      </div>
    );
  }

  const {
    expirations = [],
    selected_expiration,
    calls = [],
    puts = [],
    summary = {},
  } = optionsData;

  // Filter strikes
  const filterContracts = (contracts, isCall) => {
    if (!contracts) return [];
    return contracts.filter((c) => {
      const strike = c.strike;
      if (!strike) return false;

      if (strikeFilter === 'near' && currentPrice) {
        const diffRatio = Math.abs(strike - currentPrice) / currentPrice;
        return diffRatio <= 0.15; // within 15% of spot price
      }
      if (strikeFilter === 'itm') {
        return isCall ? strike < currentPrice : strike > currentPrice;
      }
      if (strikeFilter === 'otm') {
        return isCall ? strike >= currentPrice : strike <= currentPrice;
      }
      return true;
    });
  };

  const filteredCalls = filterContracts(calls, true);
  const filteredPuts = filterContracts(puts, false);

  // Group by strike for side-by-side view
  const strikesMap = new Map();
  filteredCalls.forEach((c) => {
    if (!strikesMap.has(c.strike)) strikesMap.set(c.strike, { strike: c.strike });
    strikesMap.get(c.strike).call = c;
  });
  filteredPuts.forEach((p) => {
    if (!strikesMap.has(p.strike)) strikesMap.set(p.strike, { strike: p.strike });
    strikesMap.get(p.strike).put = p;
  });

  const sortedStrikes = Array.from(strikesMap.values()).sort((a, b) => a.strike - b.strike);

  // Calculate DTE
  const getDTE = (expDateStr) => {
    if (!expDateStr) return '';
    const exp = new Date(expDateStr);
    const now = new Date();
    const diff = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));
    return diff > 0 ? `${diff}d` : 'Expired';
  };

  const pcr = summary.put_call_volume_ratio;

  return (
    <div className="tab-content-panel">
      {/* 1. Options Summary & Master Controls Strip */}
      <div className="stats-card" style={{ padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          {/* Expiration Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--primary)', fontWeight: 600, fontSize: '0.85rem' }}>
              <Calendar size={16} />
              <span>Expiration Date:</span>
            </div>
            <select
              className="watchlist-select"
              style={{ width: 'auto', minWidth: '180px', fontWeight: 600 }}
              value={selected_expiration || ''}
              onChange={(e) => onSelectExpiration(e.target.value)}
            >
              {expirations.map((exp) => (
                <option key={exp} value={exp}>
                  {exp} ({getDTE(exp)})
                </option>
              ))}
            </select>
          </div>

          {/* Volume & Sentiment Metrics */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1.5rem' }}>
            <div>
              <span className="quick-stat-label">Call Volume</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', fontWeight: 600, color: 'var(--gain-text)' }}>
                {formatVolume(summary.total_call_volume)}
              </div>
            </div>

            <div>
              <span className="quick-stat-label">Put Volume</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', fontWeight: 600, color: 'var(--loss-text)' }}>
                {formatVolume(summary.total_put_volume)}
              </div>
            </div>

            <div>
              <span className="quick-stat-label">P/C Volume Ratio</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {pcr !== null ? pcr : '—'}
                {pcr !== null && (
                  <span style={{ fontSize: '0.7rem', color: pcr < 0.7 ? 'var(--gain-text)' : pcr > 1.0 ? 'var(--loss-text)' : 'var(--text-muted)', marginLeft: '6px' }}>
                    {pcr < 0.7 ? 'Bullish' : pcr > 1.0 ? 'Bearish' : 'Neutral'}
                  </span>
                )}
              </div>
            </div>

            <div>
              <span className="quick-stat-label">Call / Put Open Interest</span>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {formatVolume(summary.total_call_open_interest)} / {formatVolume(summary.total_put_open_interest)}
              </div>
            </div>
          </div>
        </div>

        {/* Gemini AI Agent Feature Strip */}
        <div style={{ marginTop: '0.85rem', padding: '0.6rem 0.9rem', borderRadius: '8px', background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.06) 0%, rgba(168, 85, 247, 0.08) 100%)', border: '1px solid rgba(168, 85, 247, 0.25)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ width: '24px', height: '24px', borderRadius: '6px', background: 'linear-gradient(135deg, #4f46e5 0%, #a855f7 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sparkles size={13} color="#ffffff" />
            </div>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
              Gemini GenAI Options Agent Enabled:
            </span>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              Click any purple <strong>AI</strong> badge on Call & Put strikes to evaluate Can Buy, Risk Score, Green vs. Red areas, and Capital Plan.
            </span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#7c3aed', fontWeight: 700, background: '#f5f3ff', padding: '2px 8px', borderRadius: '4px', border: '1px solid #ddd6fe' }}>
            Powered by Google Gemini GenAI
          </span>
        </div>

        {/* Mode Switcher: Graphs vs Table vs Both */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginTop: '0.85rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>Options View:</span>
            <div className="timeframe-button-group">
              <button
                className={`timeframe-btn ${activeViewMode === 'graphs' ? 'active' : ''}`}
                onClick={() => setActiveViewMode('graphs')}
              >
                <BarChart2 size={13} style={{ marginRight: '4px' }} />
                Visual Graphs & Payoff
              </button>
              <button
                className={`timeframe-btn ${activeViewMode === 'table' ? 'active' : ''}`}
                onClick={() => setActiveViewMode('table')}
              >
                <Table size={13} style={{ marginRight: '4px' }} />
                Chain Data Table
              </button>
              <button
                className={`timeframe-btn ${activeViewMode === 'both' ? 'active' : ''}`}
                onClick={() => setActiveViewMode('both')}
              >
                <Layers size={13} style={{ marginRight: '4px' }} />
                Both Views
              </button>
            </div>
          </div>

          {(activeViewMode === 'table' || activeViewMode === 'both') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>Strike Range:</span>
              <div className="timeframe-button-group">
                <button
                  className={`timeframe-btn ${strikeFilter === 'near' ? 'active' : ''}`}
                  onClick={() => setStrikeFilter('near')}
                >
                  Near Money (±15%)
                </button>
                <button
                  className={`timeframe-btn ${strikeFilter === 'itm' ? 'active' : ''}`}
                  onClick={() => setStrikeFilter('itm')}
                >
                  In The Money
                </button>
                <button
                  className={`timeframe-btn ${strikeFilter === 'otm' ? 'active' : ''}`}
                  onClick={() => setStrikeFilter('otm')}
                >
                  Out of The Money
                </button>
                <button
                  className={`timeframe-btn ${strikeFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setStrikeFilter('all')}
                >
                  All Strikes
                </button>
              </div>
            </div>
          )}
        </div>

        {/* View & Strike Controls (Only for Table Mode) */}
        {(activeViewMode === 'table' || activeViewMode === 'both') && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-subtle)' }}>
            <div className="timeframe-button-group">
              <button
                className={`timeframe-btn ${optionTypeView === 'both' ? 'active' : ''}`}
                onClick={() => setOptionTypeView('both')}
              >
                Side-by-Side (Calls & Puts)
              </button>
              <button
                className={`timeframe-btn ${optionTypeView === 'calls' ? 'active' : ''}`}
                onClick={() => setOptionTypeView('calls')}
              >
                Calls Only ({filteredCalls.length})
              </button>
              <button
                className={`timeframe-btn ${optionTypeView === 'puts' ? 'active' : ''}`}
                onClick={() => setOptionTypeView('puts')}
              >
                Puts Only ({filteredPuts.length})
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 2. Visual Options Analytics & Payoff Simulator */}
      {(activeViewMode === 'graphs' || activeViewMode === 'both') && (
        <OptionsGraphs
          calls={calls}
          puts={puts}
          currentPrice={currentPrice}
          selectedExpiration={selected_expiration}
          summary={summary}
          onAnalyzeOption={(contract, type, strike) => handleOpenAgent(contract, type, strike)}
        />
      )}

      {/* 3. Options Data Table with Gemini AI Buttons */}
      {(activeViewMode === 'table' || activeViewMode === 'both') && (
        optionTypeView === 'both' ? (
          <div className="data-table-container">
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th colSpan={7} style={{ textAlign: 'center', backgroundColor: '#eff6ff', color: 'var(--primary)', borderRight: '1px solid var(--border-light)' }}>
                    CALL OPTIONS
                  </th>
                  <th style={{ textAlign: 'center', backgroundColor: '#f1f5f9', fontWeight: 700 }}>
                    STRIKE
                  </th>
                  <th colSpan={7} style={{ textAlign: 'center', backgroundColor: '#fef2f2', color: 'var(--loss-text)' }}>
                    PUT OPTIONS
                  </th>
                </tr>
                <tr>
                  {/* Calls */}
                  <th style={{ textAlign: 'center' }}>AI</th>
                  <th>Last</th>
                  <th>Bid / Ask</th>
                  <th>Change %</th>
                  <th>Vol</th>
                  <th>OI</th>
                  <th style={{ borderRight: '1px solid var(--border-light)' }}>IV %</th>
                  {/* Center Strike */}
                  <th style={{ textAlign: 'center', backgroundColor: '#f8fafc' }}>Price</th>
                  {/* Puts */}
                  <th style={{ textAlign: 'center' }}>AI</th>
                  <th>Last</th>
                  <th>Bid / Ask</th>
                  <th>Change %</th>
                  <th>Vol</th>
                  <th>OI</th>
                  <th>IV %</th>
                </tr>
              </thead>
              <tbody>
                {sortedStrikes.map((row) => {
                  const call = row.call;
                  const put = row.put;
                  const isATM = currentPrice && Math.abs(row.strike - currentPrice) < (currentPrice * 0.01);

                  return (
                    <tr key={row.strike} style={{ backgroundColor: isATM ? '#fefce8' : undefined }}>
                      {/* Call AI Button */}
                      <td style={{ textAlign: 'center', backgroundColor: call?.inTheMoney ? '#f0fdf4' : undefined }}>
                        {call ? (
                          <OptionGeminiButton
                            onClick={() => handleOpenAgent(call, 'call', row.strike)}
                            size="sm"
                            label="AI"
                            title={`Ask Gemini AI: Analyze Call strike $${row.strike}`}
                          />
                        ) : '—'}
                      </td>
                      {/* Call Columns */}
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, backgroundColor: call?.inTheMoney ? '#f0fdf4' : undefined }}>
                        {call ? formatCurrency(call.lastPrice) : '—'}
                      </td>
                      <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', backgroundColor: call?.inTheMoney ? '#f0fdf4' : undefined }}>
                        {call ? `${call.bid ?? '—'} / ${call.ask ?? '—'}` : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: (call?.percentChange || 0) >= 0 ? 'var(--gain-text)' : 'var(--loss-text)', backgroundColor: call?.inTheMoney ? '#f0fdf4' : undefined }}>
                        {call?.percentChange !== undefined ? formatPercent(call.percentChange) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: call?.inTheMoney ? '#f0fdf4' : undefined }}>
                        {call?.volume ? formatVolume(call.volume) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: call?.inTheMoney ? '#f0fdf4' : undefined }}>
                        {call?.openInterest ? formatVolume(call.openInterest) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', borderRight: '1px solid var(--border-light)', backgroundColor: call?.inTheMoney ? '#f0fdf4' : undefined }}>
                        {call?.impliedVolatility ? `${(call.impliedVolatility * 100).toFixed(1)}%` : '—'}
                      </td>

                      {/* Center Strike */}
                      <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.9rem', backgroundColor: '#f8fafc', color: isATM ? 'var(--primary)' : 'var(--text-main)' }}>
                        {formatCurrency(row.strike)}
                      </td>

                      {/* Put AI Button */}
                      <td style={{ textAlign: 'center', backgroundColor: put?.inTheMoney ? '#fef2f2' : undefined }}>
                        {put ? (
                          <OptionGeminiButton
                            onClick={() => handleOpenAgent(put, 'put', row.strike)}
                            size="sm"
                            label="AI"
                            title={`Ask Gemini AI: Analyze Put strike $${row.strike}`}
                          />
                        ) : '—'}
                      </td>
                      {/* Put Columns */}
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, backgroundColor: put?.inTheMoney ? '#fef2f2' : undefined }}>
                        {put ? formatCurrency(put.lastPrice) : '—'}
                      </td>
                      <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', backgroundColor: put?.inTheMoney ? '#fef2f2' : undefined }}>
                        {put ? `${put.bid ?? '—'} / ${put.ask ?? '—'}` : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: (put?.percentChange || 0) >= 0 ? 'var(--gain-text)' : 'var(--loss-text)', backgroundColor: put?.inTheMoney ? '#fef2f2' : undefined }}>
                        {put?.percentChange !== undefined ? formatPercent(put.percentChange) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: put?.inTheMoney ? '#fef2f2' : undefined }}>
                        {put?.volume ? formatVolume(put.volume) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: put?.inTheMoney ? '#fef2f2' : undefined }}>
                        {put?.openInterest ? formatVolume(put.openInterest) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: put?.inTheMoney ? '#fef2f2' : undefined }}>
                        {put?.impliedVolatility ? `${(put.impliedVolatility * 100).toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Single Type View (Calls or Puts) */
          <div className="data-table-container">
            <table className="styled-data-table">
              <thead>
                <tr>
                  <th style={{ textAlign: 'center' }}>Gemini AI</th>
                  <th>Contract Symbol</th>
                  <th>Strike</th>
                  <th>Last Price</th>
                  <th>Bid</th>
                  <th>Ask</th>
                  <th>Change</th>
                  <th>% Change</th>
                  <th>Volume</th>
                  <th>Open Interest</th>
                  <th>Implied Volatility</th>
                  <th>Moneyness</th>
                </tr>
              </thead>
              <tbody>
                {(optionTypeView === 'calls' ? filteredCalls : filteredPuts).map((c) => {
                  const isITM = c.inTheMoney;
                  return (
                    <tr key={c.contractSymbol} className={isITM ? 'itm-row' : ''}>
                      <td style={{ textAlign: 'center' }}>
                        <OptionGeminiButton
                          onClick={() => handleOpenAgent(c, optionTypeView === 'calls' ? 'call' : 'put', c.strike)}
                          size="sm"
                          label="AI Analyze"
                        />
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--primary)' }}>
                        {c.contractSymbol}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {formatCurrency(c.strike)}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                        {formatCurrency(c.lastPrice)}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                        {c.bid !== null ? formatCurrency(c.bid) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                        {c.ask !== null ? formatCurrency(c.ask) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: (c.change || 0) >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                        {c.change !== null ? `${c.change > 0 ? '+' : ''}${c.change.toFixed(2)}` : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: (c.percentChange || 0) >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                        {c.percentChange !== null ? formatPercent(c.percentChange) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                        {c.volume ? formatVolume(c.volume) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                        {c.openInterest ? formatVolume(c.openInterest) : '—'}
                      </td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>
                        {c.impliedVolatility ? `${(c.impliedVolatility * 100).toFixed(1)}%` : '—'}
                      </td>
                      <td>
                        <span className={`badge-pill ${isITM ? 'badge-tier' : ''}`}>
                          {isITM ? 'ITM' : 'OTM'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* 4. Gemini AI Options Intelligence Modal */}
      <OptionsAgentModal
        isOpen={agentModalOpen}
        onClose={() => setAgentModalOpen(false)}
        symbol={symbol || optionsData?.symbol || 'NVDA'}
        contract={selectedContractForAgent}
        currentPrice={currentPrice}
      />
    </div>
  );
}
