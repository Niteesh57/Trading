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
  ArrowLeft,
  ChevronRight,
  Sparkles,
  Users,
  Activity,
  Calendar
} from 'lucide-react';
import { searchStocks } from '../services/api';
import { formatCurrency, formatPercent, formatLargeNumber } from '../utils/formatters';
import { Chip } from '@mui/material';
import { GlacialSwitch } from './ui_layouts/GlacialSwitch';
import AppleHourIndicator from './AppleHourIndicator';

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
  onGoBack,
  backTarget = null,
  canGoBack = false,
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

  // View switcher options for GlacialSwitch
  const viewOptions = [
    { value: 'indices',   label: 'Indices',       icon: Activity },
    { value: 'calendar',  label: 'Events & News', icon: Calendar },
    { value: 'universe',  label: 'Universe',      icon: LayoutGrid },
    { value: 'investors', label: 'Profiles', icon: Users },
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
  };

  // Determine effective view for the switch (collapse 'ticker' into its parent context, highlight nothing)
  const switchValue = ['indices', 'universe', 'investors', 'calendar'].includes(currentView) ? currentView : null;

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
            </div>
          </div>
        </div>

        {/* Breadcrumb Navigation when inside Stock Deep Dive */}
        {currentView === 'ticker' && (
          <div className="header-breadcrumbs">
            <button
              className="breadcrumb-back-btn"
              onClick={onGoBack}
              title={backTarget?.label ? `Return to ${backTarget.label}` : 'Return to previous view'}
            >
              <ArrowLeft size={14} />
              <span>{backTarget?.label || 'Back'}</span>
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
              onClick={onGoBack}
              title={backTarget?.label ? `Return to ${backTarget.label}` : 'Return to Profiles Directory'}
            >
              <ArrowLeft size={14} />
              <span>{backTarget?.label || 'Profiles Hub'}</span>
            </button>
            <ChevronRight size={14} className="breadcrumb-divider" />
            <div className="breadcrumb-current-stock">
              <span className="stock-pill" style={{ textTransform: 'capitalize' }}>
                {selectedInvestorId.replace(/-/g, ' ')}
              </span>
            </div>
          </div>
        )}

        {/* Breadcrumb Navigation when in other views and has history to go back to */}
        {currentView !== 'ticker' && !(currentView === 'investors' && selectedInvestorId) && canGoBack && backTarget && (
          <div className="header-breadcrumbs">
            <button
              className="breadcrumb-back-btn"
              onClick={onGoBack}
              title={`Return to ${backTarget.label}`}
            >
              <ArrowLeft size={14} />
              <span>{backTarget.label}</span>
            </button>
          </div>
        )}
      </div>

      {/* Global Search Bar (Glacial Frosted Command Palette Style) */}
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

      {/* Right Controls: AppleHourIndicator + GlacialSwitch View Switcher + Benchmark Index Pills */}
      <div className="header-right-group">
        {/* Apple Dynamic Hourly Gradient Pill (Auto-cycles every hour) */}
        <AppleHourIndicator />

        {/* ── Tactile Glass Sliding View Switcher (Image 1 style) ── */}
        <GlacialSwitch
          options={viewOptions}
          value={switchValue}
          onChange={(val) => {
            if (val && onChangeView) onChangeView(val);
          }}
          mode="segment"
          size="sm"
          accentColor="blue"
        />

        {/* Benchmark Index Shortcuts — glacial glass pills */}
        <div className="index-shortcuts">
          {benchmarkIndices.map((idx) => {
            const isSelected = selectedIndex === idx.id && currentView === 'indices';
            return (
              <Chip
                key={idx.id}
                label={idx.label}
                clickable
                size="small"
                onClick={() => {
                  onSelectIndex(idx.id);
                  if (onChangeView) onChangeView('indices');
                }}
                color={isSelected ? "primary" : "default"}
                variant={isSelected ? "filled" : "outlined"}
                sx={{
                  fontWeight: 600,
                  fontSize: '0.75rem',
                  borderColor: isSelected ? 'transparent' : 'rgba(226,232,240,0.75)',
                  background: isSelected
                    ? undefined
                    : 'rgba(255,255,255,0.75)',
                  backdropFilter: 'blur(10px)',
                  transition: 'all 0.18s ease',
                }}
              />
            );
          })}
        </div>
      </div>
    </header>
  );
}
