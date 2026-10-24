import React, { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react';
import Header from './components/Header';
import StockHero from './components/StockHero';
import WatchlistSidebar from './components/WatchlistSidebar';
import TopIndicesBar from './components/Indices/TopIndicesBar';
import { IosGlassIcon } from './components/ui_layouts/IosGlassIcon';
import { useAuth } from './context/AuthContext';
import AuthModal from './components/auth/AuthModal';
import ChangePasswordModal from './components/auth/ChangePasswordModal';
import LoginScreen from './components/auth/LoginScreen';
import UserPlatformModal from './components/user/UserPlatformModal';
import UserAccountWorkspace from './components/user/UserAccountWorkspace';
import { useIndicatorSettings, getActiveCount } from './hooks/useIndicatorSettings';

// ─── Lazy-loaded heavy views (only parsed when first rendered) ───────────────
const TradingChart       = lazy(() => import('./components/TradingChart'));
const UniverseGrid       = lazy(() => import('./components/UniverseGrid'));
const IndicatorModalCenter = lazy(() => import('./components/IndicatorModalCenter'));
const InvestorsHub       = lazy(() => import('./components/Investors/InvestorsHub'));
const IndexStudio        = lazy(() => import('./components/Indices/IndexStudio'));
const MarketCalendar     = lazy(() => import('./components/Calendar/MarketCalendar'));
const MorningScanner       = lazy(() => import('./components/Scanner/MorningScanner'));
const StrategyPresetsPage  = lazy(() => import('./components/Strategies/StrategyPresetsPage'));
const ChangePasswordPage   = lazy(() => import('./components/auth/ChangePasswordPage'));
const AdminPanelPage       = lazy(() => import('./components/Admin/AdminPanelPage'));
const PortfolioAnalyticsView = lazy(() => import('./components/Portfolio/PortfolioAnalyticsView'));

// ─── Lazy-loaded tab panels (only parsed when the tab is first opened) ───────
const OverviewTab    = lazy(() => import('./components/Tabs/OverviewTab'));
const OptionsTab     = lazy(() => import('./components/Tabs/OptionsTab'));
const FinancialsTab  = lazy(() => import('./components/Tabs/FinancialsTab'));
const AnalystsTab    = lazy(() => import('./components/Tabs/AnalystsTab'));
const EstimatesTab   = lazy(() => import('./components/Tabs/EstimatesTab'));
const NewsTab        = lazy(() => import('./components/Tabs/NewsTab'));
const HoldersTab     = lazy(() => import('./components/Tabs/HoldersTab'));

// ─── Minimal suspense fallback — no MUI Skeleton, zero extra imports ─────────
const TabFallback = () => <div style={{ padding: '32px', opacity: 0.4, textAlign: 'center', fontSize: 13 }}>Loading…</div>;

import {
  getTickerHistory,
  getTickerOverview,
  getTickerOptions,
  getTickerFinancials,
  getTickerAnalysts,
  getTickerEstimates,
  getTickerNews,
  getTickerHolders,
  getIndexConstituents,
  getStocksByTier,
  getIndicesSummary,
  getMarketStatus
} from './services/api';
import { liveSocket } from './services/liveSocket';

import {
  Activity,
  Layers,
  FileText,
  Target,
  DollarSign,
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

// Friendly human-readable label generator for navigation breadcrumbs & back buttons
function getLabelForState(state) {
  if (!state) return 'Indices Hub';
  const { view, symbol, selectedIndex, selectedTier, selectedInvestorId } = state;
  if (view === 'calendar') return 'Market Calendar';
  if (view === 'scanner') return 'Morning Scanner';
  if (view === 'strategies') return 'Strategy Presets';
  if (view === 'change-password') return 'Change Password';
  if (view === 'admin') return 'Admin Console';
  if (view === 'portfolio-analytics') return 'Portfolio Analytics';
  if (view === 'ticker') return symbol ? symbol.toUpperCase() : 'Stock Studio';
  if (view === 'indices') {
    const idxMap = {
      SP500: 'S&P 500',
      NASDAQ100: 'Nasdaq',
      DJIA: 'Dow Jones',
      SP400: 'MidCap 400',
      SP600: 'SmallCap 600',
    };
    return idxMap[selectedIndex] || 'Indices Hub';
  }
  if (view === 'universe') {
    const tierMap = {
      MEGA: 'Mega-Cap',
      LARGE: 'Large-Cap',
      MID: 'Mid-Cap',
      SMALL: 'Small-Cap',
      MICRO: 'Micro-Cap',
    };
    return tierMap[selectedTier] || 'Market Universe';
  }
  if (view === 'investors') {
    if (selectedInvestorId) {
      return selectedInvestorId.replace(/-/g, ' ');
    }
    return 'Profiles Hub';
  }
  return 'Indices Hub';
}

function buildQueryString(state) {
  const params = new URLSearchParams();
  if (state.symbol) params.set('symbol', state.symbol);
  if (state.view) params.set('view', state.view);
  if (state.view === 'ticker' && state.activeTab) params.set('tab', state.activeTab);
  if (state.view === 'indices' && state.indexStudioTab) params.set('indexTab', state.indexStudioTab);
  if (state.view === 'investors' && state.selectedInvestorId) params.set('investor', state.selectedInvestorId);
  if (state.selectedIndex && state.selectedIndex !== 'SP500') params.set('index', state.selectedIndex);
  if (state.selectedTier && state.selectedTier !== 'MEGA') params.set('tier', state.selectedTier);
  if (state.selectedSector && state.selectedSector !== 'All') params.set('sector', state.selectedSector);
  if (state.navSection && state.navSection !== 'indices') params.set('section', state.navSection);
  if (state.period && state.period !== '6mo') params.set('period', state.period);
  if (state.interval && state.interval !== '1d') params.set('interval', state.interval);
  return params.toString();
}

export default function App() {
  // Load initial persistent state
  const [initial] = useState(getInitialState);

  // Content workspace reference for instant scroll resetting
  const mainContentRef = React.useRef(null);
  const currentDepthRef = React.useRef(0);
  const isPopStateRef = React.useRef(false);

  // In-app navigation history stack for back-to-back traversal
  const [navHistoryStack, setNavHistoryStack] = useState([]);

  // Scroll to top helper: immediately scrolls workspace container and window to 0,0
  const scrollToTop = useCallback(() => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTop = 0;
      try {
        mainContentRef.current.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      } catch (e) {
        // fallback
      }
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }, []);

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

  // Automatically reset scroll position when active view or active ticker changes
  useEffect(() => {
    scrollToTop();
    const timer = setTimeout(scrollToTop, 25);
    return () => clearTimeout(timer);
  }, [currentView, activeSymbol, scrollToTop]);

  // Authentication state & modal controls
  const {
    user,
    isAuthenticated,
    isLoading: isAuthLoading,
    isAuthModalOpen,
    authModalTab,
    closeAuthModal,
    openAuthModal,
    isChangePasswordOpen,
    closeChangePassword,
  } = useAuth();

  // Technical Indicators state & presets hook
  const {
    activeIndicators,
    isIndicatorModalOpen,
    setIsIndicatorModalOpen,
    toggleIndicator: handleToggleIndicator,
    resetIndicators: handleResetIndicators,
    applyPreset: handleApplyPreset,
  } = useIndicatorSettings();

  // Timeframe: 6mo by default
  const [currentPeriod, setCurrentPeriod] = useState(initial.period);
  const [currentInterval, setCurrentInterval] = useState(initial.interval);

  // User Platform Management (Watchlists, Portfolios, Presets)
  const [isUserPlatformOpen, setIsUserPlatformOpen] = useState(false);
  const [userPlatformTab, setUserPlatformTab] = useState('watchlists');
  const [accountTab, setAccountTab] = useState('watchlists');
  const [selectedPortfolioId, setSelectedPortfolioId] = useState(null);

  const handleNavigateAccount = useCallback((tab = 'watchlists') => {
    setAccountTab(tab);
    setCurrentView('account');
  }, []);

  // Active Tab in Stock Studio
  const [activeTab, setActiveTab] = useState(initial.tab);

  // Active Tab in Index Studio ('overview', 'options', 'constituents')
  const [indexStudioTab, setIndexStudioTab] = useState(initial.indexTab);

  // Top Indices Data & 1-Minute Live Polling Engine
  const [indicesSummary, setIndicesSummary] = useState([]);
  const [marketStatus, setMarketStatus] = useState(null);
  const [isRefreshingIndices, setIsRefreshingIndices] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [indicesRefreshTrigger, setIndicesRefreshTrigger] = useState(0);

  // Load summary and market status
  const loadIndicesData = useCallback(async () => {
    if (!isAuthenticated) return;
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
  }, [isAuthenticated]);

  useEffect(() => {
    loadIndicesData();
  }, [loadIndicesData]);

  const handleManualRefreshIndices = useCallback(async () => {
    setIsRefreshingIndices(true);
    try {
      await loadIndicesData();
      setIndicesRefreshTrigger((prev) => prev + 1);
    } finally {
      setIsRefreshingIndices(false);
    }
  }, [loadIndicesData]);

  const activeIndexMeta = useMemo(() => {
    return indicesSummary.find((i) => i.index_id === selectedIndex) || null;
  }, [indicesSummary, selectedIndex]);

  // Initialize initial history entry with full snapshot on first mount
  useEffect(() => {
    const initialSnapshot = {
      view: initial.view,
      symbol: initial.symbol,
      selectedIndex: initial.index,
      selectedTier: initial.tier,
      selectedSector: initial.sector,
      selectedInvestorId: initial.investor,
      activeTab: initial.tab,
      indexStudioTab: initial.indexTab,
      navSection: initial.navSection,
      period: initial.period,
      interval: initial.interval,
      label: getLabelForState({
        view: initial.view,
        symbol: initial.symbol,
        selectedIndex: initial.index,
        selectedTier: initial.tier,
        selectedInvestorId: initial.investor,
      }),
      depth: 0,
      backTarget: null,
    };
    const qs = buildQueryString(initialSnapshot);
    const initialUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    window.history.replaceState(initialSnapshot, '', initialUrl);
    currentDepthRef.current = 0;
  }, []);

  // Centralized navigation router that pushes/replaces browser history and records state stack
  const navigateTo = useCallback((updates, { push = true, replace = false } = {}) => {
    const prevSnapshot = {
      view: currentView,
      symbol: activeSymbol,
      selectedIndex,
      selectedTier,
      selectedSector,
      selectedInvestorId,
      activeTab,
      indexStudioTab,
      navSection,
      period: currentPeriod,
      interval: currentInterval,
      label: getLabelForState({
        view: currentView,
        symbol: activeSymbol,
        selectedIndex,
        selectedTier,
        selectedInvestorId,
      }),
    };

    const nextView = updates.view !== undefined ? updates.view : currentView;
    const nextSymbol = updates.symbol !== undefined ? updates.symbol.toUpperCase() : activeSymbol;
    const nextIndex = updates.selectedIndex !== undefined ? updates.selectedIndex : selectedIndex;
    const nextTier = updates.selectedTier !== undefined ? updates.selectedTier : selectedTier;
    const nextSector = updates.selectedSector !== undefined ? updates.selectedSector : selectedSector;
    const nextInvestorId = updates.selectedInvestorId !== undefined ? updates.selectedInvestorId : selectedInvestorId;
    const nextActiveTab = updates.activeTab !== undefined ? updates.activeTab : activeTab;
    const nextIndexTab = updates.indexStudioTab !== undefined ? updates.indexStudioTab : indexStudioTab;
    const nextNavSection = updates.navSection !== undefined ? updates.navSection : navSection;
    const nextPeriod = updates.period !== undefined ? updates.period : currentPeriod;
    const nextInterval = updates.interval !== undefined ? updates.interval : currentInterval;

    const isDifferent =
      nextView !== currentView ||
      (nextView === 'ticker' && nextSymbol !== activeSymbol) ||
      (nextView === 'indices' && nextIndex !== selectedIndex) ||
      (nextView === 'investors' && nextInvestorId !== selectedInvestorId) ||
      (nextView === 'universe' && (nextIndex !== selectedIndex || nextTier !== selectedTier || nextSector !== selectedSector || nextNavSection !== navSection));

    if (!isDifferent && !replace) {
      return;
    }

    if (updates.view !== undefined) setCurrentView(nextView);
    if (updates.symbol !== undefined) setActiveSymbol(nextSymbol);
    if (updates.selectedIndex !== undefined) setSelectedIndex(nextIndex);
    if (updates.selectedTier !== undefined) setSelectedTier(nextTier);
    if (updates.selectedSector !== undefined) setSelectedSector(nextSector);
    if (updates.selectedInvestorId !== undefined) setSelectedInvestorId(nextInvestorId);
    if (updates.activeTab !== undefined) setActiveTab(nextActiveTab);
    if (updates.indexStudioTab !== undefined) setIndexStudioTab(nextIndexTab);
    if (updates.navSection !== undefined) setNavSection(nextNavSection);
    if (updates.period !== undefined) setCurrentPeriod(nextPeriod);
    if (updates.interval !== undefined) setCurrentInterval(nextInterval);

    const nextSnapshot = {
      view: nextView,
      symbol: nextSymbol,
      selectedIndex: nextIndex,
      selectedTier: nextTier,
      selectedSector: nextSector,
      selectedInvestorId: nextInvestorId,
      activeTab: nextActiveTab,
      indexStudioTab: nextIndexTab,
      navSection: nextNavSection,
      period: nextPeriod,
      interval: nextInterval,
      label: getLabelForState({
        view: nextView,
        symbol: nextSymbol,
        selectedIndex: nextIndex,
        selectedTier: nextTier,
        selectedInvestorId: nextInvestorId,
      }),
    };

    const qs = buildQueryString(nextSnapshot);
    const newUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;

    if (push) {
      const nextDepth = currentDepthRef.current + 1;
      currentDepthRef.current = nextDepth;
      const historyEntry = { ...nextSnapshot, backTarget: prevSnapshot, depth: nextDepth };
      window.history.pushState(historyEntry, '', newUrl);
      setNavHistoryStack((prev) => [...prev, prevSnapshot]);
    } else if (replace) {
      const historyEntry = {
        ...nextSnapshot,
        backTarget: navHistoryStack[navHistoryStack.length - 1] || null,
        depth: currentDepthRef.current,
      };
      window.history.replaceState(historyEntry, '', newUrl);
    }

    scrollToTop();
  }, [
    currentView,
    activeSymbol,
    selectedIndex,
    selectedTier,
    selectedSector,
    selectedInvestorId,
    activeTab,
    indexStudioTab,
    navSection,
    currentPeriod,
    currentInterval,
    navHistoryStack,
    scrollToTop,
  ]);

  // Synchronize state changes to localStorage and update URL query params for non-routing changes
  useEffect(() => {
    try {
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

      if (isPopStateRef.current) return;

      const qs = buildQueryString({
        symbol: activeSymbol,
        view: currentView,
        activeTab,
        indexStudioTab,
        selectedInvestorId,
        selectedIndex,
        selectedTier,
        selectedSector,
        navSection,
        period: currentPeriod,
        interval: currentInterval,
      });
      const newUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;

      if (window.location.search !== (qs ? `?${qs}` : '')) {
        const curState = window.history.state || {};
        window.history.replaceState({ ...curState, activeTab, indexStudioTab, period: currentPeriod, interval: currentInterval }, '', newUrl);
      }
    } catch (err) {
      console.warn('Failed to sync state to URL/localStorage:', err);
    }
  }, [activeSymbol, currentView, activeTab, indexStudioTab, selectedIndex, selectedTier, selectedSector, navSection, currentPeriod, currentInterval, selectedInvestorId]);

  // Handle browser Back / Forward history navigation (HTML5 popstate)
  useEffect(() => {
    const handlePopState = (event) => {
      isPopStateRef.current = true;
      try {
        const state = event.state;
        if (state && state.view) {
          const newDepth = state.depth !== undefined ? state.depth : 0;
          const oldDepth = currentDepthRef.current;
          currentDepthRef.current = newDepth;

          if (newDepth < oldDepth) {
            // Navigated backwards in history
            setNavHistoryStack((prev) => prev.slice(0, newDepth));
          } else if (newDepth > oldDepth) {
            // Navigated forward in history
            if (state.backTarget) {
              setNavHistoryStack((prev) => {
                const updated = prev.slice(0, newDepth - 1);
                updated.push(state.backTarget);
                return updated;
              });
            }
          }

          setCurrentView(state.view);
          if (state.symbol) setActiveSymbol(state.symbol);
          if (state.selectedIndex) setSelectedIndex(state.selectedIndex);
          if (state.selectedTier) setSelectedTier(state.selectedTier);
          if (state.selectedSector) setSelectedSector(state.selectedSector);
          setSelectedInvestorId(state.selectedInvestorId !== undefined ? state.selectedInvestorId : null);
          if (state.activeTab) setActiveTab(state.activeTab);
          if (state.indexStudioTab) setIndexStudioTab(state.indexStudioTab);
          if (state.navSection) setNavSection(state.navSection);
          if (state.period) setCurrentPeriod(state.period);
          if (state.interval) setCurrentInterval(state.interval);
        } else {
          const params = new URLSearchParams(window.location.search);
          const sym = params.get('symbol') || params.get('ticker');
          const vw = params.get('view');
          const tab = params.get('tab');
          const iTab = params.get('indexTab');
          const idx = params.get('index');
          const tier = params.get('tier');
          const sec = params.get('sector');
          const navSec = params.get('section');
          const per = params.get('period');
          const inv = params.get('investor');

          currentDepthRef.current = 0;
          setNavHistoryStack([]);
          if (sym) setActiveSymbol(sym.toUpperCase());
          if (vw) setCurrentView(vw);
          if (tab) setActiveTab(tab);
          if (iTab) setIndexStudioTab(iTab);
          if (idx) setSelectedIndex(idx);
          if (tier) setSelectedTier(tier);
          if (sec) setSelectedSector(sec);
          if (navSec) setNavSection(navSec);
          if (per) setCurrentPeriod(per);
          setSelectedInvestorId(inv || null);
        }
      } catch (err) {
        console.warn('Error handling popstate:', err);
      } finally {
        scrollToTop();
        setTimeout(() => {
          isPopStateRef.current = false;
          scrollToTop();
        }, 50);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [scrollToTop]);

  // Back target metadata computation
  const backTarget = useMemo(() => {
    if (navHistoryStack.length > 0) {
      return navHistoryStack[navHistoryStack.length - 1];
    }
    if (currentView === 'ticker') {
      return { view: 'indices', label: 'Indices Hub' };
    }
    if (currentView === 'investors' && selectedInvestorId) {
      return { view: 'investors', selectedInvestorId: null, label: 'Profiles Hub' };
    }
    return null;
  }, [navHistoryStack, currentView, selectedInvestorId]);

  // Back navigation handler: operates seamlessly with browser history
  const handleGoBack = useCallback(() => {
    if (navHistoryStack.length > 0) {
      window.history.back();
    } else {
      if (currentView === 'ticker') {
        navigateTo({ view: 'indices' }, { push: false, replace: true });
      } else if (currentView === 'investors' && selectedInvestorId) {
        navigateTo({ selectedInvestorId: null }, { push: false, replace: true });
      } else {
        navigateTo({ view: 'indices' }, { push: false, replace: true });
      }
    }
  }, [navHistoryStack.length, currentView, selectedInvestorId, navigateTo]);

  // Universe Grid Stocks State
  const [universeStocks, setUniverseStocks] = useState([]);
  const [loadingUniverse, setLoadingUniverse] = useState(false);

  // Ticker Data states
  const [overview, setOverview] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [optionsData, setOptionsData] = useState(null);
  const [financials, setFinancials] = useState(null);
  const [analystData, setAnalystData] = useState(null);
  const [estimatesData, setEstimatesData] = useState(null);
  const [newsData, setNewsData] = useState(null);
  const [holdersData, setHoldersData] = useState(null);

  // Loading states
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loadingFinancials, setLoadingFinancials] = useState(false);
  const [loadingAnalysts, setLoadingAnalysts] = useState(false);
  const [loadingEstimates, setLoadingEstimates] = useState(false);
  const [loadingNews, setLoadingNews] = useState(false);
  const [loadingHolders, setLoadingHolders] = useState(false);

  // 1. Fetch Universe Stocks whenever selectedIndex or selectedTier or navSection changes
  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();

    async function loadUniverseData() {
      setLoadingUniverse(true);
      try {
        if (navSection === 'tiers') {
          const res = await getStocksByTier(selectedTier, 700, 0, controller.signal);
          setUniverseStocks(res.stocks || []);
        } else {
          // Default to indices
          const res = await getIndexConstituents(selectedIndex || 'SP500', 700, 0, controller.signal);
          setUniverseStocks(res.constituents || []);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Error loading universe constituents:', err);
        }
      } finally {
        setLoadingUniverse(false);
      }
    }

    loadUniverseData();
    return () => { controller.abort(); };
  }, [selectedIndex, selectedTier, navSection, isAuthenticated]);

  // 2. Fetch Overview & History whenever activeSymbol changes
  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();

    async function loadCoreData() {
      setLoadingOverview(true);
      setLoadingHistory(true);
      setOverview(null);
      setHistoryData(null);
      // Reset dependent tab data
      setOptionsData(null);
      setFinancials(null);
      setAnalystData(null);
      setEstimatesData(null);
      setNewsData(null);
      setHoldersData(null);

      try {
        const [ov, hist] = await Promise.all([
          getTickerOverview(activeSymbol, controller.signal),
          getTickerHistory(activeSymbol, currentPeriod, currentInterval, controller.signal),
        ]);
        setOverview(ov);
        setHistoryData(hist);
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Error loading core ticker data:', err);
        }
      } finally {
        setLoadingOverview(false);
        setLoadingHistory(false);
      }
    }

    loadCoreData();
    return () => { controller.abort(); };
  }, [activeSymbol, isAuthenticated]);

  // 2b. Real-time Live Market WebSocket Stream (TradingView Feed)
  const [latestLiveTick, setLatestLiveTick] = useState(null);

  useEffect(() => {
    if (!activeSymbol || currentView !== 'ticker') return;

    const unsubscribe = liveSocket.subscribe(activeSymbol, (msg) => {
      if (msg.type === 'tick') {
        setLatestLiveTick(msg);

        // Update Overview quote values in real time
        setOverview((prev) => {
          if (!prev) return prev;
          const newPrice = msg.price ?? prev.currentPrice;
          const newChange = msg.change ?? prev.priceChange;
          const newChangePct = msg.change_percent ?? prev.priceChangePct;
          const newVol = msg.volume ?? prev.volume;
          return {
            ...prev,
            currentPrice: newPrice,
            priceChange: newChange,
            priceChangePct: newChangePct,
            volume: newVol,
            dayHigh: msg.high ? Math.max(prev.dayHigh || 0, msg.high) : prev.dayHigh,
            dayLow: msg.low ? Math.min(prev.dayLow || Infinity, msg.low) : prev.dayLow,
            isLive: true,
            lastTickTime: msg.timestamp,
          };
        });
      }
    });

    return () => {
      unsubscribe();
      setLatestLiveTick(null);
    };
  }, [activeSymbol, currentView]);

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
    const controller = new AbortController();

    async function loadTabData() {
      try {
        if (activeTab === 'options' && !optionsData) {
          setLoadingOptions(true);
          const res = await getTickerOptions(activeSymbol, null, controller.signal);
          setOptionsData(res);
        } else if (activeTab === 'financials' && !financials) {
          setLoadingFinancials(true);
          const res = await getTickerFinancials(activeSymbol, controller.signal);
          setFinancials(res);
        } else if (activeTab === 'analysts' && !analystData) {
          setLoadingAnalysts(true);
          const res = await getTickerAnalysts(activeSymbol, controller.signal);
          setAnalystData(res);
        } else if (activeTab === 'estimates' && !estimatesData) {
          setLoadingEstimates(true);
          const res = await getTickerEstimates(activeSymbol, controller.signal);
          setEstimatesData(res);
        } else if (activeTab === 'news' && !newsData) {
          setLoadingNews(true);
          const res = await getTickerNews(activeSymbol, controller.signal);
          setNewsData(res);
        } else if (activeTab === 'holders' && !holdersData) {
          setLoadingHolders(true);
          const res = await getTickerHolders(activeSymbol, controller.signal);
          setHoldersData(res);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Failed to load tab data:', err);
        }
      } finally {
        setLoadingOptions(false);
        setLoadingFinancials(false);
        setLoadingAnalysts(false);
        setLoadingEstimates(false);
        setLoadingNews(false);
        setLoadingHolders(false);
      }
    }

    loadTabData();
    return () => { controller.abort(); };
  }, [activeTab, activeSymbol, optionsData, financials, analystData, estimatesData, newsData, holdersData]);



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

  // Unified memoized navigation handlers that update history stack and scroll to top
  const handleSelectStock = useCallback((sym) => {
    if (!sym) return;
    const upper = sym.toUpperCase();
    navigateTo({
      view: 'ticker',
      symbol: upper,
    }, { push: true });
  }, [navigateTo]);

  // RED BOX (Sidebar): Clicking an index in sidebar displays all stocks in Universe Grid
  const handleSelectIndexStocks = useCallback((idx) => {
    if (!idx) return;
    if (idx === 'VIX') {
      navigateTo({
        view: 'indices',
        selectedIndex: 'VIX',
        indexStudioTab: 'overview',
        navSection: 'indices',
        selectedSector: 'All',
      }, { push: true });
      return;
    }
    navigateTo({
      view: 'universe',
      selectedIndex: idx,
      navSection: 'indices',
      selectedSector: 'All',
    }, { push: true });
  }, [navigateTo]);

  // GREEN BOX (Top Bar): Clicking an index in top ribbon displays the Index Command Center
  const handleSelectIndexStudio = useCallback((idx) => {
    if (!idx) return;
    navigateTo({
      view: 'indices',
      selectedIndex: idx,
      indexStudioTab: 'overview',
      navSection: 'indices',
      selectedSector: 'All',
    }, { push: true });
  }, [navigateTo]);

  const handleSelectIndex = handleSelectIndexStudio;

  const handleSelectTier = useCallback((tier) => {
    if (!tier) return;
    navigateTo({
      view: 'universe',
      selectedTier: tier,
      navSection: 'tiers',
      selectedSector: 'All',
    }, { push: true });
  }, [navigateTo]);

  const handleChangeView = useCallback((view) => {
    if (!view) return;
    if (view === 'tiers') {
      navigateTo({
        view: 'universe',
        navSection: 'tiers',
        selectedSector: 'All',
      }, { push: true });
    } else if (view === 'universe') {
      navigateTo({
        view: 'universe',
        navSection: 'indices',
        selectedSector: 'All',
      }, { push: true });
    } else if (view === 'indices') {
      navigateTo({
        view: 'indices',
        navSection: 'indices',
      }, { push: true });
    } else if (view === 'investors') {
      navigateTo({
        view: 'investors',
        selectedInvestorId: null,
        navSection: 'investors',
      }, { push: true });
    } else if (view === 'calendar') {
      navigateTo({
        view: 'calendar',
        navSection: 'indices',
      }, { push: true });
    } else {
      navigateTo({
        view,
      }, { push: true });
    }
  }, [navigateTo]);

  const handleSelectInvestor = useCallback((id) => {
    if (id === null && navHistoryStack.length > 0 && navHistoryStack[navHistoryStack.length - 1].view === 'investors' && !navHistoryStack[navHistoryStack.length - 1].selectedInvestorId) {
      window.history.back();
      return;
    }
    navigateTo({
      view: 'investors',
      selectedInvestorId: id,
    }, { push: id !== null });
  }, [navigateTo, navHistoryStack]);

  const handleOpenUniverseView = useCallback((sec) => {
    navigateTo({
      view: 'universe',
      selectedSector: sec || selectedSector,
    }, { push: true });
  }, [navigateTo, selectedSector]);

  const handleOpenCalendarView = useCallback(() => {
    navigateTo({
      view: 'calendar',
      navSection: 'indices',
    }, { push: true });
  }, [navigateTo]);

  const handleOpenScannerView = useCallback(() => {
    navigateTo({
      view: 'scanner',
      navSection: 'indices',
    }, { push: true });
  }, [navigateTo]);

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
      NASDAQ100: 'Nasdaq Tech Leaders',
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
    const subMap = {
      SP500: '503 Leading US Public Equities (Top 500 US Large-Caps)',
      NASDAQ100: '101 Top Technology & Innovation US Equities',
      DJIA: '30 Iconic US Industrial & Blue-Chip Leaders',
      SP400: '400 Leading US Mid-Cap Growth Equities',
      SP600: '600 High-Growth US Small-Cap Equities',
    };
    return subMap[selectedIndex] || 'Click any company card to inspect charts, technicals, options chains, and financial statements';
  }, [navSection, selectedIndex]);

  const activeIndicatorsCount = useMemo(() => {
    return getActiveCount(activeIndicators);
  }, [activeIndicators]);

  return (
    <div className="app-container">
      {/* Top Header */}
      <Header
        activeSymbol={activeSymbol}
        onSelectSymbol={handleSelectStock}
        selectedIndex={selectedIndex}
        onSelectIndex={handleSelectIndex}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        currentView={currentView}
        onChangeView={handleChangeView}
        indexTitle={selectedIndex}
        selectedInvestorId={selectedInvestorId}
        onSelectInvestor={handleSelectInvestor}
        onGoBack={handleGoBack}
        backTarget={backTarget}
        canGoBack={navHistoryStack.length > 0}
        navSection={navSection}
        onOpenUserModal={(tab) => {
          setUserPlatformTab(tab || 'watchlists');
          setIsUserPlatformOpen(true);
        }}
        onNavigateAccount={handleNavigateAccount}
      />

      {/* If Unauthenticated: Display Minimal Black Login Screen */}
      {!isAuthenticated ? (
        <LoginScreen />
      ) : (
        /* Main Layout Area */
        <div className="main-layout">
        {/* Mobile only: tap the scrim to dismiss the navigation drawer */}
        {isSidebarOpen && (
          <div className="mobile-scrim" onClick={() => setIsSidebarOpen(false)} />
        )}
        {/* 4-Option Navigation Sidebar (Indices, Cap/Sec, Stocks, Profiles) */}
        <WatchlistSidebar
          isOpen={isSidebarOpen}
          activeSymbol={activeSymbol}
          onSelectSymbol={handleSelectStock}
          selectedIndex={selectedIndex}
          onSelectIndex={handleSelectIndexStocks}
          selectedTier={selectedTier}
          onSelectTier={handleSelectTier}
          selectedSector={selectedSector}
          onSelectSector={setSelectedSector}
          navSection={navSection}
          onSetNavSection={setNavSection}
          onOpenUniverseView={handleOpenUniverseView}
          selectedInvestorId={selectedInvestorId}
          onSelectInvestor={handleSelectInvestor}
          onOpenInvestorsView={() => handleSelectInvestor(null)}
          stockSignals={historyData?.signals || {}}
          onOpenIndicatorModal={() => setIsIndicatorModalOpen(true)}
          activeIndicatorsCount={activeIndicatorsCount}
          universeStocks={universeStocks}
          currentView={currentView}
          onOpenCalendarView={handleOpenCalendarView}
          onOpenScannerView={handleOpenScannerView}
        />

        {/* Content Workspace */}
        <main ref={mainContentRef} className={`content-workspace ${currentView === 'calendar' ? 'calendar-workspace' : ''}`}>
          {/* Top Benchmark Indices Ticker Bar with 1-Minute Live Polling (Shown on Indices, Universe, & Stocks views) */}
          {(currentView === 'indices' || currentView === 'universe' || currentView === 'ticker') && (
            <TopIndicesBar
              indices={indicesSummary}
              marketStatus={marketStatus}
              selectedIndex={selectedIndex}
              onSelectIndex={handleSelectIndexStudio}
              onRefresh={handleManualRefreshIndices}
              isRefreshing={isRefreshingIndices}
              autoRefreshEnabled={autoRefreshEnabled}
              onToggleAutoRefresh={() => setAutoRefreshEnabled(!autoRefreshEnabled)}
            />
          )}

          {currentView === 'account' && (
            /* ================= VIEW: USER & ADMIN DEDICATED WORKSPACE ================= */
            <UserAccountWorkspace
              initialTab={accountTab}
              onBack={() => setCurrentView('indices')}
              onSelectStock={(sym) => {
                handleSelectStock(sym);
                setCurrentView('ticker');
              }}
              onApplyPreset={(preset) => {
                handleApplyPreset(preset);
                setCurrentView('ticker');
              }}
              onOpenAnalytics={(id) => {
                setSelectedPortfolioId(id);
                setCurrentView('portfolio-analytics');
              }}
              activeIndicators={activeIndicators}
            />
          )}

          {currentView === 'strategies' && (
            /* ================= VIEW: STRATEGY PRESETS & BLUEPRINTS ================= */
            <Suspense fallback={<TabFallback />}>
              <StrategyPresetsPage
                onBack={() => setCurrentView('indices')}
                onApplyToChart={(presetIndicators, timeframe) => {
                  handleApplyPreset(presetIndicators);
                  if (timeframe) setCurrentInterval(timeframe);
                  setCurrentView('ticker');
                }}
              />
            </Suspense>
          )}

          {currentView === 'change-password' && (
            /* ================= VIEW: DEDICATED CHANGE PASSWORD SCREEN ================= */
            <Suspense fallback={<TabFallback />}>
              <ChangePasswordPage
                onBack={() => setCurrentView('indices')}
                onSuccess={() => setCurrentView('indices')}
              />
            </Suspense>
          )}

          {currentView === 'admin' && (
            /* ================= VIEW: DEDICATED ADMIN MANAGEMENT CONSOLE ================= */
            <Suspense fallback={<TabFallback />}>
              <AdminPanelPage
                user={user}
                onBack={() => setCurrentView('indices')}
              />
            </Suspense>
          )}

          {currentView === 'portfolio-analytics' && (
            /* ================= VIEW: PORTFOLIO QUANTITATIVE ANALYTICS ================= */
            <Suspense fallback={<TabFallback />}>
              <PortfolioAnalyticsView
                portfolioId={selectedPortfolioId || 1}
                onBack={() => setCurrentView('account')}
              />
            </Suspense>
          )}

          {currentView === 'calendar' && (
            /* ================= VIEW 4: UNTITLED UI FINANCIAL CALENDAR ================= */
            <Suspense fallback={<TabFallback />}>
              <MarketCalendar onSelectStock={handleSelectStock} />
            </Suspense>
          )}

          {currentView === 'scanner' && (
            /* ================= VIEW: MORNING INTRADAY MOMENTUM SCANNER ================= */
            <Suspense fallback={<TabFallback />}>
              <MorningScanner onSelectStock={handleSelectStock} />
            </Suspense>
          )}

          {currentView === 'indices' && (
            /* ================= VIEW 0: BENCHMARK INDICES COMMAND CENTER ================= */
            <Suspense fallback={<TabFallback />}>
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
              onManualRefresh={handleManualRefreshIndices}
            />
            </Suspense>
          )}

          {currentView === 'universe' && (
            /* ================= VIEW 1: UNIVERSE DISCOVERY BENTO GRID ================= */
            <Suspense fallback={<TabFallback />}>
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
            </Suspense>
          )}

          {currentView === 'investors' && (
            /* ================= VIEW 3: INDIVIDUAL & INSTITUTIONAL PROFILES ================= */
            <Suspense fallback={<TabFallback />}>
              <InvestorsHub
                selectedInvestorId={selectedInvestorId}
                onSelectInvestor={handleSelectInvestor}
                onSelectStock={handleSelectStock}
              />
            </Suspense>
          )}

          {currentView === 'ticker' && (
            /* ================= VIEW 2: STOCK DEEP DIVE STUDIO ================= */
            <div className="ticker-studio-container">
              {/* Modern Stock Hero Card */}
              <StockHero
                overview={overview}
                loading={loadingOverview}
              />

              {/* Interactive Chart Studio with Technical Indicators */}
              <Suspense fallback={<TabFallback />}>
                <TradingChart
                  symbol={activeSymbol}
                  historyData={historyData}
                  currentPeriod={currentPeriod}
                  onPeriodChange={handlePeriodChange}
                  currentInterval={currentInterval}
                  onIntervalChange={(newI) => handlePeriodChange(currentPeriod, newI)}
                  loading={loadingHistory}
                  activeIndicators={activeIndicators}
                  onToggleIndicator={handleToggleIndicator}
                  onOpenIndicatorModal={() => setIsIndicatorModalOpen(true)}
                  latestTick={latestLiveTick}
                  isMarketOpen={Boolean(marketStatus?.is_open || marketStatus?.is_live)}
                />
              </Suspense>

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
                  className={`tab-nav-btn ${activeTab === 'estimates' ? 'active' : ''}`}
                  onClick={() => setActiveTab('estimates')}
                >
                  <IosGlassIcon icon={DollarSign} variant="teal" size={26} />
                  <span>Estimates & Revisions</span>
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

              {/* Active Tab Panel — each panel is lazy-loaded on first access */}
              <Suspense fallback={<TabFallback />}>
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

                {activeTab === 'estimates' && (
                  <EstimatesTab
                    estimatesData={estimatesData}
                    currentPrice={overview?.currentPrice}
                    loading={loadingEstimates}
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
              </Suspense>
            </div>
          )}
        </main>
      </div>
      )}

      {/* Technical Indicators Popup Modal — lazy loaded, only when opened */}
      {isIndicatorModalOpen && (
        <Suspense fallback={null}>
          <IndicatorModalCenter
            isOpen={isIndicatorModalOpen}
            onClose={() => setIsIndicatorModalOpen(false)}
            activeIndicators={activeIndicators}
            onToggleIndicator={handleToggleIndicator}
            onResetIndicators={handleResetIndicators}
            onApplyPreset={handleApplyPreset}
            candles={historyData?.candles || []}
            symbol={activeSymbol}
            onNavigateView={(view) => {
              setIsIndicatorModalOpen(false);
              navigateToView({ view }, { push: true });
            }}
          />
        </Suspense>
      )}

      {/* Authentication Modal (only when authenticated, e.g. session timeout) */}
      {isAuthenticated && (
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={closeAuthModal}
          initialTab={authModalTab}
        />
      )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isChangePasswordOpen}
        onClose={closeChangePassword}
      />

      {/* User Platform Modal (Watchlists, Portfolios, Presets) */}
      <UserPlatformModal
        isOpen={isUserPlatformOpen}
        onClose={() => setIsUserPlatformOpen(false)}
        initialTab={userPlatformTab}
        onSelectStock={(sym) => {
          handleSelectStock(sym);
          setIsUserPlatformOpen(false);
        }}
        onApplyPreset={(preset) => {
          handleApplyPreset(preset);
          setIsUserPlatformOpen(false);
        }}
        activeIndicators={activeIndicators}
      />
    </div>
  );
}
