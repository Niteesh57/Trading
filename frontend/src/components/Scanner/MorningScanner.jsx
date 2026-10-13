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

  // Score Badge Color Helper (Institutional Black Palette)
  const getScoreTheme = (score) => {
    if (score >= 8.5) return { bg: 'rgba(26, 255, 117, 0.12)', text: '#1aff75', border: 'rgba(26, 255, 117, 0.3)' };
    if (score >= 7.0) return { bg: 'rgba(56, 189, 248, 0.12)', text: '#38bdf8', border: 'rgba(56, 189, 248, 0.3)' };
    if (score >= 5.0) return { bg: 'rgba(245, 158, 11, 0.12)', text: '#f59e0b', border: 'rgba(245, 158, 11, 0.3)' };
    return { bg: 'rgba(239, 68, 68, 0.12)', text: '#ef4444', border: 'rgba(239, 68, 68, 0.3)' };
  };

  return (
    <div className="scanner-container" style={{ padding: '0 0 3rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── 1. Header Banner with Live Market Status (Matte Institutional Dark) ── */}
      <div
        className="scanner-header-card"
        style={{
          padding: '1.35rem 1.75rem',
          borderRadius: '16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1.25rem',
          background: '#161616',
          border: '1px solid #27272a',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.45)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.35)',
              flexShrink: 0,
            }}
          >
            <Flame size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#ffffff', margin: 0, letterSpacing: '-0.02em' }}>
              Morning Momentum Scanner
            </h1>
            <p style={{ fontSize: '0.8rem', color: '#94a3b8', margin: '3px 0 0' }}>
              Live intraday algorithmic focus list • Gap %, RVOL, VWAP & 15M ORB Breakouts
            </p>
          </div>
        </div>

        {/* Live Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {summary.spy_benchmark_change_pct !== undefined && (
            <div
              style={{
                padding: '7px 14px',
                borderRadius: '10px',
                background: '#1f1f24',
                border: '1px solid #2e2e38',
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <span style={{ color: '#94a3b8', fontWeight: 600 }}>SPY Benchmark:</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: summary.spy_benchmark_change_pct >= 0 ? '#10b981' : '#ef4444' }}>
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
              border: '1px solid #2e2e38',
              background: '#1f1f24',
              color: '#ffffff',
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

      {/* ── 2. Top 4 KPI Highlight Cards (Institutional Black Cards) ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
        {/* Card 1: Top Momentum Setup */}
        {(() => {
          const stock = summary.top_breakout || rawStocks[0];
          return (
            <div
              className="stats-card"
              onClick={() => stock && onSelectStock && onSelectStock(stock.symbol)}
              style={{
                padding: '1.15rem 1.35rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.65rem',
                cursor: stock ? 'pointer' : 'default',
                minHeight: '136px',
                background: '#1c1c1c',
                border: '1px solid #27272a',
                borderRadius: '14px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
                  Top Momentum Setup
                </span>
                <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(26,255,117,0.12)', color: '#1aff75', border: '1px solid rgba(26,255,117,0.25)', fontWeight: 800 }}>
                  RANK #1
                </span>
              </div>

              {stock ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
                        {stock.symbol}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                        {stock.name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.1 }}>
                        ${stock.current_price?.toFixed(2)}
                      </div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: stock.price_change_pct >= 0 ? '#10b981' : '#ef4444' }}>
                        {stock.price_change_pct >= 0 ? '+' : ''}{stock.price_change_pct}% Today
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '6px', borderTop: '1px solid #27272a' }}>
                    <span style={{ color: stock.gap_pct >= 0 ? '#10b981' : '#ef4444', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      Gap: {stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%
                    </span>
                    <span style={{ color: '#cbd5e1', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                      Score: {stock.momentum_score}/10
                    </span>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>Scanning momentum…</div>
              )}
            </div>
          );
        })()}

        {/* Card 2: Highest RVOL Leader */}
        {(() => {
          const stock = summary.highest_rvol;
          return (
            <div
              className="stats-card"
              onClick={() => stock && onSelectStock && onSelectStock(stock.symbol)}
              style={{
                padding: '1.15rem 1.35rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.65rem',
                cursor: stock ? 'pointer' : 'default',
                minHeight: '136px',
                background: '#1c1c1c',
                border: '1px solid #27272a',
                borderRadius: '14px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
                  Highest Relative Volume
                </span>
                <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(56,189,248,0.12)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.25)', fontWeight: 800 }}>
                  VOLUME SURGE
                </span>
              </div>

              {stock ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
                        {stock.symbol}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                        {stock.name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.1 }}>
                        {stock.rvol}x
                      </div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#94a3b8' }}>
                        Normal Vol
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '6px', borderTop: '1px solid #27272a' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.price_change_pct >= 0 ? '#10b981' : '#ef4444' }}>
                      {stock.price_change_pct >= 0 ? '+' : ''}{stock.price_change_pct}%
                    </span>
                    <span style={{ color: '#94a3b8', fontSize: '0.74rem' }}>
                      Vol: {formatLargeNumber(stock.volume)}
                    </span>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>Scanning volume…</div>
              )}
            </div>
          );
        })()}

        {/* Card 3: Top Gapper */}
        {(() => {
          const stock = summary.top_gapper;
          return (
            <div
              className="stats-card"
              onClick={() => stock && onSelectStock && onSelectStock(stock.symbol)}
              style={{
                padding: '1.15rem 1.35rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.65rem',
                cursor: stock ? 'pointer' : 'default',
                minHeight: '136px',
                background: '#1c1c1c',
                border: '1px solid #27272a',
                borderRadius: '14px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
                  Largest Session Gap
                </span>
                <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)', fontWeight: 800 }}>
                  GAP LEADER
                </span>
              </div>

              {stock ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.2 }}>
                        {stock.symbol}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '140px' }}>
                        {stock.name}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, color: stock.gap_pct >= 0 ? '#10b981' : '#ef4444', lineHeight: 1.1 }}>
                        {stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%
                      </div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#94a3b8' }}>
                        Session Gap
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '6px', borderTop: '1px solid #27272a' }}>
                    <span style={{ color: '#cbd5e1' }}>Open: ${stock.open_price}</span>
                    <span style={{ color: '#94a3b8' }}>Prev: ${stock.previous_close}</span>
                  </div>
                </>
              ) : (
                <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>Calculating gap…</div>
              )}
            </div>
          );
        })()}

        {/* Card 4: Active ORB Breakouts Count */}
        <div
          className="stats-card"
          style={{
            padding: '1.15rem 1.35rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '0.65rem',
            minHeight: '136px',
            background: '#1c1c1c',
            border: '1px solid #27272a',
            borderRadius: '14px',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: '#94a3b8', fontWeight: 700 }}>
              Opening Range Breakouts
            </span>
            <span style={{ fontSize: '0.66rem', padding: '2px 8px', borderRadius: '6px', background: 'rgba(168,85,247,0.12)', color: '#c084fc', border: '1px solid rgba(168,85,247,0.25)', fontWeight: 800 }}>
              15M RANGE
            </span>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.45rem', fontWeight: 800, color: '#10b981', lineHeight: 1.1 }}>
                {summary.active_breakouts_count || 0}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 600 }}>
                Breakout Stocks
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.15rem', fontWeight: 800, color: '#c084fc', lineHeight: 1.1 }}>
                {scannerData?.total_scanned ? Math.round(((summary.active_breakouts_count || 0) / scannerData.total_scanned) * 100) : 0}%
              </div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 600 }}>
                Universe Ratio
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', paddingTop: '6px', borderTop: '1px solid #27272a', color: '#94a3b8' }}>
            <span>Trading above 15m high</span>
            <span style={{ color: '#c084fc', fontWeight: 700 }}>
              {summary.active_breakouts_count || 0} of {scannerData?.total_scanned || 0}
            </span>
          </div>
        </div>
      </div>

      {/* ── 3. Filter Bar, Search, and View Controls (Institutional Black Bar) ── */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.9rem',
          padding: '0.65rem 1rem',
          borderRadius: '14px',
          background: '#141418',
          border: '1px solid #27272a',
        }}
      >
        {/* Filter Chips */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            { id: 'all', label: `All (${rawStocks.length})`, icon: Flame },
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
              background: '#1c1c22',
              border: '1px solid #2e2e38',
            }}
          >
            <Search size={14} color="#94a3b8" />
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
                color: '#ffffff',
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', padding: 0, display: 'flex' }}
              >
                <X size={12} color="#94a3b8" />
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
              background: '#1c1c22',
              border: '1px solid #2e2e38',
              padding: '2px',
            }}
          >
            <button
              onClick={() => setViewMode('cards')}
              style={{
                padding: '5px 8px',
                borderRadius: '8px',
                border: 'none',
                background: viewMode === 'cards' ? '#282834' : 'transparent',
                color: viewMode === 'cards' ? '#ffffff' : '#94a3b8',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                transition: 'all 0.15s ease',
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
                background: viewMode === 'table' ? '#282834' : 'transparent',
                color: viewMode === 'table' ? '#ffffff' : '#94a3b8',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                transition: 'all 0.15s ease',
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
            <div key={i} className="stats-card" style={{ padding: '1.25rem', height: '180px', background: '#1c1c1c', border: '1px solid #27272a', borderRadius: '14px' }}>
              <GlassSkeleton width="60%" height="20px" borderRadius="6px" style={{ marginBottom: '12px' }} />
              <GlassSkeleton width="40%" height="28px" borderRadius="6px" style={{ marginBottom: '12px' }} />
              <GlassSkeleton width="100%" height="40px" borderRadius="8px" />
            </div>
          ))}
        </div>
      ) : sortedStocks.length === 0 ? (
        <div className="stats-card" style={{ padding: '3rem', textAlign: 'center', background: '#1c1c1c', border: '1px solid #27272a', borderRadius: '14px' }}>
          <AlertTriangle size={32} color="#94a3b8" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', marginBottom: '4px' }}>
            No Stocks Match Active Filter
          </h3>
          <p style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
            Try selecting "All" or clearing your search query.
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
                className="stats-card"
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
                  background: '#1c1c1c',
                  border: '1px solid #27272a',
                  borderRadius: '14px',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
                  transition: 'transform 0.18s ease, border-color 0.18s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.borderColor = '#3f3f46';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.borderColor = '#27272a';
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
                        background: '#141418',
                        border: '1px solid #27272a',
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
                        <span style={{ fontSize: '1.05rem', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.01em' }}>
                          {stock.symbol}
                        </span>
                        <span style={{ fontSize: '0.66rem', padding: '1px 5px', borderRadius: '4px', background: '#222228', color: '#cbd5e1', border: '1px solid #2e2e38', fontWeight: 600 }}>
                          #{idx + 1}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '145px' }}>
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
                    <span style={{ fontSize: '0.62rem', color: '#94a3b8', fontWeight: 700 }}>
                      {stock.category}
                    </span>
                  </div>
                </div>

                {/* Price & Primary Changes */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1.45rem', fontWeight: 800, color: '#ffffff' }}>
                      ${stock.current_price?.toFixed(2)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.92rem',
                        fontWeight: 700,
                        color: stock.price_change_pct >= 0 ? '#10b981' : '#ef4444',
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

                {/* Structured 4-Item Mini-Grid (Institutional Dark Boxes) */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: '6px',
                    padding: '8px 10px',
                    borderRadius: '12px',
                    background: '#141418',
                    border: '1px solid #27272a',
                  }}
                >
                  {/* Module 1: Session Gap */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '5px 7px', borderRadius: '8px', background: '#1c1c22', border: '1px solid #24242c' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Session Gap
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 800, color: stock.gap_pct >= 0 ? '#10b981' : '#ef4444' }}>
                      {stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%
                    </span>
                  </div>

                  {/* Module 2: RVOL */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '5px 7px', borderRadius: '8px', background: '#1c1c22', border: '1px solid #24242c' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Relative Volume
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 800, color: stock.rvol >= 1.4 ? '#38bdf8' : '#ffffff' }}>
                      {stock.rvol}x Normal
                    </span>
                  </div>

                  {/* Module 3: VWAP */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '5px 7px', borderRadius: '8px', background: '#1c1c22', border: '1px solid #24242c' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      VWAP Spread
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: 800, color: stock.is_above_vwap ? '#10b981' : '#ef4444', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {stock.vwap_position_pct >= 0 ? '+' : ''}{stock.vwap_position_pct}% {stock.is_above_vwap ? 'Above' : 'Below'}
                    </span>
                  </div>

                  {/* Module 4: ORB Status */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '5px 7px', borderRadius: '8px', background: '#1c1c22', border: '1px solid #24242c' }}>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      15M ORB Range
                    </span>
                    <span style={{ fontSize: '0.78rem', fontWeight: 800, color: stock.orb_status === 'BULLISH BREAKOUT' ? '#10b981' : stock.orb_status === 'BEARISH BREAKDOWN' ? '#ef4444' : '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {stock.orb_status === 'BULLISH BREAKOUT' ? 'Breakout' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'Breakdown' : 'Consolidating'}
                    </span>
                  </div>
                </div>

                {/* Bottom Footer Action */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px solid #27272a', fontSize: '0.72rem', color: '#94a3b8' }}>
                  <span>Vol: {formatLargeNumber(stock.volume)}</span>
                  <span style={{ color: '#cbd5e1', fontWeight: 700 }}>Inspect →</span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* High-Density Data Table View (Institutional Dark) */
        <div className="stats-card" style={{ padding: '1.25rem', overflowX: 'auto', background: '#161616', border: '1px solid #27272a', borderRadius: '16px' }}>
          <table className="financials-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #27272a', color: '#94a3b8', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem' }}>Rank</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem' }}>Symbol</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'center' }}>Momentum Score</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Price</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Change %</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Gap %</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>RVOL</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>VWAP Spread</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'center' }}>ORB 15m</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'right' }}>Volume</th>
                <th style={{ padding: '10px 8px', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.74rem', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {sortedStocks.map((stock, idx) => {
                const theme = getScoreTheme(stock.momentum_score);
                return (
                  <tr
                    key={stock.symbol}
                    style={{
                      borderBottom: '1px solid #202024',
                      transition: 'background 0.12s ease',
                      cursor: 'pointer',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#1c1c24'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    onClick={() => onSelectStock && onSelectStock(stock.symbol)}
                  >
                    <td style={{ padding: '10px 8px', fontWeight: 700, color: '#94a3b8' }}>
                      #{idx + 1}
                    </td>
                    <td style={{ padding: '10px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 800, color: '#ffffff', fontSize: '0.92rem' }}>
                          {stock.symbol}
                        </span>
                        <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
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
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff' }}>
                      ${stock.current_price?.toFixed(2)}
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.price_change_pct >= 0 ? '#10b981' : '#ef4444' }}>
                      {stock.price_change_pct >= 0 ? '+' : ''}{stock.price_change_pct}%
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.gap_pct >= 0 ? '#10b981' : '#ef4444' }}>
                      {stock.gap_pct >= 0 ? '+' : ''}{stock.gap_pct}%
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: stock.rvol >= 1.4 ? '#38bdf8' : '#ffffff' }}>
                      {stock.rvol}x
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: stock.is_above_vwap ? '#10b981' : '#ef4444' }}>
                      {stock.vwap_position_pct >= 0 ? '+' : ''}{stock.vwap_position_pct}%
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'center' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          padding: '2px 8px',
                          borderRadius: '8px',
                          fontWeight: 700,
                          background: stock.orb_status === 'BULLISH BREAKOUT' ? 'rgba(26,255,117,0.12)' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'rgba(239,68,68,0.12)' : 'rgba(148,163,184,0.12)',
                          color: stock.orb_status === 'BULLISH BREAKOUT' ? '#10b981' : stock.orb_status === 'BEARISH BREAKDOWN' ? '#ef4444' : '#94a3b8',
                        }}
                      >
                        {stock.orb_status === 'BULLISH BREAKOUT' ? 'Breakout' : stock.orb_status === 'BEARISH BREAKDOWN' ? 'Breakdown' : 'Inside'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 8px', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#94a3b8' }}>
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
                          border: '1px solid #383848',
                          background: '#1f1f28',
                          color: '#ffffff',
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
