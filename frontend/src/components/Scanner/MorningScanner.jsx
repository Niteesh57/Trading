import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Flame,
  Zap,
  TrendingUp,
  TrendingDown,
  BarChart2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Compass,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Layers,
  LayoutGrid,
  List,
  Sparkles,
  Target,
  X
} from 'lucide-react';
import { getMorningScanner } from '../../services/api';
import { formatCurrency, formatLargeNumber, formatPercent } from '../../utils/formatters';
import { GlassSkeleton } from '../ui_layouts/GlassSkeleton';
import { GlassDropdown } from '../ui_layouts/GlassDropdown';

const SORT_OPTIONS = [
  { value: 'score', label: 'Sort: Momentum Score' },
  { value: 'gap', label: 'Sort: Session Gap %' },
  { value: 'rvol', label: 'Sort: Relative Volume' },
  { value: 'change', label: 'Sort: Price Change %' },
];

export default function MorningScanner({ onSelectStock }) {
  const [scannerData, setScannerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all', 'rvol', 'orb', 'gappers', 'vwap'
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('score'); // 'score', 'gap', 'rvol', 'change'

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await getMorningScanner({ limit: 45, refresh: isRefresh });
      setScannerData(res);
    } catch (err) {
      console.error('Failed to load morning scanner:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
    // Auto-refresh every 60 seconds
    const interval = setInterval(() => {
      loadData(true);
    }, 60000);
    return () => clearInterval(interval);
  }, [loadData]);

  const rawStocks = scannerData?.stocks || [];
  const summary = scannerData?.summary || {};

  // Filtering
  const filteredStocks = useMemo(() => {
    return rawStocks.filter((stock) => {
      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSym = stock.symbol.toLowerCase().includes(q);
        const matchesName = (stock.name || '').toLowerCase().includes(q);
        const matchesSector = (stock.sector || '').toLowerCase().includes(q);
        if (!matchesSym && !matchesName && !matchesSector) return false;
      }

      // Category filter
      if (activeFilter === 'rvol') {
        return (stock.rvol || 0) >= 1.4;
      }
      if (activeFilter === 'orb') {
        return stock.orb_status === 'BULLISH BREAKOUT';
      }
      if (activeFilter === 'gappers') {
        return Math.abs(stock.gap_pct || 0) >= 1.5;
      }
      if (activeFilter === 'vwap') {
        return stock.is_above_vwap;
      }
      return true;
    });
  }, [rawStocks, searchQuery, activeFilter]);

  // Sorting
  const sortedStocks = useMemo(() => {
    return [...filteredStocks].sort((a, b) => {
      if (sortBy === 'gap') return Math.abs(b.gap_pct || 0) - Math.abs(a.gap_pct || 0);
      if (sortBy === 'rvol') return (b.rvol || 0) - (a.rvol || 0);
      if (sortBy === 'change') return (b.price_change_pct || 0) - (a.price_change_pct || 0);
      return (b.momentum_score || 0) - (a.momentum_score || 0);
    });
  }, [filteredStocks, sortBy]);

  // Score Badge Color Helper
  const getScoreTheme = (score) => {
    if (score >= 8.5) return { bg: 'rgba(16, 185, 129, 0.15)', text: 'var(--gain-text)', border: 'rgba(16, 185, 129, 0.3)' };
    if (score >= 7.0) return { bg: 'rgba(37, 99, 235, 0.15)', text: 'var(--primary)', border: 'rgba(37, 99, 235, 0.3)' };
    if (score >= 5.0) return { bg: 'rgba(217, 119, 6, 0.15)', text: '#d97706', border: 'rgba(217, 119, 6, 0.3)' };
    return { bg: 'rgba(239, 68, 68, 0.15)', text: 'var(--loss-text)', border: 'rgba(239, 68, 68, 0.3)' };
  };

  return (
    <div className="scanner-container" style={{ padding: '0 0 3rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* ── 1. Header Banner with Live Market Status ── */}
      <div
        className="scanner-header-card glass-panel-elevated"
        style={{
          padding: '1.5rem 1.85rem',
          borderRadius: '18px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1.25rem',
          background: 'linear-gradient(135deg, rgba(255,255,255,0.75) 0%, rgba(240,249,255,0.65) 100%)',
          border: '1px solid rgba(226, 232, 240, 0.85)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.03)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '11px',
              background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.3)',
              flexShrink: 0,
            }}
          >
            <Flame size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.02em' }}>
              Morning Intraday Momentum Scanner
            </h1>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0' }}>
              Real-time 1-minute algorithmic focus list scanning Gap %, Unusual Relative Volume (RVOL), VWAP position & ORB Breakouts.
            </p>
          </div>
        </div>

        {/* Live Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {summary.spy_benchmark_change_pct !== undefined && (
            <div
              style={{
                padding: '6px 12px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.75)',
                border: '1px solid rgba(226, 232, 240, 0.75)',
                fontSize: '0.78rem',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>SPY Benchmark:</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: summary.spy_benchmark_change_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                {summary.spy_benchmark_change_pct >= 0 ? '+' : ''}{summary.spy_benchmark_change_pct}%
              </span>
            </div>
          )}

          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 15px',
              borderRadius: '10px',
              border: '1px solid rgba(226, 232, 240, 0.85)',
              background: 'rgba(255, 255, 255, 0.9)',
              color: 'var(--text-main)',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: refreshing ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Scanning…' : 'Refresh Feed'}</span>
          </button>
        </div>
      </div>

      {/* ── 2. Top 4 KPI Highlight Cards (Balanced Layout & Proper Padding) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
        {/* Card 1: Top Momentum Setup */}
        {(() => {
          const stock = summary.top_breakout || rawStocks[0];
          return (
            <div
              className="stats-card glass-panel-elevated"
              onClick={() => stock && onSelectStock && onSelectStock(stock.symbol)}
              style={{
                padding: '1.15rem 1.35rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.65rem',
                cursor: stock ? 'pointer' : 'default',
                minHeight: '136px',
              }}
            >
              {/* Row 1: Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="quick-stat-label" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Top Momentum Setup
                </span>
                <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '8px', background: 'rgba(16,185,129,0.12)', color: 'var(--gain-text)', fontWeight: 800 }}>
                  RANK #1
                </span>
              </div>

              {/* Row 2: Symbol, Name & Price */}
              {stock ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.2 }}>
                        {stock.symbol}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                        {stock.name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.1 }}>
                        ${stock.current_price?.toFixed(2)}
                      </div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: stock.price_change_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                        {stock.price_change_pct >= 0 ? '+' : ''}{stock.price_change_pct}% Today
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Metrics Footer */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '4px', borderTop: '1px solid rgba(226, 232, 240, 0.45)' }}>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                      Gap: <b style={{ color: stock.gap_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)', fontFamily: 'var(--font-mono)' }}>{stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%</b>
                    </span>
                    <span style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '0.74rem' }}>
                      Score: {stock.momentum_score}/10
                    </span>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Scanning universe…</div>
              )}
            </div>
          );
        })()}

        {/* Card 2: Highest RVOL (Volume Surge) */}
        {(() => {
          const stock = summary.highest_rvol;
          return (
            <div
              className="stats-card glass-panel-elevated"
              onClick={() => stock && onSelectStock && onSelectStock(stock.symbol)}
              style={{
                padding: '1.15rem 1.35rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.65rem',
                cursor: stock ? 'pointer' : 'default',
                minHeight: '136px',
              }}
            >
              {/* Row 1: Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="quick-stat-label" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Highest Relative Volume
                </span>
                <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '8px', background: 'rgba(37,99,235,0.12)', color: 'var(--primary)', fontWeight: 800 }}>
                  VOLUME SURGE
                </span>
              </div>

              {/* Row 2: Symbol, Name & Stat */}
              {stock ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.2 }}>
                        {stock.symbol}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                        {stock.name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, color: 'var(--primary)', lineHeight: 1.1 }}>
                        {stock.rvol}x
                      </div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                        Normal Vol
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Metrics Footer */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '4px', borderTop: '1px solid rgba(226, 232, 240, 0.45)' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.price_change_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                      {stock.price_change_pct >= 0 ? '+' : ''}{stock.price_change_pct}%
                    </span>
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>
                      Vol: {formatLargeNumber(stock.volume)}
                    </span>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Scanning volume…</div>
              )}
            </div>
          );
        })()}

        {/* Card 3: Top Gapper */}
        {(() => {
          const stock = summary.top_gapper;
          return (
            <div
              className="stats-card glass-panel-elevated"
              onClick={() => stock && onSelectStock && onSelectStock(stock.symbol)}
              style={{
                padding: '1.15rem 1.35rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.65rem',
                cursor: stock ? 'pointer' : 'default',
                minHeight: '136px',
              }}
            >
              {/* Row 1: Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="quick-stat-label" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Largest Session Gap
                </span>
                <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '8px', background: 'rgba(245,158,11,0.12)', color: '#d97706', fontWeight: 800 }}>
                  GAP LEADER
                </span>
              </div>

              {/* Row 2: Symbol, Name & Stat */}
              {stock ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.2 }}>
                        {stock.symbol}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                        {stock.name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, color: stock.gap_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)', lineHeight: 1.1 }}>
                        {stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%
                      </div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                        Session Gap
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Metrics Footer */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '4px', borderTop: '1px solid rgba(226, 232, 240, 0.45)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Open: ${stock.open_price}</span>
                    <span style={{ color: 'var(--text-muted)' }}>Prev: ${stock.previous_close}</span>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Calculating gap…</div>
              )}
            </div>
          );
        })()}

        {/* Card 4: Active ORB Breakouts Count */}
        <div
          className="stats-card glass-panel-elevated"
          style={{
            padding: '1.15rem 1.35rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '0.65rem',
            minHeight: '136px',
          }}
        >
          {/* Row 1: Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="quick-stat-label" style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Opening Range Breakouts
            </span>
            <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '8px', background: 'rgba(139,92,246,0.12)', color: '#8b5cf6', fontWeight: 800 }}>
              15M RANGE
            </span>
          </div>

          {/* Row 2: Large Count Stat */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.45rem', fontWeight: 800, color: 'var(--gain-text)', lineHeight: 1.1 }}>
                {summary.active_breakouts_count || 0}
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Breakout Stocks
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.15rem', fontWeight: 800, color: '#8b5cf6', lineHeight: 1.1 }}>
                {scannerData?.total_scanned ? Math.round(((summary.active_breakouts_count || 0) / scannerData.total_scanned) * 100) : 0}%
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Universe Ratio
              </div>
            </div>
          </div>

          {/* Row 3: Metrics Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '4px', borderTop: '1px solid rgba(226, 232, 240, 0.45)', color: 'var(--text-muted)' }}>
            <span>Trading above 15m high</span>
            <span style={{ color: '#8b5cf6', fontWeight: 700 }}>
              {summary.active_breakouts_count || 0} of {scannerData?.total_scanned || 0}
            </span>
          </div>
        </div>
      </div>

      {/* ── 3. Filter Bar, Search, and View Controls (With GlassDropdown) ── */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.9rem',
          padding: '0.65rem 1rem',
          borderRadius: '16px',
          background: 'rgba(255, 255, 255, 0.7)',
          border: '1px solid rgba(226, 232, 240, 0.75)',
        }}
      >
        {/* Filter Chips */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            { id: 'all', label: `All Momentum (${rawStocks.length})`, icon: Flame },
            { id: 'orb', label: `ORB Breakouts (${summary.active_breakouts_count || 0})`, icon: Target },
            { id: 'rvol', label: 'RVOL Surge (>1.4x)', icon: Zap },
            { id: 'gappers', label: 'Gap Leaders (>1.5%)', icon: TrendingUp },
            { id: 'vwap', label: 'Above VWAP', icon: Activity },
          ].map((chip) => {
            const Icon = chip.icon;
            const isActive = activeFilter === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => setActiveFilter(chip.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  border: '1px solid',
                  borderColor: isActive ? 'var(--primary)' : 'rgba(226, 232, 240, 0.7)',
                  background: isActive ? 'var(--primary)' : 'rgba(255, 255, 255, 0.7)',
                  color: isActive ? '#ffffff' : 'var(--text-main)',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <Icon size={13} />
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Search, Custom GlassDropdown & View Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {/* Search Input */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 10px',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.9)',
              border: '1px solid rgba(226, 232, 240, 0.8)',
            }}
          >
            <Search size={14} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search ticker, name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                outline: 'none',
                fontSize: '0.8rem',
                width: '140px',
                color: 'var(--text-main)',
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'flex' }}
              >
                <X size={12} color="var(--text-muted)" />
              </button>
            )}
          </div>

          {/* Custom Sleek GlassDropdown */}
          <GlassDropdown
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={setSortBy}
            minWidth="185px"
          />

          {/* View Mode Switcher */}
          <div
            style={{
              display: 'flex',
              borderRadius: '10px',
              background: 'rgba(226, 232, 240, 0.65)',
              padding: '2px',
            }}
          >
            <button
              onClick={() => setViewMode('cards')}
              style={{
                padding: '5px 8px',
                borderRadius: '8px',
                border: 'none',
                background: viewMode === 'cards' ? '#fff' : 'transparent',
                color: viewMode === 'cards' ? 'var(--primary)' : 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                boxShadow: viewMode === 'cards' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
              }}
              title="Bento Grid View"
            >
              <LayoutGrid size={15} />
            </button>
            <button
              onClick={() => setViewMode('table')}
              style={{
                padding: '5px 8px',
                borderRadius: '8px',
                border: 'none',
                background: viewMode === 'table' ? '#fff' : 'transparent',
                color: viewMode === 'table' ? 'var(--primary)' : 'var(--text-muted)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                boxShadow: viewMode === 'table' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
              }}
              title="Data Table View"
            >
              <List size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* ── 4. Main Body: Cards Grid or Data Table ── */}
      {loading ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '1rem' }}>
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="stats-card" style={{ padding: '1.25rem', height: '180px' }}>
              <GlassSkeleton width="60%" height="20px" borderRadius="6px" style={{ marginBottom: '12px' }} />
              <GlassSkeleton width="40%" height="28px" borderRadius="6px" style={{ marginBottom: '12px' }} />
              <GlassSkeleton width="100%" height="40px" borderRadius="8px" />
            </div>
          ))}
        </div>
      ) : sortedStocks.length === 0 ? (
        <div className="stats-card" style={{ padding: '3rem', textAlign: 'center' }}>
          <AlertTriangle size={32} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>
            No Stocks Match Active Filter
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Try selecting "All Momentum" or clearing your search query.
          </p>
        </div>
      ) : viewMode === 'cards' ? (
        /* Bento Cards View with Structured 4-Module Metrics Grid */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '1.1rem' }}>
          {sortedStocks.map((stock, idx) => {
            const theme = getScoreTheme(stock.momentum_score);
            return (
              <div
                key={stock.symbol}
                className="stats-card glass-panel-elevated"
                onClick={() => onSelectStock && onSelectStock(stock.symbol)}
                style={{
                  padding: '1.25rem 1.35rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.85rem',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'transform 0.18s ease, box-shadow 0.18s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-3px)';
                  e.currentTarget.style.boxShadow = '0 12px 30px rgba(0,0,0,0.08)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '';
                }}
              >
                {/* Top Row: Avatar + Symbol + Score Badge */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        background: 'rgba(255, 255, 255, 0.95)',
                        border: '1px solid rgba(226, 232, 240, 0.8)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      <img
                        src={stock.logo_url}
                        alt={stock.symbol}
                        style={{ width: '26px', height: '26px', objectFit: 'contain' }}
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
                          {stock.symbol}
                        </span>
                        <span style={{ fontSize: '0.66rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(148,163,184,0.15)', color: 'var(--text-muted)', fontWeight: 600 }}>
                          #{idx + 1}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '145px' }}>
                        {stock.name}
                      </div>
                    </div>
                  </div>

                  {/* Momentum Score Pill */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                    <div
                      style={{
                        padding: '3px 9px',
                        borderRadius: '20px',
                        background: theme.bg,
                        border: `1px solid ${theme.border}`,
                        color: theme.text,
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.82rem',
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Sparkles size={11} />
                      <span>{stock.momentum_score}</span>
                      <span style={{ fontSize: '0.65rem', opacity: 0.7 }}>/10</span>
                    </div>
                    <span style={{ fontSize: '0.62rem', color: 'var(--text-subtle)', fontWeight: 700 }}>
                      {stock.category}
                    </span>
                  </div>
                </div>

                {/* Price & Primary Changes */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-main)' }}>
                      ${stock.current_price?.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.92rem',
                        fontWeight: 700,
                        color: stock.price_change_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '2px',
                      }}
                    >
                      {stock.price_change_pct >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                      {stock.price_change_pct >= 0 ? '+' : ''}{stock.price_change_pct}%
                    </span>
                  </div>
                </div>

                {/* Structured 4-Item Mini-Grid (Aligned, Zero Collision) */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: '6px',
                    padding: '8px 10px',
                    borderRadius: '12px',
                    background: 'rgba(255, 255, 255, 0.55)',
                    border: '1px solid rgba(226, 232, 240, 0.75)',
                  }}
                >
                  {/* Module 1: Session Gap */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '4px 6px', borderRadius: '6px', background: 'rgba(255, 255, 255, 0.45)' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Session Gap
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 800, color: stock.gap_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                      {stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%
                    </span>
                  </div>

                  {/* Module 2: RVOL */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '4px 6px', borderRadius: '6px', background: 'rgba(255, 255, 255, 0.45)' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Relative Volume
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 800, color: stock.rvol >= 1.4 ? 'var(--primary)' : 'var(--text-main)' }}>
                      {stock.rvol}x Normal
                    </span>
                  </div>

                  {/* Module 3: VWAP */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '4px 6px', borderRadius: '6px', background: 'rgba(255, 255, 255, 0.45)' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      VWAP Spread
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 800, color: stock.is_above_vwap ? 'var(--gain-text)' : 'var(--loss-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {stock.vwap_position_pct >= 0 ? '+' : ''}{stock.vwap_position_pct}% {stock.is_above_vwap ? 'Above' : 'Below'}
                    </span>
                  </div>

                  {/* Module 4: ORB Status */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '4px 6px', borderRadius: '6px', background: 'rgba(255, 255, 255, 0.45)' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      15M ORB Range
                    </span>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: stock.orb_status === 'BULLISH BREAKOUT' ? 'var(--gain-text)' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'var(--loss-text)' : 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {stock.orb_status === 'BULLISH BREAKOUT' ? 'Breakout' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'Breakdown' : 'Consolidating'}
                    </span>
                  </div>
                </div>

                {/* Bottom Footer Action */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '4px', fontSize: '0.72rem', color: 'var(--text-subtle)' }}>
                  <span>Vol: {formatLargeNumber(stock.volume)}</span>
                  <span style={{ color: 'var(--primary)', fontWeight: 700 }}>Open in Studio →</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* High-Density Data Table View */
        <div className="stats-card glass-panel-elevated" style={{ padding: '1.25rem', overflowX: 'auto' }}>
          <table className="financials-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid rgba(226, 232, 240, 0.8)', color: 'var(--text-muted)', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px', fontWeight: 600 }}>Rank</th>
                <th style={{ padding: '10px 8px', fontWeight: 600 }}>Symbol</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'center' }}>Momentum Score</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'right' }}>Price</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'right' }}>Change %</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'right' }}>Gap %</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'right' }}>RVOL</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'right' }}>VWAP Spread</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'center' }}>ORB 15m</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'right' }}>Volume</th>
                <th style={{ padding: '10px 8px', fontWeight: 600, textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {sortedStocks.map((stock, idx) => {
                const theme = getScoreTheme(stock.momentum_score);
                return (
                  <tr
                    key={stock.symbol}
                    style={{
                      borderBottom: '1px solid rgba(226, 232, 240, 0.45)',
                      transition: 'background 0.12s ease',
                      cursor: 'pointer',
                    }}
                    onClick={() => onSelectStock && onSelectStock(stock.symbol)}
                  >
                    <td style={{ padding: '10px 8px', fontWeight: 700, color: 'var(--text-muted)' }}>
                      #{idx + 1}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 800, color: 'var(--text-main)', fontSize: '0.92rem' }}>
                          {stock.symbol}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {stock.name}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: '12px',
                          background: theme.bg,
                          color: theme.text,
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 800,
                          fontSize: '0.8rem',
                        }}
                      >
                        {stock.momentum_score} / 10
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--text-main)' }}>
                      ${stock.current_price?.toFixed(2)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.price_change_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                      {stock.price_change_pct >= 0 ? '+' : ''}{stock.price_change_pct}%
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.gap_pct >= 0 ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                      {stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.rvol >= 1.4 ? 'var(--primary)' : 'var(--text-main)' }}>
                      {stock.rvol}x
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: stock.is_above_vwap ? 'var(--gain-text)' : 'var(--loss-text)' }}>
                      {stock.vwap_position_pct >= 0 ? '+' : ''}{stock.vwap_position_pct}%
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '2px 8px',
                          borderRadius: '8px',
                          fontWeight: 700,
                          background: stock.orb_status === 'BULLISH BREAKOUT' ? 'rgba(16,185,129,0.12)' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'rgba(239,68,68,0.12)' : 'rgba(148,163,184,0.12)',
                          color: stock.orb_status === 'BULLISH BREAKOUT' ? 'var(--gain-text)' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'var(--loss-text)' : 'var(--text-muted)',
                        }}
                      >
                        {stock.orb_status === 'BULLISH BREAKOUT' ? 'Breakout' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'Breakdown' : 'Inside'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                      {formatLargeNumber(stock.volume)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onSelectStock) onSelectStock(stock.symbol);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid rgba(37,99,235,0.4)',
                          background: 'rgba(37,99,235,0.08)',
                          color: 'var(--primary)',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Analyze
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
