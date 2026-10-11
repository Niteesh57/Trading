import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  ArrowUpDown,
  X,
  ChevronLeft,
  ChevronRight,
  Compass,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { BentoGrid } from './ui_layouts/BentoGrid';
import { GlassDropdown } from './ui_layouts/GlassDropdown';
import StockSquareCard from './StockSquareCard';
import { BentoStockCardSkeleton } from './ui_layouts/GlassSkeleton';
import { matchesSector, GICS_SECTORS, computeSectorCounts } from '../utils/sectorUtils';

// 7 columns * 4 rows = 28 stocks per batch per user requirement
const BATCH_SIZE = 28;

const SORT_OPTIONS = [
  { value: 'market_cap', label: 'Rank by Market Cap' },
  { value: 'symbol', label: 'Symbol (A-Z)' },
  { value: 'change', label: 'Top Movers (% Change)' },
];

function UniverseGrid({
  title = 'S&P 500 Index',
  subtitle = '500 Leading US Public Equities',
  stocks = [],
  loading = false,
  activeSymbol = '',
  onSelectStock,
  selectedSector = 'All',
  onSelectSector,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_universe_sort_by') || 'market_cap';
    } catch (e) {
      return 'market_cap';
    }
  });
  const [currentPage, setCurrentPage] = useState(1);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('quantpulse_universe_sort_by', sortBy);
    } catch (e) {}
  }, [sortBy]);

  const sectorScrollRef = useRef(null);

  // Reset currentPage to 1 whenever stocks, search query, sector, or sort changes
  useEffect(() => {
    setCurrentPage(1);
  }, [stocks, searchQuery, selectedSector, sortBy]);

  // Filter and sort stocks
  const filteredAndSortedStocks = useMemo(() => {
    let result = stocks.filter((stock) => {
      // 1. Sector filter with robust GICS matching
      if (selectedSector && selectedSector !== 'All') {
        if (!matchesSector(stock.sector, selectedSector)) {
          return false;
        }
      }
      // 2. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const sym = (stock.symbol || '').toLowerCase();
        const name = (stock.company_name || stock.name || '').toLowerCase();
        if (!sym.includes(q) && !name.includes(q)) {
          return false;
        }
      }
      return true;
    });

    // 3. Sort
    result.sort((a, b) => {
      if (sortBy === 'market_cap') {
        return (b.market_capitalization || 0) - (a.market_capitalization || 0);
      }
      if (sortBy === 'symbol') {
        return (a.symbol || '').localeCompare(b.symbol || '');
      }
      if (sortBy === 'change') {
        return (b.price_change_pct || 0) - (a.price_change_pct || 0);
      }
      return 0;
    });

    return result;
  }, [stocks, searchQuery, selectedSector, sortBy]);

  // Compute live sector counts from all current stocks in this universe
  const sectorCounts = useMemo(() => {
    return computeSectorCounts(stocks || []);
  }, [stocks]);

  // Extract unique sectors that exist in current stocks list
  const availableSectors = useMemo(() => {
    const list = [{ name: 'All', count: stocks.length }];
    GICS_SECTORS.forEach((sec) => {
      const count = sectorCounts[sec.name] || 0;
      if (count > 0) {
        list.push({ name: sec.name, count });
      }
    });
    return list;
  }, [stocks, sectorCounts]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedStocks.length / BATCH_SIZE));

  // Current page stocks — maximum 28 items in DOM at any time
  const displayedStocks = useMemo(() => {
    const safePage = Math.min(currentPage, totalPages);
    const startIdx = (safePage - 1) * BATCH_SIZE;
    return filteredAndSortedStocks.slice(startIdx, startIdx + BATCH_SIZE);
  }, [filteredAndSortedStocks, currentPage, totalPages]);

  // Horizontal scroll buttons for Sector Bar
  const handleScrollSectors = (direction) => {
    if (sectorScrollRef.current) {
      const offset = direction === 'left' ? -240 : 240;
      sectorScrollRef.current.scrollBy({ left: offset, behavior: 'smooth' });
    }
  };

  return (
    <div className="universe-grid-container">
      {/* 1. Header Banner */}
      <div className="universe-header-banner">
        <div className="universe-title-area">
          <h1 className="universe-main-title">{title}</h1>
          <p className="universe-subtitle">{subtitle}</p>
        </div>

        {/* Quick Controls Toolbar */}
        <div className="universe-controls-toolbar">
          {/* Search Box with Liquid Glass finish */}
          <div className="universe-search-box-glass">
            <Search size={15} color="#94a3b8" />
            <input
              type="text"
              placeholder={`Filter in ${title}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="universe-search-input"
            />
            {searchQuery && (
              <button
                className="universe-clear-search-btn"
                onClick={() => setSearchQuery('')}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Custom Styled Liquid Glass Dropdown Menu */}
          <GlassDropdown
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={setSortBy}
            icon={ArrowUpDown}
          />
        </div>
      </div>

      {/* 2. GICS Sector Filter Bar - Full Open with Liquid Glass Finish & Left/Right Arrows */}
      {availableSectors.length > 1 && (
        <div className="universe-sector-bar-wrapper">
          <button
            type="button"
            className="sector-scroll-arrow-btn left"
            onClick={() => handleScrollSectors('left')}
            title="Scroll sectors left"
          >
            <ChevronLeft size={16} />
          </button>

          <div className="universe-sector-chips-scroll" ref={sectorScrollRef}>
            {availableSectors.map((sec) => {
              const isSelected = (selectedSector || 'All') === sec.name;
              return (
                <button
                  key={sec.name}
                  className={`glass-sector-chip ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    if (onSelectSector) onSelectSector(sec.name);
                  }}
                >
                  <span className="glass-sector-name">{sec.name}</span>
                  <span className="glass-sector-count">
                    ({sec.count})
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="sector-scroll-arrow-btn right"
            onClick={() => handleScrollSectors('right')}
            title="Scroll sectors right"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* 3. Bento Grid of Stocks with Framer Motion (7 Columns * 4 Rows Initial Batch) */}
      {loading ? (
        /* Glassy Shimmer Loading Bento Skeleton Grid */
        <div className="glass-skeleton-grid">
          {Array.from({ length: 28 }).map((_, idx) => (
            <BentoStockCardSkeleton key={idx} />
          ))}
        </div>
      ) : filteredAndSortedStocks.length === 0 ? (
        <div className="universe-empty-state-glass">
          <Search size={36} color="var(--text-subtle)" />
          <h3>No stocks match your filter</h3>
          <p>
            {selectedSector !== 'All' ? `No constituents found under "${selectedSector}".` : 'Try clearing your search query.'}
          </p>
          <button
            type="button"
            className="universe-clear-search-btn"
            style={{ marginTop: '0.75rem', padding: '6px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff', cursor: 'pointer', fontWeight: 600, fontSize: '0.8rem', color: '#475569' }}
            onClick={() => {
              setSearchQuery('');
              if (onSelectSector) onSelectSector('All');
            }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <>
          <BentoGrid className="bento-stocks-grid">
            {displayedStocks.map((stock) => (
              <StockSquareCard
                key={stock.symbol}
                stock={stock}
                isSelected={stock.symbol === activeSymbol}
                onClick={onSelectStock}
              />
            ))}
          </BentoGrid>

          {/* Tactical Bounded Pagination (Caps rendered DOM elements to max 28) */}
          {totalPages > 1 && (
            <div className="universe-pagination-glass" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '14px', marginTop: '1.75rem', padding: '12px 20px', background: 'rgba(255,255,255,0.85)', borderRadius: '14px', border: '1px solid rgba(226,232,240,0.85)', boxShadow: '0 2px 8px rgba(15,23,42,0.04)' }}>
              <button
                type="button"
                className="pagination-btn"
                disabled={currentPage <= 1}
                onClick={() => {
                  setCurrentPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  padding: '6px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                  opacity: currentPage <= 1 ? 0.45 : 1,
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  color: '#334155',
                  transition: 'all 0.15s ease',
                }}
              >
                Previous
              </button>

              <span style={{ fontSize: '0.82rem', color: '#475569', fontWeight: 600 }}>
                Page {currentPage} of {totalPages} <span style={{ opacity: 0.6 }}>• ({filteredAndSortedStocks.length} constituents)</span>
              </span>

              <button
                type="button"
                className="pagination-btn"
                disabled={currentPage >= totalPages}
                onClick={() => {
                  setCurrentPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                style={{
                  padding: '6px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                  opacity: currentPage >= totalPages ? 0.45 : 1,
                  fontWeight: 600,
                  fontSize: '0.8rem',
                  color: '#334155',
                  transition: 'all 0.15s ease',
                }}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default React.memo(UniverseGrid);

