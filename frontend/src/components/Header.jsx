import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  TrendingUp,
  BarChart2,
  Menu,
  X,
  ArrowUpRight,
  ArrowDownRight,
  LayoutGrid,
  LineChart,
  ArrowLeft,
  ChevronRight,
  Sparkles,
  Users
} from 'lucide-react';
import { searchStocks } from '../services/api';
import { formatCurrency, formatPercent, formatLargeNumber } from '../utils/formatters';
import { ToggleButtonGroup, ToggleButton, Chip } from '@mui/material';

export default function Header({
  activeSymbol,
  onSelectSymbol,
  selectedIndex,
  onSelectIndex,
  isSidebarOpen,
  onToggleSidebar,
  currentView = 'universe', // 'universe', 'ticker', 'investors'
  onChangeView,
  indexTitle = 'S&P 500',
  selectedInvestorId = null,
  onSelectInvestor,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchRef = useRef(null);

  const benchmarkIndices = [
    { id: 'SP500', label: 'S&P 500' },
    { id: 'NASDAQ100', label: 'Nasdaq-100' },
    { id: 'DJIA', label: 'Dow Jones' },
    { id: 'SP400', label: 'MidCap 400' },
    { id: 'SP600', label: 'SmallCap 600' },
  ];

  // Debounced search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const results = await searchStocks(searchQuery, 12);
        setSearchResults(results);
        setShowDropdown(true);
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Click outside listener for dropdown
  useEffect(() => {
    function handleClickOutside(event) {
      if (searchRef.current && !searchRef.current.contains(event.target)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectResult = (symbol) => {
    onSelectSymbol(symbol);
    setSearchQuery('');
    setShowDropdown(false);
    if (onChangeView) onChangeView('ticker');
  };

  return (
    <header className="top-header">
      {/* Brand & Sidebar Toggle */}
      <div className="header-left-group">
        <button
          onClick={onToggleSidebar}
          className="header-sidebar-toggle-btn"
          title={isSidebarOpen ? "Collapse Sidebar" : "Expand Sidebar"}
        >
          {isSidebarOpen ? <X size={18} /> : <Menu size={18} />}
        </button>

        <div
          className="brand-section"
          onClick={() => {
            if (onChangeView) onChangeView('universe');
          }}
          title="Back to Market Universe"
        >
          <div className="brand-icon-box">
            <TrendingUp size={20} />
          </div>
          <div>
            <div className="brand-title">
              QuantPulse
              <span className="brand-badge">Market Intelligence</span>
            </div>
          </div>
        </div>

        {/* Breadcrumb Navigation when inside Stock Deep Dive */}
        {currentView === 'ticker' && (
          <div className="header-breadcrumbs">
            <button
              className="breadcrumb-back-btn"
              onClick={() => onChangeView && onChangeView('universe')}
              title={`Return to ${indexTitle} Universe Grid`}
            >
              <ArrowLeft size={14} />
              <span>{indexTitle} Grid</span>
            </button>
            <ChevronRight size={14} className="breadcrumb-divider" />
            <div className="breadcrumb-current-stock">
              <span className="stock-pill">{activeSymbol}</span>
            </div>
          </div>
        )}

        {/* Breadcrumb Navigation when inside Investor Profile */}
        {currentView === 'investors' && selectedInvestorId && (
          <div className="header-breadcrumbs">
            <button
              className="breadcrumb-back-btn"
              onClick={() => onSelectInvestor && onSelectInvestor(null)}
              title="Return to Profiles Directory"
            >
              <ArrowLeft size={14} />
              <span>Profiles Hub</span>
            </button>
            <ChevronRight size={14} className="breadcrumb-divider" />
            <div className="breadcrumb-current-stock">
              <span className="stock-pill" style={{ textTransform: 'capitalize' }}>
                {selectedInvestorId.replace(/-/g, ' ')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Global Search Bar (Untitled UI Command Palette Style) */}
      <div className="search-container" ref={searchRef}>
        <div className="search-input-wrapper">
          <Search size={15} color="var(--text-muted)" />
          <input
            type="text"
            className="search-input"
            placeholder="Search US tickers or companies (e.g. NVDA, AAPL, MSFT)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => searchResults.length > 0 && setShowDropdown(true)}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="search-clear-btn"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Autocomplete Dropdown */}
        {showDropdown && (
          <div className="search-results-dropdown">
            {isSearching ? (
              <div className="search-status-text">
                Searching 31,000+ US securities...
              </div>
            ) : searchResults.length === 0 ? (
              <div className="search-status-text">
                No matching stocks found for "{searchQuery}"
              </div>
            ) : (
              searchResults.map((item) => (
                <div
                  key={item.symbol}
                  className="search-result-item"
                  onClick={() => handleSelectResult(item.symbol)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span className="search-result-symbol">{item.symbol}</span>
                    <div>
                      <div className="search-result-name">{item.name}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-subtle)' }}>
                        {item.exchange_mic} {item.sector ? `• ${item.sector}` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    {item.current_price && (
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.85rem' }}>
                        {formatCurrency(item.current_price)}
                      </div>
                    )}
                    {item.market_capitalization && (
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {formatLargeNumber(item.market_capitalization)}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Right Controls: View Switcher & Benchmark Shortcuts */}
      <div className="header-right-group">
        {/* Dual View Mode Segmented Switcher using MUI ToggleButtonGroup */}
        <ToggleButtonGroup
          value={currentView}
          exclusive
          onChange={(e, newView) => {
            if (newView && onChangeView) onChangeView(newView);
          }}
          size="small"
          sx={{
            backgroundColor: '#f1f5f9',
            borderRadius: '8px',
            p: '2px',
            '& .MuiToggleButton-root': {
              border: 'none',
              borderRadius: '6px',
              px: 1.2,
              py: 0.5,
              fontSize: '0.78rem',
              fontWeight: 600,
              textTransform: 'none',
              color: '#64748b',
              gap: '6px',
              '&.Mui-selected': {
                backgroundColor: '#ffffff',
                color: '#2563eb',
                boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                '&:hover': {
                  backgroundColor: '#ffffff',
                },
              },
            },
          }}
        >
          <ToggleButton value="universe" title="Universe Bento Grid View">
            <LayoutGrid size={15} />
            <span>Universe Grid</span>
          </ToggleButton>
          <ToggleButton value="ticker" title="Stock Analytics Studio">
            <LineChart size={15} />
            <span>Stock Studio</span>
          </ToggleButton>
          <ToggleButton value="investors" title="Individual Profiles & Portfolios">
            <Users size={15} />
            <span>Profiles</span>
          </ToggleButton>
        </ToggleButtonGroup>

        {/* Benchmark Index Shortcuts using MUI Chips */}
        <div className="index-shortcuts">
          {benchmarkIndices.map((idx) => {
            const isSelected = selectedIndex === idx.id;
            return (
              <Chip
                key={idx.id}
                label={idx.label}
                clickable
                size="small"
                onClick={() => {
                  onSelectIndex(idx.id);
                  if (onChangeView) onChangeView('universe');
                }}
                color={isSelected ? "primary" : "default"}
                variant={isSelected ? "filled" : "outlined"}
                sx={{
                  fontWeight: 600,
                  fontSize: '0.75rem',
                  borderColor: isSelected ? 'transparent' : '#e2e8f0',
                }}
              />
            );
          })}
        </div>
      </div>
    </header>
  );
}
