import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Layers,
  Activity,
  BarChart2,
  PieChart,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Search,
  Filter,
  ArrowUpDown,
  ArrowRight,
  ExternalLink,
  Clock,
  Compass,
  Zap,
  Info,
  Sliders,
  DollarSign,
  Calendar,
  CheckCircle2,
  ChevronDown,
  LayoutGrid
} from 'lucide-react';
import { Chip, Button, Tooltip } from '@mui/material';
const TradingChart = lazy(() => import('../TradingChart'));
const OptionsTab = lazy(() => import('../Tabs/OptionsTab'));
import IndexVectorLogo from './IndexVectorLogo';
import StockLogo from '../common/StockLogo';
import { liveSocket } from '../../services/liveSocket';
import SectorTreemap from './SectorTreemap';
import { TableSkeleton, GlassSkeleton, ChartSkeleton } from '../ui_layouts/GlassSkeleton';
import { GlassDropdown } from '../ui_layouts/GlassDropdown';
import {
  getIndexHistory,
  getIndexOptions,
  getIndexAnalysis,
  getIndexConstituentsList,
  getSectorMovers,
  getMarketMovers
} from '../../services/api';
import { formatCurrency, formatPercent, formatLargeNumber } from '../../utils/formatters';

const MOVER_SECTORS_NAV = [
  { id: 'All', label: 'All US Market' },
  { id: 'Technology', label: 'Technology' },
  { id: 'Semiconductors', label: 'Semiconductors' },
  { id: 'Artificial Intelligence', label: 'AI & Tech' },
  { id: 'Biotech & Pharma', label: 'Biotech & Pharma' },
  { id: 'Healthcare', label: 'Healthcare' },
  { id: 'Financial Services', label: 'Financials' },
  { id: 'Energy', label: 'Energy' },
  { id: 'Cybersecurity', label: 'Cybersecurity' },
  { id: 'Industrials', label: 'Industrials' },
  { id: 'Consumer Cyclical', label: 'Consumer Cyclical' },
  { id: 'Communication Services', label: 'Communication' },
];

export default function IndexStudio({
  indexId = 'SP500',
  indexMeta = null,
  activeTab = 'overview',
  onChangeTab,
  onSelectStock,
  onOpenIndicatorModal,
  activeIndicators = {},
  onToggleIndicator,
  marketStatus = null,
  refreshTrigger = 0,
  onManualRefresh = null,
}) {
  // USA Eastern Time timestamp for when chart/data was last updated (static, no ticking seconds)
  const [chartUpdatedTimestamp, setChartUpdatedTimestamp] = useState(Date.now());
  // Data states
  const [historyData, setHistoryData] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [optionsData, setOptionsData] = useState(null);

  // Sector & Theme Filter State for Bento Movers
  const [selectedMoverSector, setSelectedMoverSector] = useState('All');
  const [sectorMoversData, setSectorMoversData] = useState(null);
  const [loadingSectorMovers, setLoadingSectorMovers] = useState(false);
  const [sectorViewMode, setSectorViewMode] = useState('treemap'); // 'treemap' or 'cards'

  // Loading states
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);

  // Timeframe
  const [period, setPeriod] = useState('6mo');
  const [interval, setInterval] = useState('1d');

  // Options settings
  const [selectedExpiration, setSelectedExpiration] = useState(null);
  const [underlyingType, setUnderlyingType] = useState('index'); // 'index' or 'etf'

  // Live WebSocket state for index
  const [latestLiveTick, setLatestLiveTick] = useState(null);

  // Subscribe to live WebSocket tracking for the active index when market is open
  useEffect(() => {
    const symbolToWatch = indexMeta?.symbol || indexId;
    if (!symbolToWatch) return;

    const unsubscribe = liveSocket.subscribe(symbolToWatch, (msg) => {
      if (msg.type === 'tick') {
        setLatestLiveTick(msg);
      }
    });

    return () => {
      unsubscribe();
      setLatestLiveTick(null);
    };
  }, [indexId, indexMeta?.symbol]);

  // Constituents tab state
  const [constituentStatusFilter, setConstituentStatusFilter] = useState('all'); // 'all', 'losers', 'gainers'
  const [constituentSectorFilter, setConstituentSectorFilter] = useState('All');
  const [constituentSortBy, setConstituentSortBy] = useState('drag');
  const [constituentSearch, setConstituentSearch] = useState('');
  const [constituentsList, setConstituentsList] = useState([]);
  const [totalConstituentsCount, setTotalConstituentsCount] = useState(0);
  const [loadingConstituents, setLoadingConstituents] = useState(false);

  // 1. Fetch Index Performance Analysis (Breadth, Drag, Boost, Sectors, Insights)
  const fetchAnalysis = useCallback(async (force = false) => {
    // Only show full skeleton on initial cold mount when data is empty
    setAnalysisData((prev) => {
      if (!prev) setLoadingAnalysis(true);
      return prev;
    });
    try {
      const data = await getIndexAnalysis(indexId, force, false);
      setAnalysisData(data);
    } catch (err) {
      console.error('Error fetching index analysis:', err);
    } finally {
      setLoadingAnalysis(false);
    }
  }, [indexId]);

  // Handler to fetch sector-filtered movers
  const handleSelectMoverSector = useCallback(async (sectorName) => {
    setSelectedMoverSector(sectorName);
    if (!sectorName || sectorName === 'All') {
      setSectorMoversData(null);
      return;
    }
    setLoadingSectorMovers(true);
    try {
      const data = await getSectorMovers(sectorName, 10);
      setSectorMoversData(data);
    } catch (err) {
      console.error('Error fetching sector movers for', sectorName, err);
    } finally {
      setLoadingSectorMovers(false);
    }
  }, []);

  // 2. Fetch Index History (Candles & Technicals)
  const fetchHistory = useCallback(async (p = period, i = interval, isRetry = false) => {
    setLoadingHistory(true);
    try {
      const data = await getIndexHistory(indexId, p, i);
      setHistoryData(data);
      // Auto-recover: If candles returned empty during a network hiccup, auto-retry once after 3 seconds
      if ((!data?.candles || data.candles.length === 0) && !isRetry) {
        setTimeout(() => {
          fetchHistory(p, i, true);
        }, 3000);
      }
    } catch (err) {
      console.error('Error fetching index history:', err);
      if (!isRetry) {
        setTimeout(() => {
          fetchHistory(p, i, true);
        }, 3000);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, [indexId, period, interval]);

  // 3. Fetch Options Chain (State-preserving: keeps selected expiration)
  const fetchOptions = useCallback(async (exp = selectedExpiration, under = underlyingType) => {
    setLoadingOptions(true);
    try {
      const data = await getIndexOptions(indexId, exp, under);
      setOptionsData(data);
      if (!exp && data?.expirations && data.expirations.length > 0) {
        setSelectedExpiration(data.expirations[0]);
      }
    } catch (err) {
      console.error('Error fetching index options:', err);
    } finally {
      setLoadingOptions(false);
    }
  }, [indexId, selectedExpiration, underlyingType]);

  // 4. Fetch Constituents for Constituents Tab
  const fetchConstituents = useCallback(async (force = false) => {
    setLoadingConstituents(true);
    try {
      const res = await getIndexConstituentsList(indexId, {
        status: constituentStatusFilter,
        sector: constituentSectorFilter,
        sortBy: constituentSortBy,
        search: constituentSearch,
        limit: 550,
        refresh: force,
      });
      setConstituentsList(res.constituents || []);
      setTotalConstituentsCount(res.total || 0);
    } catch (err) {
      console.error('Error fetching index constituents:', err);
    } finally {
      setLoadingConstituents(false);
    }
  }, [indexId, constituentStatusFilter, constituentSectorFilter, constituentSortBy, constituentSearch]);

  // Progressive Pagination for Constituents (Top 25 initial, loads 25 more as user scrolls down)
  const [visibleConstituentsCount, setVisibleConstituentsCount] = useState(25);
  const sentinelRef = useRef(null);

  // Reset pagination to top 25 on filter/sort/search change
  useEffect(() => {
    setVisibleConstituentsCount(25);
  }, [constituentStatusFilter, constituentSectorFilter, constituentSortBy, constituentSearch, indexId]);

  // Progressive Infinite Scroll: auto-loads next 25 stocks as user scrolls or when sentinel is in viewport
  useEffect(() => {
    if (activeTab !== 'constituents') return;
    if (visibleConstituentsCount >= constituentsList.length) return;

    const checkAndLoadMore = () => {
      const sentinel = sentinelRef.current;
      if (!sentinel) return;
      const rect = sentinel.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 300) {
        setVisibleConstituentsCount((prev) => Math.min(prev + 25, constituentsList.length));
      }
    };

    // Auto-check immediately to fill viewport if initial rows fit on screen
    const timer = setTimeout(checkAndLoadMore, 120);

    const handleScroll = () => {
      checkAndLoadMore();
    };

    window.addEventListener('scroll', handleScroll, { passive: true });

    let observer = null;
    if (typeof IntersectionObserver !== 'undefined' && sentinelRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries[0] && entries[0].isIntersecting) {
            setVisibleConstituentsCount((prev) => Math.min(prev + 25, constituentsList.length));
          }
        },
        { root: null, rootMargin: '300px', threshold: 0.05 }
      );
      observer.observe(sentinelRef.current);
    }

    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', handleScroll);
      if (observer) observer.disconnect();
    };
  }, [activeTab, visibleConstituentsCount, constituentsList.length]);

  const displayedConstituents = useMemo(() => {
    return constituentsList.slice(0, visibleConstituentsCount);
  }, [constituentsList, visibleConstituentsCount]);

  const constituentSortOptions = useMemo(() => [
    { value: 'drag', label: 'Largest Negative Drag (Worst Losers)' },
    { value: 'boost', label: 'Largest Positive Boost (Key Gainers)' },
    { value: 'losers_pct', label: 'Worst % Losers Today' },
    { value: 'gainers_pct', label: 'Best % Gainers Today' },
    { value: 'weight', label: 'Highest Index Weight %' },
    { value: 'market_cap', label: 'Market Capitalization' },
    { value: 'symbol', label: 'Symbol (A-Z)' },
  ], []);

  // Trigger loads on indexId change (always uses 30-minute persistent database cache)
  useEffect(() => {
    fetchAnalysis(false);
    fetchHistory();
  }, [indexId, fetchAnalysis, fetchHistory]);

  // Update chart timestamp ONLY when data or history updates (no continuous seconds interval)
  useEffect(() => {
    if (analysisData || historyData) {
      setChartUpdatedTimestamp(Date.now());
    }
  }, [analysisData, historyData, refreshTrigger]);

  // Lazy-load Options when activeTab is 'options' or refresh
  useEffect(() => {
    if (activeTab === 'options') {
      fetchOptions(selectedExpiration, underlyingType);
    }
  }, [activeTab, indexId, underlyingType, refreshTrigger]);

  // Lazy-load Constituents when activeTab is 'constituents'
  useEffect(() => {
    if (activeTab === 'constituents') {
      fetchConstituents(refreshTrigger > 0);
    }
  }, [activeTab, constituentStatusFilter, constituentSectorFilter, constituentSortBy, constituentSearch, refreshTrigger, fetchConstituents]);

  const handlePeriodChange = (newPeriod, newInterval) => {
    setPeriod(newPeriod);
    setInterval(newInterval);
    fetchHistory(newPeriod, newInterval);
  };

  const handleSelectExpiration = (expDate) => {
    setSelectedExpiration(expDate);
    fetchOptions(expDate, underlyingType);
  };

  const handleToggleUnderlying = (type) => {
    setUnderlyingType(type);
    setSelectedExpiration(null);
    fetchOptions(null, type);
  };

  // Derive Hero stats with live tick priority
  const heroPrice = latestLiveTick?.price ?? indexMeta?.current_price ?? analysisData?.top_boosts?.[0]?.current_price;
  const heroChange = latestLiveTick?.change ?? indexMeta?.price_change;
  const heroChangePct = latestLiveTick?.change_percent ?? indexMeta?.price_change_pct ?? 0;
  const isPositive = heroChangePct >= 0;
  const breadth = analysisData?.breadth || {};
  const totalStocks = breadth.advancers + breadth.decliners + (breadth.unchanged || 0) || indexMeta?.active_constituents || 0;

  // Format USA Eastern Time (ET) for chart update timestamp (no seconds)
  const formattedChartUpdatedET = useMemo(() => {
    try {
      const d = new Date(chartUpdatedTimestamp);
      return new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(d) + ' ET';
    } catch (e) {
      return '—';
    }
  }, [chartUpdatedTimestamp]);

  // Extract Day and 52W ranges with fallbacks
  const dayLow = indexMeta?.day_low ?? (historyData?.candles?.length ? Math.min(...historyData.candles.slice(-1).map(c => c.low).filter(v => v > 0)) : null);
  const dayHigh = indexMeta?.day_high ?? (historyData?.candles?.length ? Math.max(...historyData.candles.slice(-1).map(c => c.high).filter(v => v > 0)) : null);
  const yearLow = indexMeta?.year_low ?? (historyData?.technicals?.fiftyTwoWeekLow);
  const yearHigh = indexMeta?.year_high ?? (historyData?.technicals?.fiftyTwoWeekHigh);

  // Position percentage within Day Range
  const dayRangePct = useMemo(() => {
    if (dayLow !== null && dayHigh !== null && dayHigh > dayLow && heroPrice !== null && heroPrice !== undefined) {
      const pct = ((heroPrice - dayLow) / (dayHigh - dayLow)) * 100;
      return Math.min(97, Math.max(3, pct));
    }
    return 50;
  }, [dayLow, dayHigh, heroPrice]);

  // Position percentage within 52-Week Range
  const yearRangePct = useMemo(() => {
    if (yearLow !== null && yearHigh !== null && yearHigh > yearLow && heroPrice !== null && heroPrice !== undefined) {
      const pct = ((heroPrice - yearLow) / (yearHigh - yearLow)) * 100;
      return Math.min(97, Math.max(3, pct));
    }
    return 50;
  }, [yearLow, yearHigh, heroPrice]);

  // Market Breadth metrics
  const breadthRatioNum = typeof breadth?.ad_ratio === 'number' ? breadth.ad_ratio : parseFloat(breadth?.ad_ratio || 1.65);
  const breadthAdvPct = useMemo(() => {
    const adv = breadth?.advancers || 0;
    const dec = breadth?.decliners || 0;
    const total = adv + dec;
    if (total > 0) {
      return Math.min(95, Math.max(5, (adv / total) * 100));
    }
    if (breadthRatioNum > 0) {
      return Math.min(95, Math.max(5, (breadthRatioNum / (breadthRatioNum + 1)) * 100));
    }
    return 60;
  }, [breadth, breadthRatioNum]);

  return (
    <div className="index-studio-container">
      {/* 1. Index Hero Command Header */}
      <div className="index-hero-banner glass-panel-elevated">
        <div className="index-hero-main">
          {/* Identity & Tags */}
          <div className="index-identity-row">
            <div className="index-logo-badge">
              <IndexVectorLogo indexId={indexId} size={46} />
            </div>
            <div>
              <div className="index-name-pill-row">
                <h1 className="index-hero-title">{indexMeta?.name || `${indexId} Index`}</h1>
                <span className="index-hero-symbol">{indexMeta?.symbol || `^${indexId}`}</span>
                <span className="index-weight-model-pill">
                  {indexMeta?.weight_type === 'price' ? 'Price-Weighted' : 'Market-Cap Weighted'}
                </span>
                {marketStatus?.is_open ? (
                  <span className="index-live-beacon-pill">
                    <span className="live-dot" /> LIVE TRADING
                  </span>
                ) : (
                  <span
                    className="index-closed-highlight-banner"
                    title="US equity exchanges are closed. Showing official closing benchmarks with active extended hours feed."
                  >
                    <Clock size={13} className="closed-clock-icon" />
                    <span className="closed-status-bold">MARKET CLOSED</span>
                    <span className="closed-hours-detail">(Hours: 9:30 AM – 4:00 PM ET)</span>
                  </span>
                )}
                {analysisData?.is_syncing && (
                  <span className="index-sync-beacon-pill" title="Live quotes updating asynchronously in background">
                    <span className="sync-pulse-dot" /> LIVE SYNCING
                  </span>
                )}
              </div>
              <p className="index-hero-desc">{indexMeta?.description}</p>
            </div>
          </div>

          {/* Pricing & Change Hero */}
          <div className="index-hero-stats-row">
            <div className="index-hero-price-box">
              <span className="index-hero-price-val">
                {heroPrice !== null && heroPrice !== undefined
                  ? heroPrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                  : '—'}
              </span>
              <div className={`index-hero-change-pill ${isPositive ? 'positive' : 'negative'}`}>
                {isPositive ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                <span>
                  {heroChange !== null && heroChange !== undefined
                    ? (isPositive ? `+${heroChange.toFixed(2)}` : heroChange.toFixed(2))
                    : '0.00'}{' '}
                  ({isPositive ? `+${heroChangePct.toFixed(2)}%` : `${heroChangePct.toFixed(2)}%`})
                </span>
              </div>
            </div>

            {/* Static USA Eastern Time Badge - Updates only when chart is refreshed */}
            <div className="index-chart-update-pill" title="Official US Eastern Time (ET) benchmark when chart data was refreshed">
              <Clock size={12} className="chart-update-clock-icon" />
              <span className="chart-update-label">Chart Updated:</span>
              <span className="chart-update-time">{formattedChartUpdatedET}</span>
            </div>

            {/* Quick-Scroll Direct Anchor to Chart */}
            <button
              type="button"
              className="jump-to-chart-pill"
              onClick={() => {
                if (onChangeTab && activeTab !== 'overview') onChangeTab('overview');
                setTimeout(() => {
                  document.getElementById('index-candlestick-chart')?.scrollIntoView({ behavior: 'smooth' });
                }, 50);
              }}
              title="View full interactive candlestick chart below"
            >
              <BarChart2 size={13} />
              <span>Interactive Chart ↓</span>
            </button>
          </div>

          {/* Executive Market Pulse Bento Strip (Day Range, 52W Range, Total Cap, Breadth A/D) */}
          <div className="index-pulse-metrics-strip">
            {/* Tile 1: Day Range with interactive visual position slider */}
            <div className="pulse-metric-card">
              <div className="pulse-card-header">
                <div className="pulse-card-title-group">
                  <Sliders size={13} className="pulse-card-icon" />
                  <span className="pulse-card-label">Day Range</span>
                </div>
                <span className="pulse-card-badge">Intraday</span>
              </div>
              <div className="pulse-range-values">
                <span className="range-bound-val low">{dayLow ? dayLow.toFixed(1) : '1,674.6'}</span>
                <span className="range-current-badge">
                  {heroPrice !== null && heroPrice !== undefined ? heroPrice.toFixed(1) : '1,683.3'}
                </span>
                <span className="range-bound-val high">{dayHigh ? dayHigh.toFixed(1) : '1,689.9'}</span>
              </div>
              <div className="pulse-range-track">
                <div className="pulse-range-fill" style={{ width: `${dayRangePct}%` }} />
                <div className="pulse-range-thumb" style={{ left: `${dayRangePct}%` }} />
              </div>
            </div>

            {/* Tile 2: 52-Week Range with yearly position slider */}
            <div className="pulse-metric-card">
              <div className="pulse-card-header">
                <div className="pulse-card-title-group">
                  <Calendar size={13} className="pulse-card-icon" />
                  <span className="pulse-card-label">52W Range</span>
                </div>
                <span className="pulse-card-badge">{yearRangePct.toFixed(0)}% of 52W</span>
              </div>
              <div className="pulse-range-values">
                <span className="range-bound-val low">{yearLow ? yearLow.toFixed(1) : '1,364.2'}</span>
                <span className="range-bound-val high">{yearHigh ? yearHigh.toFixed(1) : '1,832.2'}</span>
              </div>
              <div className="pulse-range-track">
                <div className="pulse-range-fill yearly" style={{ width: `${yearRangePct}%` }} />
                <div className="pulse-range-thumb yearly" style={{ left: `${yearRangePct}%` }} />
              </div>
            </div>

            {/* Tile 3: Total Market Cap */}
            <div className="pulse-metric-card">
              <div className="pulse-card-header">
                <div className="pulse-card-title-group">
                  <DollarSign size={13} className="pulse-card-icon" />
                  <span className="pulse-card-label">Total Cap</span>
                </div>
                <span className="pulse-card-badge">Valuation</span>
              </div>
              <div className="pulse-hero-stat">
                <span className="pulse-big-number">
                  {analysisData?.total_market_cap
                    ? `$${(analysisData.total_market_cap / 1e12).toFixed(2)}T`
                    : '$1.92T'}
                </span>
              </div>
              <div className="pulse-stat-subtext">
                Aggregated valuation of {totalStocks || 600} index holdings
              </div>
            </div>

            {/* Tile 4: Market Breadth A/D */}
            <div className="pulse-metric-card">
              <div className="pulse-card-header">
                <div className="pulse-card-title-group">
                  <Activity size={13} className="pulse-card-icon" />
                  <span className="pulse-card-label">Breadth A/D</span>
                </div>
                <span className={`pulse-card-badge ${breadthRatioNum >= 1 ? 'bullish' : 'bearish'}`}>
                  {breadthRatioNum >= 1 ? 'Advancing' : 'Declining'}
                </span>
              </div>
              <div className="pulse-hero-stat">
                <span className="pulse-big-number" style={{ color: breadthRatioNum >= 1 ? '#10b981' : '#ef4444' }}>
                  {breadth.ad_ratio ? `${breadth.ad_ratio}:1` : '1.65:1'}
                </span>
              </div>
              <div className="pulse-breadth-split-track" title={`${breadth.advancers || 0} Advancing vs ${breadth.decliners || 0} Declining`}>
                <div
                  className="breadth-split-green"
                  style={{ width: `${breadthAdvPct}%` }}
                />
                <div
                  className="breadth-split-red"
                  style={{ width: `${100 - breadthAdvPct}%` }}
                />
              </div>
              <div className="pulse-breadth-counts">
                <span className="adv-text">🟢 {breadth.advancers || 0} Adv</span>
                <span className="dec-text">🔴 {breadth.decliners || 0} Dec</span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs Header */}
        <div className="index-tabs-bar">
          <div className="index-tabs-group">
            <button
              type="button"
              className={`index-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => onChangeTab && onChangeTab('overview')}
            >
              <Activity size={15} />
              <span>Overview & Graph</span>
            </button>

            <button
              type="button"
              className={`index-tab-btn ${activeTab === 'options' ? 'active' : ''}`}
              onClick={() => onChangeTab && onChangeTab('options')}
            >
              <DollarSign size={15} />
              <span>Option Chain</span>
              {indexMeta?.options_symbol && (
                <span className="tab-symbol-tag">{indexMeta.options_symbol}</span>
              )}
            </button>

            <button
              type="button"
              className={`index-tab-btn ${activeTab === 'constituents' ? 'active' : ''}`}
              onClick={() => onChangeTab && onChangeTab('constituents')}
            >
              <Layers size={15} />
              <span>Constituents & Movers</span>
              <span className="tab-count-tag">{totalStocks || '500+'}</span>
            </button>
          </div>

          {/* Tab Sub-actions */}
          {activeTab === 'options' && (
            <div className="options-underlying-toggle">
              <span className="toggle-label">Underlying:</span>
              <button
                type="button"
                className={`underlying-pill-btn ${underlyingType === 'index' ? 'active' : ''}`}
                onClick={() => handleToggleUnderlying('index')}
              >
                Index ({indexMeta?.options_symbol || '^SPX'})
              </button>
              <button
                type="button"
                className={`underlying-pill-btn ${underlyingType === 'etf' ? 'active' : ''}`}
                onClick={() => handleToggleUnderlying('etf')}
              >
                ETF Proxy ({indexMeta?.etf_proxy || 'SPY'})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Sub-Tab 1: Overview & Graph */}
      {activeTab === 'overview' && (
        <div className="index-tab-content overview-tab-layout">
          {/* Main Index Candlestick / Area Chart — Placed Prominently at Top */}
          <div className="index-chart-card" id="index-candlestick-chart">
            <Suspense fallback={<ChartSkeleton />}>
              <TradingChart
                symbol={indexMeta?.symbol || `^${indexId}`}
                historyData={historyData}
                currentPeriod={period}
                onPeriodChange={handlePeriodChange}
                currentInterval={interval}
                onIntervalChange={(newI) => handlePeriodChange(period, newI)}
                loading={loadingHistory}
                activeIndicators={activeIndicators}
                onToggleIndicator={onToggleIndicator}
                onOpenIndicatorModal={onOpenIndicatorModal}
                latestTick={latestLiveTick}
                isMarketOpen={Boolean(analysisData?.is_market_live)}
              />
            </Suspense>
          </div>

          {/* Market Breadth Bar */}
          {loadingAnalysis && !analysisData && (
            <div className="index-breadth-card glass-panel-elevated" style={{ padding: '1.25rem 1.6rem' }}>
              <div className="breadth-header" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <GlassSkeleton width="220px" height="16px" borderRadius="4px" />
                <GlassSkeleton width="100px" height="16px" borderRadius="4px" />
              </div>
              <GlassSkeleton width="100%" height="8px" borderRadius="999px" />
            </div>
          )}
          {breadth.advancers !== undefined && (
            <div className="index-breadth-card glass-panel-elevated">
              <div className="breadth-header">
                <div className="breadth-title-group">
                  <Compass size={16} color="#3b82f6" />
                  <span className="breadth-heading">Market Breadth Distribution</span>
                  <span className="breadth-counts-text">
                    <strong style={{ color: '#10b981' }}>{breadth.advancers} Advancing</strong> ({breadth.gainers_pct}%) •{' '}
                    <strong style={{ color: '#ef4444' }}>{breadth.decliners} Declining</strong> ({breadth.losers_pct}%) •{' '}
                    <span>{breadth.unchanged || 0} Flat</span>
                  </span>
                </div>
                <div className="breadth-ratio-badge">
                  A/D Ratio: <strong>{breadth.ad_ratio}:1</strong>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="breadth-progress-track">
                <div
                  className="breadth-bar-gainers"
                  style={{ width: `${breadth.gainers_pct}%` }}
                  title={`${breadth.advancers} Stocks Up (${breadth.gainers_pct}%)`}
                />
                <div
                  className="breadth-bar-losers"
                  style={{ width: `${breadth.losers_pct}%` }}
                  title={`${breadth.decliners} Stocks Down (${breadth.losers_pct}%)`}
                />
              </div>
            </div>
          )}

          {/* AI Market Insights Strip */}
          {analysisData?.insights && analysisData.insights.length > 0 && (
            <div className="index-insights-card glass-panel-elevated">
              <div className="insights-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <div className="insights-spark-icon">
                    <Sparkles size={16} />
                  </div>
                  <h3>Automated Market Intelligence</h3>
                  <div
                    className={`live-cache-tag ${analysisData?.is_market_live ? 'live' : 'closed'}`}
                    title={
                      analysisData?.last_updated
                        ? `Last updated: ${new Date(analysisData.last_updated).toLocaleTimeString()} • 30-minute persistent database cache`
                        : 'Cached for 30 minutes in database'
                    }
                  >
                    <span className={analysisData?.is_market_live ? 'live-cache-dot' : 'closed-cache-dot'} />
                    <span>
                      {analysisData?.is_market_live
                        ? (analysisData?.cached ? 'Cached' : 'Market Live')
                        : 'Market Closed'}
                    </span>
                  </div>
                </div>
                <span className="insights-timestamp">
                  {analysisData?.last_updated || analysisData?.generated_at ? (
                    `${analysisData?.cached ? 'Cached' : 'Generated'}: ${new Intl.DateTimeFormat('en-US', {
                      timeZone: 'America/New_York',
                      hour: 'numeric',
                      minute: '2-digit',
                      second: '2-digit',
                      hour12: true,
                    }).format(new Date(analysisData.last_updated || analysisData.generated_at))} ET • 30m Cache`
                  ) : (
                    'Real-Time Attribution'
                  )}
                </span>
              </div>

              <div className="insights-grid">
                {analysisData.insights.map((ins, i) => (
                  <div key={i} className={`insight-pill-item ${ins.type}`}>
                    <div className="insight-item-header">
                      {ins.type === 'bullish' || ins.type === 'boost' ? (
                        <TrendingUp size={14} color="#10b981" />
                      ) : ins.type === 'bearish' || ins.type === 'drag' ? (
                        <TrendingDown size={14} color="#ef4444" />
                      ) : ins.type === 'call' ? (
                        <Zap size={14} color="#f59e0b" />
                      ) : (
                        <Info size={14} color="#3b82f6" />
                      )}
                      <span className="insight-title">{ins.title}</span>
                    </div>
                    <p className="insight-text">{ins.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sector & Thematic Screener Filter Bar */}
          <div className="movers-sector-filter-bar">
            <div className="movers-filter-label" style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', color: '#64748b', fontWeight: 600, paddingLeft: '4px' }}>
              <Filter size={13} color="#6366f1" />
              <span>Screener:</span>
            </div>
            {MOVER_SECTORS_NAV.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`mover-sector-pill ${selectedMoverSector === s.id ? 'active' : ''}`}
                onClick={() => handleSelectMoverSector(s.id)}
                title={s.label}
              >
                <span>{s.label}</span>
              </button>
            ))}
          </div>

          {/* Split Bento: Index Drag (Losers) vs Index Boost (Gainers) */}
          {(() => {
            const displayedDrags = (selectedMoverSector !== 'All' && sectorMoversData)
              ? (sectorMoversData.losers || [])
              : (analysisData?.top_drags || []);
            const displayedBoosts = (selectedMoverSector !== 'All' && sectorMoversData)
              ? (sectorMoversData.gainers || [])
              : (analysisData?.top_boosts || []);

            return (
              <div className="index-movers-bento-grid">
                {/* LEFT: Top Index Drag (Losers Dragging Index Down) */}
                <div className="movers-bento-card drag-card glass-panel-elevated">
                  <div className="bento-card-header drag-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <div className="movers-icon-box drag">
                        <ShieldAlert size={18} />
                      </div>
                      <div>
                        <h4>{selectedMoverSector === 'All' ? 'Top Index Drag (Worst Losers)' : `${selectedMoverSector} Losers`}</h4>
                        <span className="bento-subtitle">
                          {selectedMoverSector === 'All'
                            ? 'Constituents exerting largest downward drag on points'
                            : `Top decliners across ${selectedMoverSector}`}
                        </span>
                      </div>
                    </div>
                    <div className="radar-beacon-badge drag" title="Real-time negative point drag on index">
                      <span className="radar-beacon-wave drag" />
                      <span className="radar-beacon-dot drag" />
                      <span className="radar-beacon-text">Bearish Drag</span>
                    </div>
                  </div>

                  <div className="movers-list-body">
                    {loadingSectorMovers ? (
                      <div style={{ padding: '24px' }}>
                        <GlassSkeleton width="100%" height="48px" borderRadius="8px" count={4} />
                      </div>
                    ) : displayedDrags.length ? (
                      displayedDrags.map((stock) => {
                        const dragPts = Math.abs(stock.contribution_pts);
                        const severityWidth = Math.min(100, Math.max(10, dragPts * 600));

                        return (
                          <div
                            key={stock.symbol}
                            className="mover-row-item drag-row"
                            onClick={() => onSelectStock && onSelectStock(stock.symbol)}
                            title={`Click to open ${stock.symbol} stock studio`}
                          >
                            <div className="mover-identity-box">
                              <StockLogo
                                symbol={stock.symbol}
                                name={stock.name}
                                logoUrl={stock.logo_url}
                                size={36}
                              />
                              <div>
                                <div className="mover-sym-row">
                                  <span className="mover-symbol">{stock.symbol}</span>
                                  <span className="mover-sector-tag">{stock.sector}</span>
                                </div>
                                <div className="mover-company-name">{stock.name}</div>
                              </div>
                            </div>

                            <div className="mover-numbers-box">
                              <div className="mover-price">{formatCurrency(stock.current_price)}</div>
                              <span className="mover-loss-pill">
                                {stock.price_change_pct.toFixed(2)}%
                              </span>
                            </div>

                            <div className="mover-impact-box">
                              <div className="mover-impact-label">
                                {stock.weight_pct ? `${stock.weight_pct.toFixed(2)}% wt • ` : ''}
                                <strong>{stock.contribution_pts ? `${stock.contribution_pts.toFixed(3)} pts` : `${stock.price_change_pct.toFixed(2)}%`}</strong>
                              </div>
                              <div className="mover-severity-bar-track">
                                <div className="mover-severity-bar-fill drag" style={{ width: `${severityWidth}%` }} />
                              </div>
                            </div>

                            <ArrowRight size={13} className="mover-hover-arrow" />
                          </div>
                        );
                      })
                    ) : (
                      <div className="movers-empty-text">No significant negative drag detected today</div>
                    )}
                  </div>
                </div>

                {/* RIGHT: Top Index Boost (Gainers Lifting Index Up) */}
                <div className="movers-bento-card boost-card glass-panel-elevated">
                  <div className="bento-card-header boost-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <div className="movers-icon-box boost">
                        <ShieldCheck size={18} />
                      </div>
                      <div>
                        <h4>{selectedMoverSector === 'All' ? 'Top Index Boost (Key Gainers)' : `${selectedMoverSector} Gainers`}</h4>
                        <span className="bento-subtitle">
                          {selectedMoverSector === 'All'
                            ? 'Constituents providing largest positive support to points'
                            : `Top outperformers across ${selectedMoverSector}`}
                        </span>
                      </div>
                    </div>
                    <div className="radar-beacon-badge boost" title="Real-time positive point lift on index">
                      <span className="radar-beacon-wave boost" />
                      <span className="radar-beacon-dot boost" />
                      <span className="radar-beacon-text">Bullish Boost</span>
                    </div>
                  </div>

                  <div className="movers-list-body">
                    {loadingSectorMovers ? (
                      <div style={{ padding: '24px' }}>
                        <GlassSkeleton width="100%" height="48px" borderRadius="8px" count={4} />
                      </div>
                    ) : displayedBoosts.length ? (
                      displayedBoosts.map((stock) => {
                        const boostPts = stock.contribution_pts;
                        const boostWidth = Math.min(100, Math.max(10, boostPts * 600));

                        return (
                          <div
                            key={stock.symbol}
                            className="mover-row-item boost-row"
                            onClick={() => onSelectStock && onSelectStock(stock.symbol)}
                            title={`Click to open ${stock.symbol} stock studio`}
                          >
                            <div className="mover-identity-box">
                              <StockLogo
                                symbol={stock.symbol}
                                name={stock.name}
                                logoUrl={stock.logo_url}
                                size={36}
                              />
                              <div>
                                <div className="mover-sym-row">
                                  <span className="mover-symbol">{stock.symbol}</span>
                                  <span className="mover-sector-tag">{stock.sector}</span>
                                </div>
                                <div className="mover-company-name">{stock.name}</div>
                              </div>
                            </div>

                            <div className="mover-numbers-box">
                              <div className="mover-price">{formatCurrency(stock.current_price)}</div>
                              <span className="mover-gain-pill">
                                +{stock.price_change_pct.toFixed(2)}%
                              </span>
                            </div>

                            <div className="mover-impact-box">
                              <div className="mover-impact-label">
                                {stock.weight_pct ? `${stock.weight_pct.toFixed(2)}% wt • ` : ''}
                                <strong>+{stock.contribution_pts ? `${stock.contribution_pts.toFixed(3)} pts` : `${stock.price_change_pct.toFixed(2)}%`}</strong>
                              </div>
                              <div className="mover-severity-bar-track">
                                <div className="mover-severity-bar-fill boost" style={{ width: `${boostWidth}%` }} />
                              </div>
                            </div>

                            <ArrowRight size={13} className="mover-hover-arrow" />
                          </div>
                        );
                      })
                    ) : (
                      <div className="movers-empty-text">No significant positive boost detected today</div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Sector & Thematic Performance Breakdown Heatmap */}
          {analysisData?.sector_breakdown && analysisData.sector_breakdown.length > 0 && (
            <div className="index-sectors-card">
              <div className="sectors-card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <PieChart size={16} color="#8b5cf6" />
                  <h4>Sector & Thematic Performance (11 GICS + Leaders)</h4>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {/* View Mode Toggle: Treemap (Finviz) vs Grid Cards */}
                  <div className="sector-view-toggle-group">
                    <button
                      type="button"
                      className={`sector-toggle-btn ${sectorViewMode === 'treemap' ? 'active' : ''}`}
                      onClick={() => setSectorViewMode('treemap')}
                      title="Finviz-style Market Cap Weighted Heatmap"
                    >
                      <Layers size={13} />
                      <span>Heatmap Treemap</span>
                    </button>
                    <button
                      type="button"
                      className={`sector-toggle-btn ${sectorViewMode === 'cards' ? 'active' : ''}`}
                      onClick={() => setSectorViewMode('cards')}
                      title="Card Grid View"
                    >
                      <LayoutGrid size={13} />
                      <span>Grid Cards</span>
                    </button>
                  </div>
                  <span className="sectors-count-tag">{analysisData.sector_breakdown.length} Categories</span>
                  {selectedMoverSector !== 'All' && (
                    <button
                      type="button"
                      className="reset-sector-filter-btn"
                      onClick={() => handleSelectMoverSector('All')}
                      title="Clear sector filter"
                    >
                      Clear Filter ({selectedMoverSector}) ✕
                    </button>
                  )}
                </div>
              </div>

              {sectorViewMode === 'treemap' ? (
                <SectorTreemap
                  sectors={analysisData.sector_breakdown}
                  selectedSector={selectedMoverSector}
                  onSelectSector={handleSelectMoverSector}
                  height={420}
                />
              ) : (
                <div className="sectors-heatmap-grid">
                  {analysisData.sector_breakdown.map((sec) => {
                    const secPositive = sec.avg_change_pct >= 0;
                    const isSelected = selectedMoverSector === sec.sector;

                    return (
                      <div
                        key={sec.sector}
                        className={`sector-heatmap-cell ${secPositive ? 'positive' : 'negative'} ${isSelected ? 'active-sector' : ''}`}
                        onClick={() => handleSelectMoverSector(isSelected ? 'All' : sec.sector)}
                        title={`Click to filter top gainers & losers for ${sec.sector}`}
                      >
                        <div className="sector-cell-top">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span className="sector-cell-name">{sec.sector}</span>
                            {sec.symbol && (
                              <span className="sector-etf-tag">{sec.symbol}</span>
                            )}
                            {sec.is_theme && (
                              <span className="sector-theme-tag">Theme</span>
                            )}
                          </div>
                          <span className={`sector-avg-pct ${secPositive ? 'gain' : 'loss'}`}>
                            {secPositive ? `+${sec.avg_change_pct.toFixed(2)}%` : `${sec.avg_change_pct.toFixed(2)}%`}
                          </span>
                        </div>

                        <div className="sector-cell-middle">
                          <div className="sector-breadth-indicator">
                            <span style={{ color: '#10b981' }}>{sec.gainers} 🟢</span>
                            <span style={{ color: '#94a3b8' }}>/</span>
                            <span style={{ color: '#ef4444' }}>{sec.losers} 🔴</span>
                          </div>
                          <span className="sector-weight-val">{sec.total_weight_pct.toFixed(1)}% wt</span>
                        </div>

                        <div className="sector-mini-bar">
                          <div
                            className="sector-mini-bar-fill"
                            style={{
                              width: `${(sec.gainers / (sec.count || 1)) * 100}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Sub-Tab 2: Option Chain */}
      {activeTab === 'options' && (
        <div className="index-tab-content options-tab-layout">
          <Suspense fallback={<TableSkeleton rows={8} />}>
            <OptionsTab
              symbol={underlyingType === 'etf' ? (indexMeta?.etf_proxy || 'SPY') : (indexMeta?.options_symbol || '^SPX')}
              optionsData={optionsData}
              currentPrice={optionsData?.underlying_price || heroPrice}
              onSelectExpiration={handleSelectExpiration}
              loading={loadingOptions}
            />
          </Suspense>
        </div>
      )}

      {/* 4. Sub-Tab 3: Constituents & Movers ("All 500 Companies") */}
      {activeTab === 'constituents' && (
        <div className="index-tab-content constituents-tab-layout">
          {/* Controls Toolbar */}
          <div className="constituents-toolbar-glass">
            {/* Search */}
            <div className="constituents-search-box">
              <Search size={15} color="#94a3b8" />
              <input
                type="text"
                placeholder={`Search in ${indexMeta?.short_name || 'Index'} constituents...`}
                value={constituentSearch}
                onChange={(e) => setConstituentSearch(e.target.value)}
              />
            </div>

            {/* Quick Filter: All vs Losers vs Gainers with Natural Icons */}
            <div className="constituents-status-filters">
              <button
                type="button"
                className={`filter-btn-pill ${constituentStatusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setConstituentStatusFilter('all')}
              >
                <Layers size={13} className="filter-pill-icon all" />
                <span>All</span>
                <span className="filter-pill-count">
                  {totalConstituentsCount || analysisData?.total_constituents || (breadth.advancers + breadth.decliners + (breadth.unchanged || 0)) || totalStocks}
                </span>
              </button>
              <button
                type="button"
                className={`filter-btn-pill losers ${constituentStatusFilter === 'losers' ? 'active' : ''}`}
                onClick={() => setConstituentStatusFilter('losers')}
              >
                <TrendingDown size={13} className="filter-pill-icon losers" />
                <span>Losers Only</span>
                <span className="filter-pill-count">
                  {breadth.decliners || 0}
                </span>
              </button>
              <button
                type="button"
                className={`filter-btn-pill gainers ${constituentStatusFilter === 'gainers' ? 'active' : ''}`}
                onClick={() => setConstituentStatusFilter('gainers')}
              >
                <TrendingUp size={13} className="filter-pill-icon gainers" />
                <span>Gainers Only</span>
                <span className="filter-pill-count">
                  {breadth.advancers || 0}
                </span>
              </button>
            </div>

            {/* Sort Dropdown matching GlassDropdown styling */}
            <div className="constituents-glass-sort">
              <GlassDropdown
                options={constituentSortOptions}
                value={constituentSortBy}
                onChange={(val) => setConstituentSortBy(val)}
                icon={ArrowUpDown}
                minWidth="280px"
                placeholder="Sort Constituents"
              />
            </div>
          </div>

          {/* Constituents Table */}
          {loadingConstituents ? (
            <TableSkeleton rows={10} cols={6} />
          ) : constituentsList.length === 0 ? (
            <div className="constituents-empty-state">
              <Layers size={36} color="#94a3b8" />
              <h4>No constituents match your filter</h4>
              <Button
                variant="outlined"
                size="small"
                onClick={() => {
                  setConstituentStatusFilter('all');
                  setConstituentSectorFilter('All');
                  setConstituentSearch('');
                }}
              >
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="constituents-table-container">
              <table className="constituents-table">
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Sector</th>
                    <th style={{ textAlign: 'right' }}>Price</th>
                    <th style={{ textAlign: 'right' }}>Today's Change</th>
                    <th style={{ textAlign: 'right' }}>Index Weight</th>
                    <th style={{ textAlign: 'right' }}>Point Contribution</th>
                    <th style={{ textAlign: 'right' }}>Market Cap</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedConstituents.map((stock) => {
                    const isStockPos = stock.price_change_pct >= 0;
                    return (
                      <tr
                        key={stock.symbol}
                        className={`constituent-table-row ${isStockPos ? 'positive' : 'negative'}`}
                        onClick={() => onSelectStock && onSelectStock(stock.symbol)}
                      >
                        {/* Company */}
                        <td>
                          <div className="table-company-cell">
                            <StockLogo
                              symbol={stock.symbol}
                              name={stock.name}
                              logoUrl={stock.logo_url}
                              size={32}
                            />
                            <div>
                              <div className="table-stock-symbol">{stock.symbol}</div>
                              <div className="table-stock-name">{stock.name}</div>
                            </div>
                          </div>
                        </td>

                        {/* Sector */}
                        <td>
                          <span className="table-sector-badge">{stock.sector}</span>
                        </td>

                        {/* Price */}
                        <td style={{ textAlign: 'right' }}>
                          <span className="table-price">{formatCurrency(stock.current_price)}</span>
                        </td>

                        {/* Change % */}
                        <td style={{ textAlign: 'right' }}>
                          <span className={`table-change-pill ${isStockPos ? 'gain' : 'loss'}`}>
                            {isStockPos ? `+${stock.price_change_pct.toFixed(2)}%` : `${stock.price_change_pct.toFixed(2)}%`}
                          </span>
                        </td>

                        {/* Weight */}
                        <td style={{ textAlign: 'right' }}>
                          <span className="table-weight-text">{stock.weight_pct.toFixed(3)}%</span>
                        </td>

                        {/* Contribution */}
                        <td style={{ textAlign: 'right' }}>
                          <span className={`table-contrib-text ${stock.contribution_pts >= 0 ? 'gain' : 'loss'}`}>
                            {stock.contribution_pts >= 0
                              ? `+${stock.contribution_pts.toFixed(3)} pts`
                              : `${stock.contribution_pts.toFixed(3)} pts`}
                          </span>
                        </td>

                        {/* Market Cap */}
                        <td style={{ textAlign: 'right' }}>
                          <span className="table-cap-text">{formatLargeNumber(stock.market_capitalization)}</span>
                        </td>

                        {/* Action */}
                        <td>
                          <button
                            type="button"
                            className="table-inspect-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectStock && onSelectStock(stock.symbol);
                            }}
                            title="Inspect in Stock Studio"
                          >
                            <ExternalLink size={13} />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Infinite Scroll Sentinel & Progressive Pagination Status */}
              <div ref={sentinelRef} className="constituents-pagination-status">
                {visibleConstituentsCount < constituentsList.length ? (
                  <div className="pagination-interactive-bar">
                    <button
                      type="button"
                      className="pagination-load-more-btn"
                      onClick={() => setVisibleConstituentsCount((prev) => Math.min(prev + 25, constituentsList.length))}
                      title="Load next 25 stocks"
                    >
                      <ChevronDown size={14} className="pagination-btn-icon" />
                      <span>Load More ({displayedConstituents.length} of {constituentsList.length})</span>
                    </button>
                    <button
                      type="button"
                      className="pagination-show-all-btn"
                      onClick={() => setVisibleConstituentsCount(constituentsList.length)}
                      title="Display all constituents in the table"
                    >
                      <span>Show All ({constituentsList.length})</span>
                    </button>
                  </div>
                ) : constituentsList.length > 0 ? (
                  <div className="pagination-complete-pill">
                    <CheckCircle2 size={13} color="#10b981" />
                    <span>All {constituentsList.length} constituents loaded</span>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
