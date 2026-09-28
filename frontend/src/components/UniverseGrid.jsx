import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  Eye,
  EyeOff,
  Layers,
  ArrowUpDown,
  X,
  ChevronLeft,
  ChevronRight,
  Compass,
  Sparkles
} from 'lucide-react';
import { Chip, Button, Tooltip } from '@mui/material';
import { motion, AnimatePresence } from 'framer-motion';
import { BentoGrid } from './ui_layouts/BentoGrid';
import { GlassDropdown } from './ui_layouts/GlassDropdown';
import { ButtonCreativeTop } from './ui_layouts/ButtonCreativeTop';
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

export default function UniverseGrid({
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
  const [showPrices, setShowPrices] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_universe_show_prices') === 'true';
    } catch (e) {
      return false;
    }
  });
  const [sortBy, setSortBy] = useState(() => {
    try {
      return localStorage.getItem('quantpulse_universe_sort_by') || 'market_cap';
    } catch (e) {
      return 'market_cap';
    }
  });
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('quantpulse_universe_show_prices', showPrices);
      localStorage.setItem('quantpulse_universe_sort_by', sortBy);
    } catch (e) {}
  }, [showPrices, sortBy]);

  const sectorScrollRef = useRef(null);
  const loadMoreSentinelRef = useRef(null);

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

  // Reset visibleCount to 28 whenever stocks, search query, sector, or sort changes
  useEffect(() => {
    setVisibleCount(BATCH_SIZE);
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

  // Sliced stocks for infinite scroll
  const displayedStocks = useMemo(() => {
    return filteredAndSortedStocks.slice(0, visibleCount);
  }, [filteredAndSortedStocks, visibleCount]);

  // Infinite Scroll IntersectionObserver
  useEffect(() => {
    if (!loadMoreSentinelRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => {
            if (prev < filteredAndSortedStocks.length) {
              return Math.min(prev + BATCH_SIZE, filteredAndSortedStocks.length);
            }
            return prev;
          });
        }
      },
      { rootMargin: '350px' }
    );

    observer.observe(loadMoreSentinelRef.current);
    return () => observer.disconnect();
  }, [filteredAndSortedStocks.length]);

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
          <div className="universe-badge-row">
            <span className="universe-type-tag">
              <Layers size={13} />
              Universe Explorer
            </span>
            <Chip
              label={`${filteredAndSortedStocks.length} Constituents`}
              size="small"
              sx={{
                height: 22,
                fontSize: '0.72rem',
                fontWeight: 700,
                backgroundColor: 'rgba(226, 232, 240, 0.7)',
                backdropFilter: 'blur(8px)',
                color: '#334155',
              }}
            />
          </div>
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

          {/* Toggle Prices vs Icon-Only using UI-Layouts ButtonCreativeTop */}
          <ButtonCreativeTop
            text={showPrices ? 'Prices Shown' : 'Icons Only'}
            hoverText={showPrices ? 'Hide Prices' : 'Show Live Prices'}
            icon={showPrices ? Eye : EyeOff}
            variant={showPrices ? 'blue' : 'dark'}
            active={showPrices}
            size="sm"
            onClick={() => setShowPrices(!showPrices)}
          />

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
          <Layers size={40} color="var(--text-subtle)" />
          <h3>No stocks match your filter</h3>
          <p>
            {selectedSector !== 'All' ? `No constituents found under "${selectedSector}".` : 'Try clearing your search query.'}
          </p>
          <Button
            variant="outlined"
            size="small"
            onClick={() => {
              setSearchQuery('');
              if (onSelectSector) onSelectSector('All');
            }}
            sx={{ mt: 2, textTransform: 'none', fontWeight: 600 }}
          >
            Reset All Filters
          </Button>
        </div>
      ) : (
        <>
          <BentoGrid className="bento-stocks-grid">
            {displayedStocks.map((stock) => (
              <StockSquareCard
                key={stock.symbol}
                stock={stock}
                isSelected={stock.symbol === activeSymbol}
                showPrice={showPrices}
                onClick={onSelectStock}
              />
            ))}
          </BentoGrid>

          {/* Sentinel element for Infinite Scroll */}
          <div ref={loadMoreSentinelRef} className="universe-infinite-sentinel" />

          {/* Infinite Scroll Progress Indicator */}
          {visibleCount < filteredAndSortedStocks.length && (
            <div className="universe-infinite-loader-glass">
              <div className="loading-spinner-small" />
              <span>Showing {visibleCount} of {filteredAndSortedStocks.length} stocks • Scroll down to auto-load more</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
