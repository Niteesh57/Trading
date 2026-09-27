import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  BarChart3,
  BarChart2,
  Search,
  ChevronRight,
  TrendingUp,
  Activity,
  PieChart,
  Crown,
  Building2,
  Compass
} from 'lucide-react';
import { GICS_SECTORS, computeSectorCounts } from '../utils/sectorUtils';
import { getIndexConstituents } from '../services/api';
import { formatCurrency, formatPercent } from '../utils/formatters';

export default function WatchlistSidebar({
  isOpen = true,
  activeSymbol,
  onSelectSymbol,
  selectedIndex = 'SP500',
  onSelectIndex,
  selectedTier = 'MEGA',
  onSelectTier,
  selectedSector = 'All',
  onSelectSector,
  navSection = 'indices', // 'indices', 'tiers', 'stocks'
  onSetNavSection,
  onOpenUniverseView,
  stockSignals = {},
  onOpenIndicatorModal,
  activeIndicatorsCount = 0,
  universeStocks = [],
}) {
  const [filterText, setFilterText] = useState('');
  const [stockList, setStockList] = useState([]);
  const [loadingStocks, setLoadingStocks] = useState(false);

  // 1. Benchmark Indices (Option 1)
  const indices = [
    {
      id: 'SP500',
      name: 'S&P 500',
      symbol: '^GSPC',
      count: 503,
      desc: 'Top 500 US Large-Caps',
      badgeColor: '#2563eb'
    },
    {
      id: 'NASDAQ100',
      name: 'Nasdaq-100',
      symbol: '^NDX',
      count: 101,
      desc: 'Top Tech & Innovation',
      badgeColor: '#8b5cf6'
    },
    {
      id: 'DJIA',
      name: 'Dow Jones 30',
      symbol: '^DJI',
      count: 30,
      desc: 'US Industrial Blue-Chips',
      badgeColor: '#059669'
    },
    {
      id: 'SP400',
      name: 'MidCap 400',
      symbol: '^SP400',
      count: 400,
      desc: 'Mid-Tier Growth Leaders',
      badgeColor: '#d97706'
    },
    {
      id: 'SP600',
      name: 'SmallCap 600',
      symbol: '^SP600',
      count: 600,
      desc: 'Emerging Small-Caps',
      badgeColor: '#dc2626'
    },
  ];

  // 2. Market Cap Tiers (Option 2) - Professional SVG Icons with distinctive colors
  const tiers = [
    { code: 'MEGA', label: 'Mega-Cap', range: '>$200B', count: 67, icon: Crown, color: '#2563eb' },
    { code: 'LARGE', label: 'Large-Cap', range: '$10B - $200B', count: 612, icon: Building2, color: '#6366f1' },
    { code: 'MID', label: 'Mid-Cap', range: '$2B - $10B', count: 686, icon: BarChart2, color: '#059669' },
    { code: 'SMALL', label: 'Small-Cap', range: '$300M - $2B', count: 295, icon: TrendingUp, color: '#d97706' },
    { code: 'MICRO', label: 'Micro-Cap', range: '$50M - $300M', count: 60, icon: Activity, color: '#dc2626' },
  ];

  // Compute live counts per sector from currently active universe
  const sectorCounts = useMemo(() => {
    return computeSectorCounts(universeStocks || []);
  }, [universeStocks]);

  // Fetch stocks for the "Stocks & Watchlists" tab
  useEffect(() => {
    let isCancelled = false;
    async function loadConstituents() {
      setLoadingStocks(true);
      try {
        const res = await getIndexConstituents(selectedIndex || 'SP500', 100);
        if (!isCancelled) {
          setStockList(res.constituents || []);
        }
      } catch (err) {
        console.error('Failed to load watchlist constituents:', err);
      } finally {
        if (!isCancelled) setLoadingStocks(false);
      }
    }
    loadConstituents();
    return () => { isCancelled = true; };
  }, [selectedIndex]);

  // Filter stocks by search
  const filteredStocks = stockList.filter((s) => {
    if (!filterText.trim()) return true;
    const term = filterText.toLowerCase();
    const sym = (s.symbol || '').toLowerCase();
    const name = (s.company_name || s.name || '').toLowerCase();
    return sym.includes(term) || name.includes(term);
  });

  return (
    <aside className={`modern-sidebar ${isOpen ? '' : 'collapsed'}`}>
      {/* 3-Option Segmented Navigation Bar - Crisp Untitled UI design with zero overlap */}
      <div className="sidebar-nav-segmented">
        <button
          className={`sidebar-seg-btn ${navSection === 'indices' ? 'active' : ''}`}
          onClick={() => {
            onSetNavSection('indices');
            if (onOpenUniverseView) onOpenUniverseView();
          }}
        >
          <Layers size={14} />
          <span>Indices</span>
        </button>

        <button
          className={`sidebar-seg-btn ${navSection === 'tiers' ? 'active' : ''}`}
          onClick={() => {
            onSetNavSection('tiers');
            if (onOpenUniverseView) onOpenUniverseView();
          }}
        >
          <PieChart size={14} />
          <span>Cap / Sector</span>
        </button>

        <button
          className={`sidebar-seg-btn ${navSection === 'stocks' ? 'active' : ''}`}
          onClick={() => {
            onSetNavSection('stocks');
          }}
        >
          <BarChart3 size={14} />
          <span>Stocks</span>
        </button>
      </div>

      {/* Pane Content based on 3 user options */}
      <div className="sidebar-scrollable-pane">
        {/* ================= OPTION 1: INDICES ================= */}
        {navSection === 'indices' && (
          <div className="sidebar-section-content">
            <div className="sidebar-section-header">
              <span className="section-title">Benchmark Indices</span>
              <span className="section-hint">Click to explore universe</span>
            </div>

            <div className="indices-nav-list">
              {indices.map((idx) => {
                const isSelected = selectedIndex === idx.id;
                return (
                  <div
                    key={idx.id}
                    className={`index-nav-card ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      onSelectIndex(idx.id);
                      if (onOpenUniverseView) onOpenUniverseView();
                    }}
                  >
                    <div className="index-card-left">
                      <div
                        className="index-color-bar"
                        style={{ backgroundColor: idx.badgeColor }}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <span className="index-name">{idx.name}</span>
                          <span className="index-ticker-tag">{idx.symbol}</span>
                        </div>
                        <div className="index-desc">{idx.desc}</div>
                      </div>
                    </div>

                    <div className="index-card-right">
                      <span className="index-count-pill">{idx.count}</span>
                      <ChevronRight size={14} className="index-chevron" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= OPTION 2: MARKET TIERS & SECTORS ================= */}
        {navSection === 'tiers' && (
          <div className="sidebar-section-content">
            <div className="sidebar-section-header">
              <span className="section-title">Market Capitalization</span>
              <span className="section-hint">Filtered by Cap Tier</span>
            </div>

            <div className="tiers-nav-list">
              {tiers.map((t) => {
                const isSelected = selectedTier === t.code;
                const IconComponent = t.icon;
                return (
                  <div
                    key={t.code}
                    className={`tier-nav-card ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      if (onSelectTier) onSelectTier(t.code);
                      if (onOpenUniverseView) onOpenUniverseView();
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 8,
                          backgroundColor: `${t.color}15`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <IconComponent size={17} color={t.color} />
                      </div>
                      <div>
                        <div className="tier-name">{t.label}</div>
                        <div className="tier-range">{t.range}</div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span className="index-count-pill">{t.count}</span>
                      <ChevronRight size={14} className="index-chevron" />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* GICS Industry Sectors List with Live Counts & Instant Filtering */}
            <div className="sidebar-section-header" style={{ marginTop: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Compass size={14} color="var(--primary)" />
                <span className="section-title">GICS Industry Sectors</span>
              </div>
              {selectedSector !== 'All' && (
                <button
                  className="sidebar-reset-btn"
                  onClick={() => {
                    if (onSelectSector) onSelectSector('All');
                    if (onOpenUniverseView) onOpenUniverseView('All');
                  }}
                >
                  Reset
                </button>
              )}
            </div>

            <div className="sectors-nav-list">
              {/* All Sectors Option */}
              <button
                className={`sidebar-sector-nav-card ${selectedSector === 'All' ? 'active' : ''}`}
                onClick={() => {
                  if (onSelectSector) onSelectSector('All');
                  if (onOpenUniverseView) onOpenUniverseView('All');
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <div className="sector-icon-box" style={{ backgroundColor: 'rgba(37, 99, 235, 0.1)' }}>
                    <Compass size={14} color="#2563eb" />
                  </div>
                  <span className="sector-card-label">All Sectors</span>
                </div>
                <span className="sector-count-pill">{universeStocks?.length || 0}</span>
              </button>

              {/* 11 Official GICS Sectors with dedicated Lucide SVG icons */}
              {GICS_SECTORS.map((sec) => {
                const count = sectorCounts[sec.name] || 0;
                const isActive = selectedSector === sec.name;
                const IconComponent = sec.icon;

                return (
                  <button
                    key={sec.id}
                    className={`sidebar-sector-nav-card ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      if (onSelectSector) onSelectSector(sec.name);
                      if (onOpenUniverseView) onOpenUniverseView(sec.name);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                      <div
                        className="sector-icon-box"
                        style={{ backgroundColor: sec.bgColor }}
                      >
                        <IconComponent size={14} color={sec.color} />
                      </div>
                      <span className="sector-card-label">{sec.name}</span>
                    </div>
                    {count > 0 && (
                      <span className="sector-count-pill">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= OPTION 3: STOCKS & WATCHLIST ================= */}
        {navSection === 'stocks' && (
          <div className="sidebar-stocks-container">
            {/* Filter Search */}
            <div className="sidebar-search-box">
              <Search size={14} className="search-icon" />
              <input
                type="text"
                placeholder={`Search ${selectedIndex} stocks...`}
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="sidebar-search-input"
              />
            </div>

            {/* Stock Rows */}
            <div className="sidebar-stock-rows">
              {loadingStocks ? (
                <div className="sidebar-loading-text">Loading stocks...</div>
              ) : filteredStocks.length === 0 ? (
                <div className="sidebar-loading-text">No stocks found</div>
              ) : (
                filteredStocks.map((stock) => {
                  const isSelected = stock.symbol === activeSymbol;
                  const price = stock.current_price;
                  const changePct = stock.price_change_pct;
                  const isGain = (changePct || 0) >= 0;

                  return (
                    <div
                      key={stock.symbol}
                      className={`sidebar-stock-row ${isSelected ? 'active' : ''}`}
                      onClick={() => onSelectSymbol(stock.symbol)}
                    >
                      <div className="stock-row-left">
                        <span className="stock-sym">{stock.symbol}</span>
                        <span className="stock-co-name">{stock.company_name || stock.name}</span>
                      </div>

                      <div className="stock-row-right">
                        {price !== undefined && price !== null && (
                          <div className="stock-price">{formatCurrency(price)}</div>
                        )}
                        {changePct !== undefined && changePct !== null && (
                          <div className={`stock-pct ${isGain ? 'gain' : 'loss'}`}>
                            {isGain ? '+' : ''}{formatPercent(changePct)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Indicator Quick Access Card */}
      <div className="sidebar-bottom-indicator-card">
        <div className="bottom-ind-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Activity size={14} color="var(--primary)" />
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)' }}>
              Technical Signals
            </span>
          </div>
          <button
            className="bottom-ind-modal-trigger"
            onClick={onOpenIndicatorModal}
            title="Open 56 Indicators Dialog"
          >
            <span>56 Indicators</span>
            {activeIndicatorsCount > 0 && (
              <span className="badge-pill" style={{ background: 'var(--primary)', color: '#fff', fontSize: '0.62rem', padding: '1px 5px', borderRadius: 4 }}>
                {activeIndicatorsCount}
              </span>
            )}
          </button>
        </div>

        {/* Live signals preview */}
        <div className="bottom-ind-signals-grid">
          <div className="bottom-ind-cell">
            <span className="ind-cell-label">RSI (14)</span>
            <span className="ind-cell-val" style={{ color: '#8b5cf6' }}>
              {stockSignals.rsi_value ? stockSignals.rsi_value.toFixed(1) : '—'}
            </span>
          </div>
          <div className="bottom-ind-cell">
            <span className="ind-cell-label">MACD</span>
            <span className="ind-cell-val" style={{ color: (stockSignals.macd || 0) >= 0 ? '#15803d' : '#b91c1c' }}>
              {stockSignals.macd !== undefined && stockSignals.macd !== null ? stockSignals.macd.toFixed(2) : '—'}
            </span>
          </div>
          <div className="bottom-ind-cell">
            <span className="ind-cell-label">ATR (14)</span>
            <span className="ind-cell-val" style={{ color: '#ec4899' }}>
              {stockSignals.atr ? formatCurrency(stockSignals.atr) : '—'}
            </span>
          </div>
          <div className="bottom-ind-cell">
            <span className="ind-cell-label">ADR (14)</span>
            <span className="ind-cell-val" style={{ color: '#06b6d4' }}>
              {stockSignals.adr ? formatCurrency(stockSignals.adr) : '—'}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
