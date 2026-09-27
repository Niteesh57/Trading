import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Eye,
  EyeOff,
  Layers,
  ArrowUpDown,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles
} from 'lucide-react';
import { Chip, Button, Tooltip } from '@mui/material';
import { motion, AnimatePresence } from 'framer-motion';
import { BentoGrid } from './ui_layouts/BentoGrid';
import StockSquareCard from './StockSquareCard';

const PAGE_SIZE = 24;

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
  const [showPrices, setShowPrices] = useState(false);
  const [sortBy, setSortBy] = useState('market_cap');
  const [currentPage, setCurrentPage] = useState(1);

  // Extract unique sectors from current stocks list
  const availableSectors = useMemo(() => {
    const set = new Set();
    stocks.forEach((s) => {
      if (s.sector && s.sector !== 'N/A') {
        set.add(s.sector);
      }
    });
    return ['All', ...Array.from(set).sort()];
  }, [stocks]);

  // Reset to page 1 whenever stocks or filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [stocks, searchQuery, selectedSector, sortBy]);

  // Filter and sort stocks
  const filteredAndSortedStocks = useMemo(() => {
    let result = stocks.filter((stock) => {
      // 1. Sector filter
      if (selectedSector && selectedSector !== 'All') {
        const stockSector = (stock.sector || '').toLowerCase();
        const targetSector = selectedSector.toLowerCase();
        if (!stockSector.includes(targetSector) && !targetSector.includes(stockSector)) {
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

  // Pagination calculation
  const totalStocks = filteredAndSortedStocks.length;
  const totalPages = Math.max(1, Math.ceil(totalStocks / PAGE_SIZE));
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalStocks);
  const paginatedStocks = filteredAndSortedStocks.slice(startIndex, endIndex);

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setCurrentPage(newPage);
      // Smooth scroll back to top of container
      const container = document.querySelector('.universe-grid-container');
      if (container) container.scrollTo({ top: 0, behavior: 'smooth' });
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
              label={`${totalStocks} Stocks Available`}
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
          {/* Search Box */}
          <div className="universe-search-box-glass">
            <Search size={15} color="#94a3b8" />
            <input
              type="text"
              placeholder={`Filter in ${title} (e.g. Apple, NVDA)...`}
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

          {/* Toggle Prices vs Icon-Only */}
          <Tooltip title={showPrices ? "Hide Prices (Icon focus mode)" : "Show Live Prices"} arrow>
            <Button
              variant={showPrices ? "contained" : "outlined"}
              size="small"
              onClick={() => setShowPrices(!showPrices)}
              startIcon={showPrices ? <Eye size={15} /> : <EyeOff size={15} />}
              sx={{
                textTransform: 'none',
                fontSize: '0.78rem',
                fontWeight: 600,
                borderRadius: '8px',
                borderColor: '#cbd5e1',
                color: showPrices ? '#ffffff' : '#475569',
                backgroundColor: showPrices ? '#2563eb' : 'rgba(255, 255, 255, 0.8)',
                backdropFilter: 'blur(8px)',
                '&:hover': {
                  backgroundColor: showPrices ? '#1d4ed8' : '#f8fafc',
                  borderColor: '#94a3b8',
                },
              }}
            >
              {showPrices ? 'Prices Shown' : 'Icons Only'}
            </Button>
          </Tooltip>

          {/* Sort Selector */}
          <div className="universe-sort-group-glass">
            <ArrowUpDown size={14} color="#64748b" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="universe-sort-select"
            >
              <option value="market_cap">Rank by Market Cap</option>
              <option value="symbol">Symbol (A-Z)</option>
              <option value="change">Top Movers (% Change)</option>
            </select>
          </div>
        </div>
      </div>

      {/* 2. GICS Sector Filter Bar (Clean horizontal scroll, no clipping) */}
      {availableSectors.length > 1 && (
        <div className="universe-sector-chips-scroll">
          {availableSectors.map((sec) => {
            const isSelected = (selectedSector || 'All') === sec;
            return (
              <button
                key={sec}
                className={`glass-sector-chip ${isSelected ? 'active' : ''}`}
                onClick={() => {
                  if (onSelectSector) onSelectSector(sec);
                }}
              >
                {sec}
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Bento Grid of Stocks with Framer Motion Transition */}
      {loading ? (
        <div className="universe-loading-state-glass">
          <div className="loading-spinner" />
          <p>Loading universe data with live quotes...</p>
        </div>
      ) : paginatedStocks.length === 0 ? (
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
        <AnimatePresence mode="wait">
          <motion.div
            key={`${currentPage}-${selectedSector}-${sortBy}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <BentoGrid className="bento-stocks-grid">
              {paginatedStocks.map((stock) => (
                <StockSquareCard
                  key={stock.symbol}
                  stock={stock}
                  isSelected={stock.symbol === activeSymbol}
                  showPrice={showPrices}
                  onClick={onSelectStock}
                />
              ))}
            </BentoGrid>
          </motion.div>
        </AnimatePresence>
      )}

      {/* 4. UI-Layouts Glassy Pagination Bar */}
      {totalPages > 1 && (
        <div className="glass-pagination-bar">
          <div className="pagination-info-text">
            Showing <strong>{startIndex + 1}</strong>–<strong>{endIndex}</strong> of <strong>{totalStocks}</strong> stocks
          </div>

          <div className="pagination-controls">
            <button
              className="glass-page-nav-btn"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              title="Previous Page"
            >
              <ChevronLeft size={16} />
              <span>Prev</span>
            </button>

            {/* Smart page number pills */}
            <div className="glass-page-numbers">
              {Array.from({ length: totalPages }, (_, i) => i + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 2)
                .map((pageNumber, idx, arr) => {
                  const showEllipsis = idx > 0 && pageNumber - arr[idx - 1] > 1;
                  return (
                    <React.Fragment key={pageNumber}>
                      {showEllipsis && <span className="glass-page-ellipsis">…</span>}
                      <button
                        className={`glass-page-num-btn ${currentPage === pageNumber ? 'active' : ''}`}
                        onClick={() => handlePageChange(pageNumber)}
                      >
                        {pageNumber}
                      </button>
                    </React.Fragment>
                  );
                })}
            </div>

            <button
              className="glass-page-nav-btn"
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              title="Next Page"
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
