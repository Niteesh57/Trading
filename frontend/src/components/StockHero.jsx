import React, { useState, useEffect, useRef } from 'react';
import { Chip } from '@mui/material';
import { Coins, Activity, TrendingUp, Zap, BarChart2, Star, Check, Plus, ChevronDown } from 'lucide-react';
import { AvatarLogo } from './untitledui/AvatarLogo';
import { MetricCard, TrendBadge } from './untitledui/MetricCard';
import { formatCurrency, formatPercent, formatLargeNumber, formatVolume } from '../utils/formatters';
import { StockHeroSkeleton } from './ui_layouts/GlassSkeleton';
import { useAuth } from '../context/AuthContext';
import { userPlatformService } from '../services/userPlatformService';

function StockHero({ overview, loading }) {
  const { isAuthenticated, openAuthModal } = useAuth();
  const currPrice = overview?.currentPrice;

  // Track real-time price tick flashes
  const [priceFlash, setPriceFlash] = useState(null);
  const prevPriceRef = useRef(currPrice);

  // Watchlist Quick-Action Dropdown state
  const [isWlOpen, setIsWlOpen] = useState(false);
  const [watchlists, setWatchlists] = useState([]);
  const [loadingWl, setLoadingWl] = useState(false);
  const [isCreatingWl, setIsCreatingWl] = useState(false);
  const [newWlName, setNewWlName] = useState('');
  const wlRef = useRef(null);

  useEffect(() => {
    if (prevPriceRef.current !== undefined && currPrice !== undefined && prevPriceRef.current !== currPrice) {
      if (currPrice > prevPriceRef.current) {
        setPriceFlash('up');
      } else {
        setPriceFlash('down');
      }
      const timer = setTimeout(() => setPriceFlash(null), 650);
      prevPriceRef.current = currPrice;
      return () => clearTimeout(timer);
    }
    prevPriceRef.current = currPrice;
  }, [currPrice]);

  // Click outside to close watchlist dropdown
  useEffect(() => {
    function handleOutside(e) {
      if (wlRef.current && !wlRef.current.contains(e.target)) {
        setIsWlOpen(false);
      }
    }
    if (isWlOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isWlOpen]);

  // Fetch watchlists when opening dropdown or when auth changes
  useEffect(() => {
    if (isAuthenticated && isWlOpen) {
      loadWatchlists();
    }
  }, [isAuthenticated, isWlOpen]);

  const loadWatchlists = async () => {
    if (!isAuthenticated) return;
    try {
      setLoadingWl(true);
      const data = await userPlatformService.getWatchlists();
      setWatchlists(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching watchlists in StockHero:', err);
    } finally {
      setLoadingWl(false);
    }
  };

  const handleToggleSymbol = async (wl) => {
    const sym = overview?.symbol;
    if (!sym) return;
    const isPresent = wl.symbols && wl.symbols.includes(sym);
    try {
      if (isPresent) {
        await userPlatformService.removeSymbol(wl.id, sym);
        setWatchlists(prev => prev.map(w => w.id === wl.id ? { ...w, symbols: w.symbols.filter(s => s !== sym) } : w));
      } else {
        await userPlatformService.addSymbol(wl.id, sym);
        setWatchlists(prev => prev.map(w => w.id === wl.id ? { ...w, symbols: [...(w.symbols || []), sym] } : w));
      }
    } catch (err) {
      console.error('Failed to toggle watchlist symbol:', err);
    }
  };

  const handleCreateWatchlist = async (e) => {
    e.preventDefault();
    if (!newWlName.trim()) return;
    try {
      const sym = overview?.symbol;
      const created = await userPlatformService.createWatchlist(newWlName.trim(), sym ? [sym] : []);
      setWatchlists(prev => [...prev, created]);
      setNewWlName('');
      setIsCreatingWl(false);
    } catch (err) {
      console.error('Failed to create watchlist:', err);
    }
  };

  if (loading || !overview) {
    return <StockHeroSkeleton />;
  }

  const isPositive = (overview.priceChange || 0) >= 0;
  const priceChangeText = `${isPositive ? '+' : ''}${formatCurrency(overview.priceChange)} (${formatPercent(overview.priceChangePct)})`;

  // 52-Week Range calculation
  const low52 = overview.fiftyTwoWeekLow;
  const high52 = overview.fiftyTwoWeekHigh;
  let rangePercent = 50;
  if (low52 && high52 && currPrice && high52 > low52) {
    rangePercent = Math.max(0, Math.min(100, ((currPrice - low52) / (high52 - low52)) * 100));
  }

  const symbol = overview.symbol || '';
  const isEquity = Boolean(symbol && !symbol.startsWith('^') && overview?.quoteType !== 'INDEX');
  const isBookmarked = watchlists.some(w => w.symbols && w.symbols.includes(symbol));

  // Safe fallback resolution for financial multiples
  const ttmPe = overview.trailingPE ?? overview.peRatio;
  const avgVol = overview.averageVolume ?? overview.avgVolume;

  return (
    <div className="modern-stock-hero glass-panel-elevated">
      {/* Top Banner: Balanced 3-Column Layout (Identity | Range Module | Price) */}
      <div className="hero-top-row">
        {/* 1. Left Column: Company Identity */}
        <div className="hero-identity-group">
          <AvatarLogo
            src={overview.logo_url}
            alt={overview.name}
            symbol={symbol}
            size={60}
            borderRadius={16}
          />

          <div className="hero-name-meta">
            <div className="hero-symbol-line">
              <h1 className="hero-symbol-title">{symbol}</h1>
              <Chip
                label={overview.exchange || 'US'}
                size="small"
                variant="outlined"
                sx={{
                  height: 22,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  borderColor: '#27272a',
                  background: '#141418',
                  color: '#e4e4e7',
                }}
              />
              {overview.marketCapTier && (
                <Chip
                  label={`${overview.marketCapTier} CAP`}
                  size="small"
                  variant="outlined"
                  sx={{
                    height: 22,
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    borderColor: '#3f3f46',
                    background: '#18181d',
                    color: '#ffffff',
                  }}
                />
              )}

              {/* Equities Quick-Action Watchlist Dropdown */}
              {isEquity && (
                <div ref={wlRef} style={{ position: 'relative', display: 'inline-block', marginLeft: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isAuthenticated) {
                        openAuthModal('login');
                        return;
                      }
                      setIsWlOpen(!isWlOpen);
                    }}
                    title={isBookmarked ? "Manage Watchlists" : "Add to Watchlist"}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      backgroundColor: isBookmarked ? '#ffffff' : '#18181b',
                      color: isBookmarked ? '#09090b' : '#a1a1aa',
                      border: isBookmarked ? '1px solid #ffffff' : '1px solid #27272a',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <Star size={11} fill={isBookmarked ? '#09090b' : 'none'} color={isBookmarked ? '#09090b' : '#a1a1aa'} />
                    <span>{isBookmarked ? 'Saved' : 'Watchlist'}</span>
                    <ChevronDown size={10} />
                  </button>

                  {/* Dropdown Popup */}
                  {isWlOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        zIndex: 1000,
                        minWidth: '220px',
                        backgroundColor: '#121212',
                        border: '1px solid #262626',
                        borderRadius: '10px',
                        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.75)',
                        padding: '8px',
                        backdropFilter: 'blur(16px)'
                      }}
                    >
                      <div style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        color: '#71717a',
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        padding: '4px 8px 6px 8px',
                        borderBottom: '1px solid #262626'
                      }}>
                        Save to Watchlist
                      </div>

                      <div style={{ maxHeight: '180px', overflowY: 'auto', padding: '4px 0' }}>
                        {loadingWl ? (
                          <div style={{ padding: '8px', fontSize: '0.74rem', color: '#71717a', textAlign: 'center' }}>
                            Loading watchlists...
                          </div>
                        ) : watchlists.length === 0 ? (
                          <div style={{ padding: '8px', fontSize: '0.74rem', color: '#71717a', textAlign: 'center' }}>
                            No watchlists created yet.
                          </div>
                        ) : (
                          watchlists.map(wl => {
                            const checked = wl.symbols && wl.symbols.includes(symbol);
                            return (
                              <div
                                key={wl.id}
                                onClick={() => handleToggleSymbol(wl)}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  padding: '6px 8px',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  fontSize: '0.76rem',
                                  color: checked ? '#ffffff' : '#d4d4d8',
                                  backgroundColor: checked ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
                                  transition: 'background-color 0.12s ease'
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1f1f1f'; }}
                                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = checked ? 'rgba(255, 255, 255, 0.05)' : 'transparent'; }}
                              >
                                <span style={{ fontWeight: checked ? 600 : 400 }}>{wl.name}</span>
                                {checked ? (
                                  <Check size={13} color="#ffffff" strokeWidth={2.5} />
                                ) : (
                                  <Plus size={12} color="#52525b" />
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Quick inline create watchlist */}
                      <div style={{ borderTop: '1px solid #262626', paddingTop: '6px', marginTop: '2px' }}>
                        {isCreatingWl ? (
                          <form onSubmit={handleCreateWatchlist} style={{ display: 'flex', gap: '4px', padding: '2px' }}>
                            <input
                              type="text"
                              value={newWlName}
                              onChange={(e) => setNewWlName(e.target.value)}
                              placeholder="Watchlist name..."
                              autoFocus
                              style={{
                                flex: 1,
                                padding: '4px 8px',
                                backgroundColor: '#18181b',
                                border: '1px solid #3f3f46',
                                borderRadius: '4px',
                                color: '#ffffff',
                                fontSize: '0.72rem',
                                outline: 'none'
                              }}
                            />
                            <button
                              type="submit"
                              style={{
                                padding: '4px 8px',
                                backgroundColor: '#ffffff',
                                color: '#000000',
                                border: 'none',
                                borderRadius: '4px',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              Add
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setIsCreatingWl(true)}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '5px 8px',
                              borderRadius: '6px',
                              border: 'none',
                              backgroundColor: 'transparent',
                              color: '#a1a1aa',
                              fontSize: '0.72rem',
                              cursor: 'pointer',
                              textAlign: 'left'
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.color = '#ffffff'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.color = '#a1a1aa'; }}
                          >
                            <Plus size={12} />
                            <span>Create new watchlist</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="hero-company-name">{overview.name}</div>

            <div className="hero-chips-row">
              {overview.sector && overview.sector !== 'N/A' && (
                <Chip
                  label={overview.sector}
                  size="small"
                  sx={{
                    height: 22,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    background: '#141418',
                    color: '#a1a1aa',
                    border: '1px solid #27272a',
                  }}
                />
              )}
              {overview.industry && overview.industry !== 'N/A' && (
                <Chip
                  label={overview.industry}
                  size="small"
                  sx={{
                    height: 22,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    background: '#141418',
                    color: '#a1a1aa',
                    border: '1px solid #27272a',
                  }}
                />
              )}
            </div>
          </div>
        </div>

        {/* 2. Center Column: Market Range & Intraday Position Module (fills center void) */}
        {low52 && high52 && (
          <div className="hero-center-range-module">
            <div className="hero-range-glass-card">
              {/* Range Card Header */}
              <div className="range-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className="range-indicator-beacon" />
                  <span className="range-label-title">52-Week Market Position</span>
                </div>
                <span className="range-pct-badge">{rangePercent.toFixed(0)}% of 52W</span>
              </div>

              {/* Range Slider Track with Frosted Glass Disc */}
              <div className="range-track-container">
                <div className="range-track-bg" />
                <div
                  className="range-track-fill"
                  style={{ width: `${rangePercent}%` }}
                />
                <div
                  className="range-track-disc"
                  style={{ left: `${rangePercent}%` }}
                  title={`Current: ${formatCurrency(currPrice)}`}
                />
              </div>

              {/* Endpoints & Context Row */}
              <div className="range-endpoints-row">
                <div className="range-endpoint-item low">
                  <span className="range-endpoint-lbl">52W LOW</span>
                  <span className="range-endpoint-val">{formatCurrency(low52)}</span>
                </div>

                {overview.dayLow && overview.dayHigh && (
                  <div className="range-endpoint-item day-range-badge" title="Intraday session range">
                    <span className="range-endpoint-lbl">DAY RANGE</span>
                    <span className="range-endpoint-val-day">
                      {formatCurrency(overview.dayLow)} – {formatCurrency(overview.dayHigh)}
                    </span>
                  </div>
                )}

                <div className="range-endpoint-item high">
                  <span className="range-endpoint-lbl">52W HIGH</span>
                  <span className="range-endpoint-val">{formatCurrency(high52)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. Right Column: Real-Time Price & Momentum Badge */}
        <div className="hero-pricing-column">
          <div className="hero-price-display">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.45rem' }}>
              <span className="hero-price-label">Real-Time Price (USD)</span>
              {overview.isLive && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '0.62rem',
                    fontWeight: 700,
                    color: '#10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    padding: '1px 6px',
                    borderRadius: '10px',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    letterSpacing: '0.04em',
                  }}
                  title="Live real-time market stream active"
                >
                  <span
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      backgroundColor: '#10b981',
                      boxShadow: '0 0 6px #10b981',
                    }}
                  />
                  LIVE
                </span>
              )}
            </div>

            <div
              className="hero-current-price-val"
              style={{
                transition: 'color 0.25s ease, text-shadow 0.25s ease',
                color: priceFlash === 'up' ? '#10b981' : priceFlash === 'down' ? '#ef4444' : undefined,
                textShadow: priceFlash === 'up' ? '0 0 12px rgba(16, 185, 129, 0.4)' : priceFlash === 'down' ? '0 0 12px rgba(239, 68, 68, 0.4)' : undefined,
              }}
            >
              {formatCurrency(overview.currentPrice)}
            </div>

            {overview.priceChange !== null && overview.priceChange !== undefined && (
              <TrendBadge
                value={priceChangeText}
                isPositive={isPositive}
                size="md"
              />
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Key Metric Stat Cards with Apple iOS-style squircle icons */}
      <div className="hero-metrics-grid">
        <MetricCard
          label="Market Capitalization"
          value={overview.marketCap ? formatLargeNumber(overview.marketCap) : '—'}
          icon={Coins}
          iconVariant="blue"
        />

        <MetricCard
          label="P/E Ratio (TTM)"
          value={ttmPe ? ttmPe.toFixed(2) : '—'}
          icon={Activity}
          iconVariant="purple"
        />

        <MetricCard
          label="Forward P/E"
          value={overview.forwardPE ? overview.forwardPE.toFixed(2) : '—'}
          icon={TrendingUp}
          iconVariant="green"
        />

        <MetricCard
          label="Beta (Volatility)"
          value={overview.beta ? overview.beta.toFixed(2) : '—'}
          icon={Zap}
          iconVariant="amber"
        />

        <MetricCard
          label="Average Volume (3M)"
          value={avgVol ? formatVolume(avgVol) : '—'}
          icon={BarChart2}
          iconVariant="cyan"
        />
      </div>
    </div>
  );
}

export default React.memo(StockHero);

