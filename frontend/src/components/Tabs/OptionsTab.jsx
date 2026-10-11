import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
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
  Sparkles,
  Activity,
  ShieldCheck,
} from 'lucide-react';
import { formatCurrency, formatPercent, formatVolume } from '../../utils/formatters';
const OptionsGraphs = lazy(() => import('./OptionsGraphs'));
import OptionGeminiButton from '../Agent/OptionGeminiButton';
import OptionsAgentModal from '../Agent/OptionsAgentModal';
import { GlassDropdown } from '../ui_layouts/GlassDropdown';
import { IosGlassIcon } from '../ui_layouts/IosGlassIcon';
import { TableSkeleton, GlassSkeleton } from '../ui_layouts/GlassSkeleton';

export default function OptionsTab({
  symbol = 'NVDA',
  optionsData,
  currentPrice,
  onSelectExpiration,
  loading,
}) {
  const [activeViewMode, setActiveViewMode] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_options_viewmode') || 'graphs';
    } catch (e) {
      return 'graphs';
    }
  });
  const [optionTypeView, setOptionTypeView] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_options_typeview') || 'both';
    } catch (e) {
      return 'both';
    }
  });
  const [strikeFilter, setStrikeFilter] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_options_strikefilter') || 'near';
    } catch (e) {
      return 'near';
    }
  });

  // Sync options settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('quantpulse_options_viewmode', activeViewMode);
      localStorage.setItem('quantpulse_options_typeview', optionTypeView);
      localStorage.setItem('quantpulse_options_strikefilter', strikeFilter);
    } catch (e) {}
  }, [activeViewMode, optionTypeView, strikeFilter]);

  // Gemini Agent Modal state
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [selectedContractForAgent, setSelectedContractForAgent] = useState(null);

  const expirations = optionsData?.expirations || [];
  const selected_expiration = optionsData?.selected_expiration;
  const calls = optionsData?.calls || [];
  const puts = optionsData?.puts || [];
  const summary = optionsData?.summary || {};

  // Calculate DTE with accurate UTC calendar days
  const getDTE = (expDateStr) => {
    if (!expDateStr) return '';
    const expParts = expDateStr.split('-');
    if (expParts.length !== 3) return '';
    const expDate = new Date(Date.UTC(+expParts[0], +expParts[1] - 1, +expParts[2], 21, 0, 0)); // 4pm ET expiration
    const now = new Date();
    const diffDays = Math.ceil((expDate - now) / (1000 * 60 * 60 * 24));
    if (diffDays > 0) return `${diffDays}d`;
    if (diffDays === 0) return '0DTE';
    return 'Expired';
  };

  // Format expiration options for custom GlassDropdown - STRICTLY EXCLUDE EXPIRED DATES
  const expirationDropdownOptions = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    
    return expirations
      .map((exp) => {
        const dte = getDTE(exp);
        return {
          value: exp,
          label: `${exp} (${dte})`,
          badge: dte,
          isExpired: dte === 'Expired' || exp < todayStr,
        };
      })
      .filter((item) => !item.isExpired);
  }, [expirations]);

  // Safeguard: Automatically advance away from expired expiration if selected
  useEffect(() => {
    if (expirationDropdownOptions.length > 0 && selected_expiration && onSelectExpiration) {
      const isSelectedValid = expirationDropdownOptions.some((opt) => opt.value === selected_expiration);
      if (!isSelectedValid) {
        onSelectExpiration(expirationDropdownOptions[0].value);
      }
    }
  }, [expirationDropdownOptions, selected_expiration, onSelectExpiration]);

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

  // Derive effective spot price for the option chain (Hook must execute before any early returns)
  // (Ensures ETF proxies like IJR, DIA, IJH, SPY use their true ETF spot price rather than the parent index price)
  const effectiveSpotPrice = useMemo(() => {
    if (optionsData?.underlying_price && typeof optionsData.underlying_price === 'number' && optionsData.underlying_price > 0) {
      return optionsData.underlying_price;
    }
    const allStrikes = [...calls, ...puts].map((c) => c.strike).filter((s) => typeof s === 'number');
    if (allStrikes.length > 0) {
      const minStrike = Math.min(...allStrikes);
      const maxStrike = Math.max(...allStrikes);
      // If currentPrice is out of scale with strikes (e.g. index 1683 vs ETF strikes 135-156)
      if (currentPrice && (currentPrice > maxStrike * 1.8 || currentPrice < minStrike * 0.5)) {
        const sorted = [...allStrikes].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)];
      }
    }
    return currentPrice || 100;
  }, [optionsData, currentPrice, calls, puts]);

  if (loading || !optionsData) {
    return (
      <div className="tab-content-panel" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {/* Controls strip skeleton */}
        <div className="glass-panel-elevated" style={{ padding: '1.15rem 1.4rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <GlassSkeleton width="38px" height="38px" borderRadius="12px" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <GlassSkeleton width="90px" height="12px" borderRadius="4px" />
              <GlassSkeleton width="160px" height="30px" borderRadius="8px" />
            </div>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <GlassSkeleton width="110px" height="34px" borderRadius="10px" />
            <GlassSkeleton width="130px" height="34px" borderRadius="10px" />
          </div>
        </div>

        {/* Options Table Skeleton */}
        <TableSkeleton rows={8} cols={7} />
      </div>
    );
  }

  if (!optionsData || !optionsData.has_options) {
    return (
      <div className="tab-content-panel">
        <div className="glass-panel-elevated" style={{ textAlign: 'center', padding: '3.5rem 2rem' }}>
          <IosGlassIcon icon={Info} variant="slate" size={48} style={{ margin: '0 auto 1rem' }} />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            No Listed Options Available
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', maxWidth: '420px', margin: '0 auto' }}>
            {symbol} does not currently trade standardized equity options on US exchanges.
          </p>
        </div>
      </div>
    );
  }

  // Filter strikes
  const filterContracts = (contracts, isCall) => {
    if (!contracts) return [];
    const filtered = contracts.filter((c) => {
      const strike = c.strike;
      if (!strike) return false;

      if (strikeFilter === 'near' && effectiveSpotPrice) {
        const diffRatio = Math.abs(strike - effectiveSpotPrice) / effectiveSpotPrice;
        return diffRatio <= 0.20; // within 20% of spot price
      }
      if (strikeFilter === 'itm') {
        return isCall ? strike < effectiveSpotPrice : strike > effectiveSpotPrice;
      }
      if (strikeFilter === 'otm') {
        return isCall ? strike >= effectiveSpotPrice : strike <= effectiveSpotPrice;
      }
      return true;
    });

    // Safeguard: if filter yielded 0 contracts, return all contracts so table is never empty!
    if (filtered.length === 0 && contracts.length > 0) {
      return contracts;
    }
    return filtered;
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

  const pcr = summary.put_call_volume_ratio;

  return (
    <div className="tab-content-panel">
      {/* 1. Options Summary & Master Controls Strip with Liquid Glass & iOS Icons */}
      <div className="glass-panel-elevated" style={{ padding: '1.25rem 1.4rem', marginBottom: '1.25rem', overflow: 'visible', position: 'relative', zIndex: 60 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1.25rem', position: 'relative', zIndex: 70 }}>
          {/* Expiration Selector with Apple iOS Glass Icon & GlassDropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', position: 'relative', zIndex: 100 }}>
            <IosGlassIcon icon={Calendar} variant="blue" size={38} />
            <div style={{ position: 'relative', zIndex: 100 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '3px' }}>
                Expiration Date
              </div>
              <GlassDropdown
                options={expirationDropdownOptions}
                value={selected_expiration}
                onChange={(val) => onSelectExpiration(val)}
                minWidth="210px"
                searchable={true}
                placeholder="Select Expiration"
              />
            </div>
          </div>

          {/* Volume & Sentiment Metrics Tiles */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
            {/* Call Volume */}
            <div className="glass-metric-tile">
              <IosGlassIcon icon={TrendingUp} variant="green" size={32} />
              <div>
                <span className="quick-stat-label">Call Volume</span>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.92rem', fontWeight: 700, color: 'var(--gain-text)' }}>
                  {formatVolume(summary.total_call_volume)}
                </div>
              </div>
            </div>

            {/* Put Volume */}
            <div className="glass-metric-tile">
              <IosGlassIcon icon={TrendingDown} variant="red" size={32} />
              <div>
                <span className="quick-stat-label">Put Volume</span>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.92rem', fontWeight: 700, color: 'var(--loss-text)' }}>
                  {formatVolume(summary.total_put_volume)}
                </div>
              </div>
            </div>

            {/* P/C Ratio */}
            <div className="glass-metric-tile">
              <IosGlassIcon icon={Activity} variant={pcr < 0.7 ? 'green' : pcr > 1.0 ? 'red' : 'blue'} size={32} />
              <div>
                <span className="quick-stat-label">P/C Volume Ratio</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {pcr !== null ? pcr : '—'}
                  </span>
                  {pcr !== null && (
                    <span className={`ios-mini-sentiment-tag ${pcr < 0.7 ? 'bullish' : pcr > 1.0 ? 'bearish' : 'neutral'}`}>
                      {pcr < 0.7 ? 'Bullish' : pcr > 1.0 ? 'Bearish' : 'Neutral'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Open Interest */}
            <div className="glass-metric-tile">
              <IosGlassIcon icon={Layers} variant="purple" size={32} />
              <div>
                <span className="quick-stat-label">Calls / Puts Open Int.</span>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {formatVolume(summary.total_call_open_interest)} / {formatVolume(summary.total_put_open_interest)}
                </div>
              </div>
            </div>
          </div>
        </div>



        {/* Mode Switcher: Graphs vs Table vs Both */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid rgba(226, 232, 240, 0.8)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Options View:</span>
            <div className="timeframe-button-group glass-segmented-control">
              <button
                className={`timeframe-btn ${activeViewMode === 'graphs' ? 'active' : ''}`}
                onClick={() => setActiveViewMode('graphs')}
              >
                <BarChart2 size={14} style={{ marginRight: '5px' }} />
                Visual Graphs & Payoff
              </button>
              <button
                className={`timeframe-btn ${activeViewMode === 'table' ? 'active' : ''}`}
                onClick={() => setActiveViewMode('table')}
              >
                <Table size={14} style={{ marginRight: '5px' }} />
                Chain Data Table
              </button>
              <button
                className={`timeframe-btn ${activeViewMode === 'both' ? 'active' : ''}`}
                onClick={() => setActiveViewMode('both')}
              >
                <Layers size={14} style={{ marginRight: '5px' }} />
                Both Views
              </button>
            </div>
          </div>

          {(activeViewMode === 'table' || activeViewMode === 'both') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Strike Range:</span>
              <div className="timeframe-button-group glass-segmented-control">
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
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid rgba(226, 232, 240, 0.6)' }}>
            <div className="timeframe-button-group glass-segmented-control">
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
        <Suspense fallback={<div className="glass-panel" style={{ padding: '32px', textAlign: 'center', opacity: 0.6, fontSize: '0.85rem' }}>Loading Options Analytics & Graphs…</div>}>
          <OptionsGraphs
            calls={calls}
            puts={puts}
            currentPrice={effectiveSpotPrice}
            selectedExpiration={selected_expiration}
            summary={summary}
            onAnalyzeOption={(contract, type, strike) => handleOpenAgent(contract, type, strike)}
          />
        </Suspense>
      )}

      {/* 3. Options Data Table with Gemini AI Buttons */}
      {(activeViewMode === 'table' || activeViewMode === 'both') && (
        optionTypeView === 'both' ? (
          <div className="glass-panel-elevated" style={{ padding: '0', overflow: 'hidden' }}>
            <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
              <table className="styled-data-table">
                <thead>
                  <tr>
                    <th colSpan={7} style={{ textAlign: 'center', backgroundColor: 'rgba(239, 246, 255, 0.9)', color: 'var(--primary)', borderRight: '1px solid var(--border-light)', fontWeight: 700 }}>
                      CALL OPTIONS
                    </th>
                    <th style={{ textAlign: 'center', backgroundColor: 'rgba(241, 245, 249, 0.95)', fontWeight: 800 }}>
                      STRIKE
                    </th>
                    <th colSpan={7} style={{ textAlign: 'center', backgroundColor: 'rgba(254, 242, 242, 0.9)', color: 'var(--loss-text)', fontWeight: 700 }}>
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
                    <th style={{ textAlign: 'center', backgroundColor: 'rgba(248, 250, 252, 0.95)' }}>Price</th>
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
                  {sortedStrikes.length === 0 ? (
                    <tr>
                      <td colSpan={15} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
                        No option contracts found for the current strike filter. Switch to <strong>All Strikes</strong> to view the full chain.
                      </td>
                    </tr>
                  ) : (
                    sortedStrikes.map((row) => {
                      const call = row.call;
                      const put = row.put;
                      const isATM = effectiveSpotPrice && Math.abs(row.strike - effectiveSpotPrice) <= (effectiveSpotPrice * 0.015);

                      return (
                        <tr key={row.strike} style={{ backgroundColor: isATM ? '#fefce8' : undefined }}>
                        {/* Call AI Button */}
                        <td style={{ textAlign: 'center', backgroundColor: call?.inTheMoney ? 'rgba(240, 253, 244, 0.6)' : undefined }}>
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
                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, backgroundColor: call?.inTheMoney ? 'rgba(240, 253, 244, 0.6)' : undefined }}>
                          {call ? formatCurrency(call.lastPrice) : '—'}
                        </td>
                        <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', backgroundColor: call?.inTheMoney ? 'rgba(240, 253, 244, 0.6)' : undefined }}>
                          {call ? `${call.bid ?? '—'} / ${call.ask ?? '—'}` : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: (call?.percentChange || 0) >= 0 ? 'var(--gain-text)' : 'var(--loss-text)', backgroundColor: call?.inTheMoney ? 'rgba(240, 253, 244, 0.6)' : undefined }}>
                          {call?.percentChange !== undefined ? formatPercent(call.percentChange) : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: call?.inTheMoney ? 'rgba(240, 253, 244, 0.6)' : undefined }}>
                          {call?.volume ? formatVolume(call.volume) : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: call?.inTheMoney ? 'rgba(240, 253, 244, 0.6)' : undefined }}>
                          {call?.openInterest ? formatVolume(call.openInterest) : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', borderRight: '1px solid var(--border-light)', backgroundColor: call?.inTheMoney ? 'rgba(240, 253, 244, 0.6)' : undefined }}>
                          {call?.impliedVolatility ? `${(call.impliedVolatility * 100).toFixed(1)}%` : '—'}
                        </td>

                        {/* Center Strike */}
                        <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.9rem', backgroundColor: 'rgba(248, 250, 252, 0.95)', color: isATM ? 'var(--primary)' : 'var(--text-main)' }}>
                          {formatCurrency(row.strike)}
                        </td>

                        {/* Put AI Button */}
                        <td style={{ textAlign: 'center', backgroundColor: put?.inTheMoney ? 'rgba(254, 242, 242, 0.6)' : undefined }}>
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
                        <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, backgroundColor: put?.inTheMoney ? 'rgba(254, 242, 242, 0.6)' : undefined }}>
                          {put ? formatCurrency(put.lastPrice) : '—'}
                        </td>
                        <td style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', backgroundColor: put?.inTheMoney ? 'rgba(254, 242, 242, 0.6)' : undefined }}>
                          {put ? `${put.bid ?? '—'} / ${put.ask ?? '—'}` : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: (put?.percentChange || 0) >= 0 ? 'var(--gain-text)' : 'var(--loss-text)', backgroundColor: put?.inTheMoney ? 'rgba(254, 242, 242, 0.6)' : undefined }}>
                          {put?.percentChange !== undefined ? formatPercent(put.percentChange) : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: put?.inTheMoney ? 'rgba(254, 242, 242, 0.6)' : undefined }}>
                          {put?.volume ? formatVolume(put.volume) : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: put?.inTheMoney ? 'rgba(254, 242, 242, 0.6)' : undefined }}>
                          {put?.openInterest ? formatVolume(put.openInterest) : '—'}
                        </td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', backgroundColor: put?.inTheMoney ? 'rgba(254, 242, 242, 0.6)' : undefined }}>
                          {put?.impliedVolatility ? `${(put.impliedVolatility * 100).toFixed(1)}%` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Single Type View (Calls or Puts) */
          <div className="glass-panel-elevated" style={{ padding: '0', overflow: 'hidden' }}>
            <div className="data-table-container" style={{ border: 'none', borderRadius: '0' }}>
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
          </div>
        )
      )}

      {/* 4. Gemini AI Options Intelligence Modal */}
      <OptionsAgentModal
        isOpen={agentModalOpen}
        onClose={() => setAgentModalOpen(false)}
        symbol={symbol || optionsData?.symbol || 'NVDA'}
        contract={selectedContractForAgent}
        currentPrice={effectiveSpotPrice}
      />
    </div>
  );
}
