import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Header from './components/Header';
import StockHero from './components/StockHero';
import WatchlistSidebar from './components/WatchlistSidebar';
import TradingChart from './components/TradingChart';
import UniverseGrid from './components/UniverseGrid';
import IndicatorModalCenter from './components/IndicatorModalCenter';
import InvestorsHub from './components/Investors/InvestorsHub';
import TopIndicesBar from './components/Indices/TopIndicesBar';
import IndexStudio from './components/Indices/IndexStudio';
import MarketCalendar from './components/Calendar/MarketCalendar';
import { IosGlassIcon } from './components/ui_layouts/IosGlassIcon';

import OverviewTab from './components/Tabs/OverviewTab';
import OptionsTab from './components/Tabs/OptionsTab';
import FinancialsTab from './components/Tabs/FinancialsTab';
import AnalystsTab from './components/Tabs/AnalystsTab';
import NewsTab from './components/Tabs/NewsTab';
import HoldersTab from './components/Tabs/HoldersTab';

import {
  getTickerHistory,
  getTickerOverview,
  getTickerOptions,
  getTickerFinancials,
  getTickerAnalysts,
  getTickerNews,
  getTickerHolders,
  getIndexConstituents,
  getStocksByTier,
  getIndicesSummary,
  getMarketStatus
} from './services/api';

import {
  Activity,
  Layers,
  FileText,
  Target,
  Newspaper,
  ShieldCheck,
  LayoutGrid
} from 'lucide-react';

// Helper to restore initial application state from URL search params or localStorage on refresh
function getInitialState() {
  let urlParams = null;
  try {
    urlParams = new URLSearchParams(window.location.search);
  } catch (e) {
    // ignore
  }

  const read = (urlKey, storageKey, fallback) => {
    if (urlParams && urlParams.has(urlKey)) {
      const v = urlParams.get(urlKey);
      if (v) return v;
    }
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored !== null && stored !== undefined && stored !== '') {
        return stored;
      }
    } catch (e) {
      // ignore
    }
    return fallback;
  };

  // If a ticker is explicitly given in URL or last saved view was ticker/studio, open directly in deep-dive studio
  const hasUrlSymbol = urlParams && (urlParams.has('symbol') || urlParams.has('ticker'));
  const hasUrlInvestor = urlParams && urlParams.has('investor');
  const storedView = (() => {
    try {
      return localStorage.getItem('quantpulse_current_view');
    } catch (e) {
      return null;
    }
  })();

  // Determine initial view: 'indices', 'universe', 'ticker', 'investors', or 'calendar'
  let defaultView = 'indices';
  if (hasUrlInvestor || storedView === 'investors') {
    defaultView = 'investors';
  } else if (hasUrlSymbol || storedView === 'ticker') {
    defaultView = 'ticker';
  } else if (storedView) {
    defaultView = storedView;
  } else {
    // Once per day: load the market events calendar on initial load of the day
    try {
      let todayStr;
      try {
        todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
      } catch (err) {
        todayStr = new Date().toISOString().slice(0, 10);
      }
      const lastSeenCalDate = localStorage.getItem('quantpulse_calendar_first_seen_date');
      if (lastSeenCalDate !== todayStr) {
        defaultView = 'calendar';
        localStorage.setItem('quantpulse_calendar_first_seen_date', todayStr);
      }
    } catch (e) {
      // ignore
    }
  }

  return {
    symbol: (read('symbol', 'quantpulse_active_symbol', 'NVDA') || 'NVDA').toUpperCase(),
    view: read('view', 'quantpulse_current_view', defaultView),
    tab: read('tab', 'quantpulse_active_tab', 'overview'),
    indexTab: read('indexTab', 'quantpulse_index_tab', 'overview'),
    index: read('index', 'quantpulse_selected_index', 'SP500'),
    tier: read('tier', 'quantpulse_selected_tier', 'MEGA'),
    sector: read('sector', 'quantpulse_selected_sector', 'All'),
    navSection: read('section', 'quantpulse_nav_section', 'indices'),
    period: read('period', 'quantpulse_current_period', '6mo'),
    interval: read('interval', 'quantpulse_current_interval', '1d'),
    investor: read('investor', 'quantpulse_selected_investor', null),
  };
}

export default function App() {
  // Load initial persistent state
  const [initial] = useState(getInitialState);

  // Current view: 'universe' (Discovery grid), 'ticker' (Stock studio), or 'investors' (Profiles & portfolios)
  const [currentView, setCurrentView] = useState(initial.view);

  const [activeSymbol, setActiveSymbol] = useState(initial.symbol);
  const [selectedIndex, setSelectedIndex] = useState(initial.index);
  const [selectedTier, setSelectedTier] = useState(initial.tier);
  const [selectedSector, setSelectedSector] = useState(initial.sector);
  const [navSection, setNavSection] = useState(initial.navSection);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Selected Investor ID for Profiles deep-dive
  const [selectedInvestorId, setSelectedInvestorId] = useState(initial.investor);

  // Indicator Center Modal (MUI / Untitled UI style centered dialog)
  const [isIndicatorModalOpen, setIsIndicatorModalOpen] = useState(false);

  // Active Technical Indicators across the app (None active by default)
  const [activeIndicators, setActiveIndicators] = useState({});

  // Timeframe: 6mo by default
  const [currentPeriod, setCurrentPeriod] = useState(initial.period);
  const [currentInterval, setCurrentInterval] = useState(initial.interval);

  // Active Tab in Stock Studio
  const [activeTab, setActiveTab] = useState(initial.tab);

  // Active Tab in Index Studio ('overview', 'options', 'constituents')
  const [indexStudioTab, setIndexStudioTab] = useState(initial.indexTab);

  // Top Indices Data & 1-Minute Live Polling Engine
  const [indicesSummary, setIndicesSummary] = useState([]);
  const [marketStatus, setMarketStatus] = useState(null);
  const [isRefreshingIndices, setIsRefreshingIndices] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [secondsUntilRefresh, setSecondsUntilRefresh] = useState(60);
  const [indicesRefreshTrigger, setIndicesRefreshTrigger] = useState(0);

  // Load summary and market status
  const loadIndicesData = useCallback(async () => {
    try {
      const [summaryRes, statusRes] = await Promise.all([
        getIndicesSummary(),
        getMarketStatus(),
      ]);
      setIndicesSummary(summaryRes.indices || []);
      setMarketStatus(statusRes);
    } catch (err) {
      console.error('Failed to load indices summary:', err);
    }
  }, []);

  useEffect(() => {
    loadIndicesData();
  }, [loadIndicesData]);

  const handleManualRefreshIndices = useCallback(async () => {
    setIsRefreshingIndices(true);
    try {
      await loadIndicesData();
      setIndicesRefreshTrigger((prev) => prev + 1);
      setSecondsUntilRefresh(60);
    } finally {
      setIsRefreshingIndices(false);
    }
  }, [loadIndicesData]);

  // 1-minute auto-refresh countdown
  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const timer = setInterval(() => {
      setSecondsUntilRefresh((prev) => {
        if (prev <= 1) {
          handleManualRefreshIndices();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoRefreshEnabled, handleManualRefreshIndices]);

  const activeIndexMeta = useMemo(() => {
    return indicesSummary.find((i) => i.index_id === selectedIndex) || null;
  }, [indicesSummary, selectedIndex]);

  // Synchronize state changes to URL query string and localStorage so refresh restores everything
  useEffect(() => {
    try {
      // 1. Save to localStorage for instant reload persistence
      localStorage.setItem('quantpulse_active_symbol', activeSymbol);
      localStorage.setItem('quantpulse_current_view', currentView);
      localStorage.setItem('quantpulse_active_tab', activeTab);
      localStorage.setItem('quantpulse_index_tab', indexStudioTab);
      localStorage.setItem('quantpulse_selected_index', selectedIndex);
      localStorage.setItem('quantpulse_selected_tier', selectedTier);
      localStorage.setItem('quantpulse_selected_sector', selectedSector);
      localStorage.setItem('quantpulse_nav_section', navSection);
      localStorage.setItem('quantpulse_current_period', currentPeriod);
      localStorage.setItem('quantpulse_current_interval', currentInterval);
      if (selectedInvestorId) {
        localStorage.setItem('quantpulse_selected_investor', selectedInvestorId);
      } else {
        localStorage.removeItem('quantpulse_selected_investor');
      }

      // 2. Reflect in URL parameters without causing page reload
      const params = new URLSearchParams();
      if (activeSymbol) params.set('symbol', activeSymbol);
      if (currentView) params.set('view', currentView);
      if (currentView === 'ticker' && activeTab) params.set('tab', activeTab);
      if (currentView === 'indices' && indexStudioTab) params.set('indexTab', indexStudioTab);
      if (currentView === 'investors' && selectedInvestorId) params.set('investor', selectedInvestorId);
      if (selectedIndex && selectedIndex !== 'SP500') params.set('index', selectedIndex);
      if (selectedTier && selectedTier !== 'MEGA') params.set('tier', selectedTier);
      if (selectedSector && selectedSector !== 'All') params.set('sector', selectedSector);
      if (navSection && navSection !== 'indices') params.set('section', navSection);
      if (currentPeriod && currentPeriod !== '6mo') params.set('period', currentPeriod);

      const queryString = params.toString();
      const newUrl = `${window.location.pathname}${queryString ? `?${queryString}` : ''}${window.location.hash}`;

      if (window.location.search !== (queryString ? `?${queryString}` : '')) {
        window.history.replaceState(null, '', newUrl);
      }
    } catch (err) {
      console.warn('Failed to sync state to URL/localStorage:', err);
    }
  }, [activeSymbol, currentView, activeTab, indexStudioTab, selectedIndex, selectedTier, selectedSector, navSection, currentPeriod, currentInterval, selectedInvestorId]);

  // Handle browser Back / Forward history navigation
  useEffect(() => {
    const handlePopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const sym = params.get('symbol') || params.get('ticker');
        const view = params.get('view');
        const tab = params.get('tab');
        const iTab = params.get('indexTab');
        const idx = params.get('index');
        const tier = params.get('tier');
        const sec = params.get('sector');
        const navSec = params.get('section');
        const per = params.get('period');
        const inv = params.get('investor');

        if (sym && sym.toUpperCase() !== activeSymbol) setActiveSymbol(sym.toUpperCase());
        if (view && view !== currentView) setCurrentView(view);
        if (tab && tab !== activeTab) setActiveTab(tab);
        if (iTab && iTab !== indexStudioTab) setIndexStudioTab(iTab);
        if (idx && idx !== selectedIndex) setSelectedIndex(idx);
        if (tier && tier !== selectedTier) setSelectedTier(tier);
        if (sec && sec !== selectedSector) setSelectedSector(sec);
        if (navSec && navSec !== navSection) setNavSection(navSec);
        if (per && per !== currentPeriod) setCurrentPeriod(per);
        if (inv !== selectedInvestorId) setSelectedInvestorId(inv);
      } catch (e) {
        console.warn('Error handling popstate:', e);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeSymbol, currentView, activeTab, indexStudioTab, selectedIndex, selectedTier, selectedSector, navSection, currentPeriod, selectedInvestorId]);

  // Universe Grid Stocks State
  const [universeStocks, setUniverseStocks] = useState([]);
  const [loadingUniverse, setLoadingUniverse] = useState(false);

  // Ticker Data states
  const [overview, setOverview] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [optionsData, setOptionsData] = useState(null);
  const [financials, setFinancials] = useState(null);
  const [analystData, setAnalystData] = useState(null);
  const [newsData, setNewsData] = useState(null);
  const [holdersData, setHoldersData] = useState(null);

  // Loading states
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingFinancials, setLoadingFinancials] = useState(false);
  const [loadingAnalysts, setLoadingAnalysts] = useState(false);
  const [loadingNews, setLoadingNews] = useState(false);
  const [loadingHolders, setLoadingHolders] = useState(false);

  // 1. Fetch Universe Stocks whenever selectedIndex or selectedTier or navSection changes
  useEffect(() => {
    let isCancelled = false;

    async function loadUniverseData() {
      setLoadingUniverse(true);
      try {
        if (navSection === 'tiers') {
          const res = await getStocksByTier(selectedTier, 700);
          if (!isCancelled) {
            setUniverseStocks(res.stocks || []);
          }
        } else {
          // Default to indices
          const res = await getIndexConstituents(selectedIndex || 'SP500', 700);
          if (!isCancelled) {
            setUniverseStocks(res.constituents || []);
          }
        }
      } catch (err) {
        console.error('Error loading universe constituents:', err);
      } finally {
        if (!isCancelled) setLoadingUniverse(false);
      }
    }

    loadUniverseData();
    return () => { isCancelled = true; };
  }, [selectedIndex, selectedTier, navSection]);

  // 2. Fetch Overview & History whenever activeSymbol changes
  useEffect(() => {
    let isCancelled = false;

    async function loadCoreData() {
      setLoadingOverview(true);
      setLoadingHistory(true);
      setOverview(null);
      setHistoryData(null);
      // Reset dependent tab data
      setOptionsData(null);
      setFinancials(null);
      setAnalystData(null);
      setNewsData(null);
      setHoldersData(null);

      try {
        const [ov, hist] = await Promise.all([
          getTickerOverview(activeSymbol),
          getTickerHistory(activeSymbol, currentPeriod, currentInterval),
        ]);
        if (!isCancelled) {
          setOverview(ov);
          setHistoryData(hist);
        }
      } catch (err) {
        console.error('Error loading core ticker data:', err);
      } finally {
        if (!isCancelled) {
          setLoadingOverview(false);
          setLoadingHistory(false);
        }
      }
    }

    loadCoreData();
    return () => { isCancelled = true; };
  }, [activeSymbol]);

  // 3. Fetch History when Period or Interval changes
  const handlePeriodChange = useCallback(async (period, interval) => {
    setCurrentPeriod(period);
    setCurrentInterval(interval);
    setLoadingHistory(true);
    try {
      const hist = await getTickerHistory(activeSymbol, period, interval);
      setHistoryData(hist);
    } catch (err) {
      console.error('Error fetching period history:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [activeSymbol]);

  // 4. Lazy-load Tab Data based on activeTab
  useEffect(() => {
    let isCancelled = false;

    async function loadTabData() {
      if (activeTab === 'options' && !optionsData) {
        setLoadingOptions(true);
        try {
          const res = await getTickerOptions(activeSymbol);
          if (!isCancelled) setOptionsData(res);
        } catch (err) {
          console.error('Failed to load options:', err);
        } finally {
          if (!isCancelled) setLoadingOptions(false);
        }
      } else if (activeTab === 'financials' && !financials) {
        setLoadingFinancials(true);
        try {
          const res = await getTickerFinancials(activeSymbol);
          if (!isCancelled) setFinancials(res);
        } catch (err) {
          console.error('Failed to load financials:', err);
        } finally {
          if (!isCancelled) setLoadingFinancials(false);
        }
      } else if (activeTab === 'analysts' && !analystData) {
        setLoadingAnalysts(true);
        try {
          const res = await getTickerAnalysts(activeSymbol);
          if (!isCancelled) setAnalystData(res);
        } catch (err) {
          console.error('Failed to load analysts:', err);
        } finally {
          if (!isCancelled) setLoadingAnalysts(false);
        }
      } else if (activeTab === 'news' && !newsData) {
        setLoadingNews(true);
        try {
          const res = await getTickerNews(activeSymbol);
          if (!isCancelled) setNewsData(res);
        } catch (err) {
          console.error('Failed to load news:', err);
        } finally {
          if (!isCancelled) setLoadingNews(false);
        }
      } else if (activeTab === 'holders' && !holdersData) {
        setLoadingHolders(true);
        try {
          const res = await getTickerHolders(activeSymbol);
          if (!isCancelled) setHoldersData(res);
        } catch (err) {
          console.error('Failed to load holders:', err);
        } finally {
          if (!isCancelled) setLoadingHolders(false);
        }
      }
    }

    loadTabData();
    return () => { isCancelled = true; };
  }, [activeTab, activeSymbol, optionsData, financials, analystData, newsData, holdersData]);

  // 5. Indicator Toggle & Presets Handlers
  const handleToggleIndicator = (indicatorId) => {
    setActiveIndicators((prev) => ({
      ...prev,
      [indicatorId]: !prev[indicatorId],
    }));
  };

  const handleResetIndicators = () => {
    setActiveIndicators({});
  };

  const handleApplyPreset = (presetType) => {
    if (presetType === 'classic') {
      setActiveIndicators({
        sma20: true,
        sma50: true,
        volume: true,
        rsi: true,
      });
    } else if (presetType === 'volatility') {
      setActiveIndicators({
        Bollinger_Bands: true,
        Average_True_Range: true,
        Bollinger_Bands_Width: true,
        volume: true,
      });
    } else if (presetType === 'momentum') {
      setActiveIndicators({
        MACD: true,
        rsi: true,
        Awesome_Oscillator: true,
        CCI: true,
        volume: true,
      });
    }
  };

  // Option Expiration change
  const handleSelectExpiration = async (expDate) => {
    setLoadingOptions(true);
    try {
      const res = await getTickerOptions(activeSymbol, expDate);
      setOptionsData(res);
    } catch (err) {
      console.error('Error fetching option chain for expiration:', err);
    } finally {
      setLoadingOptions(false);
    }
  };

  // Stock selection handler: selects stock & switches to deep-dive studio
  const handleSelectStock = (sym) => {
    if (sym) {
      const upper = sym.toUpperCase();
      if (upper !== activeSymbol) {
        setActiveSymbol(upper);
      }
      setCurrentView('ticker');
    }
  };

  // Universe titles
  const universeTitle = useMemo(() => {
    if (navSection === 'tiers') {
      const map = {
        MEGA: 'Mega-Cap Stocks (>$200B)',
        LARGE: 'Large-Cap Stocks ($10B - $200B)',
        MID: 'Mid-Cap Stocks ($2B - $10B)',
        SMALL: 'Small-Cap Stocks ($300M - $2B)',
        MICRO: 'Micro-Cap Stocks (<$300M)',
      };
      return map[selectedTier] || 'Market Cap Universe';
    }
    const idxMap = {
      SP500: 'S&P 500 Index Universe',
      NASDAQ100: 'Nasdaq-100 Tech Leaders',
      DJIA: 'Dow Jones 30 Blue-Chips',
      SP400: 'S&P MidCap 400 Universe',
      SP600: 'S&P SmallCap 600 Universe',
    };
    return idxMap[selectedIndex] || 'Benchmark Universe';
  }, [navSection, selectedIndex, selectedTier]);

  const universeSubtitle = useMemo(() => {
    if (navSection === 'tiers') {
      return 'Browse leading US public companies filtered by capitalization tier';
    }
    return 'Click any company card to inspect charts, technicals, options chains, and financial statements';
  }, [navSection]);

  const activeIndicatorsCount = useMemo(() => {
    return Object.values(activeIndicators).filter(Boolean).length;
  }, [activeIndicators]);

  return (
    <div className="app-container">
      {/* Top Header */}
      <Header
        activeSymbol={activeSymbol}
        onSelectSymbol={handleSelectStock}
        selectedIndex={selectedIndex}
        onSelectIndex={(idx) => {
          setSelectedIndex(idx);
          setNavSection('indices');
          setCurrentView('indices');
        }}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        currentView={currentView}
        onChangeView={(view) => {
          if (view === 'investors') {
            setSelectedInvestorId(null);
          }
          setCurrentView(view);
        }}
        indexTitle={selectedIndex}
        selectedInvestorId={selectedInvestorId}
        onSelectInvestor={setSelectedInvestorId}
      />

      {/* Main Layout Area */}
      <div className="main-layout">
        {/* 4-Option Navigation Sidebar (Indices, Cap/Sec, Stocks, Profiles) */}
        <WatchlistSidebar
          isOpen={isSidebarOpen}
          activeSymbol={activeSymbol}
          onSelectSymbol={handleSelectStock}
          selectedIndex={selectedIndex}
          onSelectIndex={(idx) => {
            setSelectedIndex(idx);
            setIndexStudioTab('overview');
            setNavSection('indices');
            setSelectedSector('All');
            setCurrentView('indices');
          }}
          selectedTier={selectedTier}
          onSelectTier={(t) => {
            setSelectedTier(t);
            setNavSection('tiers');
            setSelectedSector('All');
            setCurrentView('universe');
          }}
          selectedSector={selectedSector}
          onSelectSector={setSelectedSector}
          navSection={navSection}
          onSetNavSection={setNavSection}
          onOpenUniverseView={(sec) => {
            if (sec) setSelectedSector(sec);
            setCurrentView('universe');
          }}
          selectedInvestorId={selectedInvestorId}
          onSelectInvestor={(id) => {
            setSelectedInvestorId(id);
            setCurrentView('investors');
          }}
          onOpenInvestorsView={() => {
            setSelectedInvestorId(null);
            setCurrentView('investors');
          }}
          stockSignals={historyData?.signals || {}}
          onOpenIndicatorModal={() => setIsIndicatorModalOpen(true)}
          activeIndicatorsCount={activeIndicatorsCount}
          universeStocks={universeStocks}
          currentView={currentView}
          onOpenCalendarView={() => {
            setNavSection('indices');
            setCurrentView('calendar');
          }}
        />

        {/* Content Workspace */}
        <main className={`content-workspace ${currentView === 'calendar' ? 'calendar-workspace' : ''}`}>
          {/* Top Benchmark Indices Ticker Bar with 1-Minute Live Polling (Shown on Indices & Universe views) */}
          {(currentView === 'indices' || currentView === 'universe') && (
            <TopIndicesBar
              indices={indicesSummary}
              marketStatus={marketStatus}
              selectedIndex={selectedIndex}
              onSelectIndex={(idxId) => {
                setSelectedIndex(idxId);
                setIndexStudioTab('overview');
                setNavSection('indices');
                setSelectedSector('All');
                if (currentView !== 'universe') {
                  setCurrentView('indices');
                }
              }}
              onRefresh={handleManualRefreshIndices}
              isRefreshing={isRefreshingIndices}
              autoRefreshEnabled={autoRefreshEnabled}
              onToggleAutoRefresh={() => setAutoRefreshEnabled(!autoRefreshEnabled)}
              secondsUntilRefresh={secondsUntilRefresh}
            />
          )}

          {currentView === 'calendar' && (
            /* ================= VIEW 4: UNTITLED UI FINANCIAL CALENDAR ================= */
            <MarketCalendar onSelectStock={handleSelectStock} />
          )}

          {currentView === 'indices' && (
            /* ================= VIEW 0: BENCHMARK INDICES COMMAND CENTER ================= */
            <IndexStudio
              indexId={selectedIndex}
              indexMeta={activeIndexMeta}
              activeTab={indexStudioTab}
              onChangeTab={setIndexStudioTab}
              onSelectStock={handleSelectStock}
              onOpenIndicatorModal={() => setIsIndicatorModalOpen(true)}
              activeIndicators={activeIndicators}
              onToggleIndicator={handleToggleIndicator}
              marketStatus={marketStatus}
              refreshTrigger={indicesRefreshTrigger}
              secondsUntilRefresh={secondsUntilRefresh}
              onManualRefresh={handleManualRefreshIndices}
            />
          )}

          {currentView === 'universe' && (
            /* ================= VIEW 1: UNIVERSE DISCOVERY BENTO GRID ================= */
            <UniverseGrid
              title={universeTitle}
              subtitle={universeSubtitle}
              stocks={universeStocks}
              loading={loadingUniverse}
              activeSymbol={activeSymbol}
              onSelectStock={handleSelectStock}
              selectedSector={selectedSector}
              onSelectSector={setSelectedSector}
            />
          )}

          {currentView === 'investors' && (
            /* ================= VIEW 3: INDIVIDUAL & INSTITUTIONAL PROFILES ================= */
            <InvestorsHub
              selectedInvestorId={selectedInvestorId}
              onSelectInvestor={(id) => {
                setSelectedInvestorId(id);
                if (id) setCurrentView('investors');
              }}
              onSelectStock={(sym) => {
                handleSelectStock(sym);
              }}
            />
          )}

          {currentView === 'ticker' && (
            /* ================= VIEW 2: STOCK DEEP DIVE STUDIO ================= */
            <div className="ticker-studio-container">
              {/* Modern Stock Hero Card */}
              <StockHero
                overview={overview}
                loading={loadingOverview}
              />

              {/* Interactive TradingView Chart with Indicator Trigger */}
              <TradingChart
                symbol={activeSymbol}
                historyData={historyData}
                currentPeriod={currentPeriod}
                onPeriodChange={handlePeriodChange}
                loading={loadingHistory}
                activeIndicators={activeIndicators}
                onToggleIndicator={handleToggleIndicator}
                onOpenIndicatorModal={() => setIsIndicatorModalOpen(true)}
              />

              {/* Multi-Tab Navigation Strip (iOS Glass Segmented Dock) */}
              <div className="tabs-navigation-strip glass-tabs-dock">
                <button
                  className={`tab-nav-btn ${activeTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('overview')}
                >
                  <IosGlassIcon icon={Activity} variant="blue" size={26} />
                  <span>Overview & Technicals</span>
                </button>

                <button
                  className={`tab-nav-btn ${activeTab === 'options' ? 'active' : ''}`}
                  onClick={() => setActiveTab('options')}
                >
                  <IosGlassIcon icon={Layers} variant="purple" size={26} />
                  <span>Options Chain & AI</span>
                </button>

                <button
                  className={`tab-nav-btn ${activeTab === 'financials' ? 'active' : ''}`}
                  onClick={() => setActiveTab('financials')}
                >
                  <IosGlassIcon icon={FileText} variant="green" size={26} />
                  <span>Financial Statements</span>
                </button>

                <button
                  className={`tab-nav-btn ${activeTab === 'analysts' ? 'active' : ''}`}
                  onClick={() => setActiveTab('analysts')}
                >
                  <IosGlassIcon icon={Target} variant="amber" size={26} />
                  <span>Analysts & Targets</span>
                </button>

                <button
                  className={`tab-nav-btn ${activeTab === 'news' ? 'active' : ''}`}
                  onClick={() => setActiveTab('news')}
                >
                  <IosGlassIcon icon={Newspaper} variant="cyan" size={26} />
                  <span>News & Media</span>
                </button>

                <button
                  className={`tab-nav-btn ${activeTab === 'holders' ? 'active' : ''}`}
                  onClick={() => setActiveTab('holders')}
                >
                  <IosGlassIcon icon={ShieldCheck} variant="indigo" size={26} />
                  <span>Holders & Insiders</span>
                </button>
              </div>

              {/* Active Tab Panel */}
              {activeTab === 'overview' && (
                <OverviewTab
                  overview={overview}
                  historyData={historyData}
                />
              )}

              {activeTab === 'options' && (
                <OptionsTab
                  symbol={activeSymbol}
                  optionsData={optionsData}
                  currentPrice={overview?.currentPrice}
                  onSelectExpiration={handleSelectExpiration}
                  loading={loadingOptions}
                />
              )}

              {activeTab === 'financials' && (
                <FinancialsTab
                  financials={financials}
                  loading={loadingFinancials}
                />
              )}

              {activeTab === 'analysts' && (
                <AnalystsTab
                  analystData={analystData}
                  currentPrice={overview?.currentPrice}
                  loading={loadingAnalysts}
                />
              )}

              {activeTab === 'news' && (
                <NewsTab
                  newsData={newsData}
                  loading={loadingNews}
                />
              )}

              {activeTab === 'holders' && (
                <HoldersTab
                  holdersData={holdersData}
                  loading={loadingHolders}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Technical Indicators Popup Modal Dialog (56 Indicators) */}
      <IndicatorModalCenter
        isOpen={isIndicatorModalOpen}
        onClose={() => setIsIndicatorModalOpen(false)}
        activeIndicators={activeIndicators}
        onToggleIndicator={handleToggleIndicator}
        onResetIndicators={handleResetIndicators}
        onApplyPreset={handleApplyPreset}
        candles={historyData?.candles || []}
        symbol={activeSymbol}
      />
    </div>
  );
}
