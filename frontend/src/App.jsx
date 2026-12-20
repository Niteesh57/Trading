import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense, memo } from 'react';
import Header from './components/Header';
import MobileNav from './components/MobileNav';
import { AssistantView } from './components/Assistant/surfaces';
const MarketAssistant = lazy(() => import('./components/Assistant/MarketAssistant'));
const ChatPage = lazy(() => import('./components/Chat/ChatPage'));
import StockHero from './components/StockHero';
import WatchlistSidebar from './components/WatchlistSidebar';
import TopIndicesBar from './components/Indices/TopIndicesBar';
import { useAuth } from './context/AuthContext';
import LoginScreen from './components/auth/LoginScreen';
import { useIndicatorSettings, getActiveCount } from './hooks/useIndicatorSettings';
import { useLiveQuote, mergeQuote } from './services/liveQuotes';
import { strategySupports } from './lib/strategies';
import { combineSupports, isIntervalAllowed, nearestValidCombo } from './lib/timeframes';
import { buildChartUrl, parseChartUrl } from './lib/chartUrl';
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs';
import { ViewFallback, SkeletonPanel } from './components/shared';
import { cn } from './lib/utils';

// â”€â”€â”€ Lazy-loaded heavy views (only parsed when first rendered) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const TradingChart       = lazy(() => import('./components/TradingChart'));
const UniverseGrid       = lazy(() => import('./components/UniverseGrid'));
const IndicatorModalCenter = lazy(() => import('./components/IndicatorModalCenter'));
const ChartWorkspace      = lazy(() => import('./components/ChartWorkspace/ChartWorkspace'));
const InvestorsHub       = lazy(() => import('./components/Investors/InvestorsHub'));
const IndexStudio        = lazy(() => import('./components/Indices/IndexStudio'));
const MarketCalendar     = lazy(() => import('./components/Calendar/MarketCalendar'));
const MorningScanner       = lazy(() => import('./components/Scanner/MorningScanner'));
const StrategyPresetsPage  = lazy(() => import('./components/Strategies/StrategyPresetsPage'));
const ChangePasswordPage   = lazy(() => import('./components/auth/ChangePasswordPage'));
const AdminPanelPage       = lazy(() => import('./components/Admin/AdminPanelPage'));
const UsersPage            = lazy(() => import('./components/Admin/UsersPage'));
const PremiumPage          = lazy(() => import('./components/Premium/PremiumPage'));
const PortfolioPage        = lazy(() => import('./components/Portfolio/PortfolioPage'));
const UserAccountWorkspace = lazy(() => import('./components/user/UserAccountWorkspace'));
const UserPlatformModal    = lazy(() => import('./components/user/UserPlatformModal'));
const AuthModal            = lazy(() => import('./components/auth/AuthModal'));
const ChangePasswordModal  = lazy(() => import('./components/auth/ChangePasswordModal'));

// â”€â”€â”€ Lazy-loaded tab panels (only parsed when the tab is first opened) â”€â”€â”€â”€â”€â”€â”€
const OverviewTab    = lazy(() => import('./components/Tabs/OverviewTab'));
const OptionsTab     = lazy(() => import('./components/Tabs/OptionsTab'));
const FinancialsTab  = lazy(() => import('./components/Tabs/FinancialsTab'));
const AnalystsTab    = lazy(() => import('./components/Tabs/AnalystsTab'));
const EstimatesTab   = lazy(() => import('./components/Tabs/EstimatesTab'));
const NewsTab        = lazy(() => import('./components/Tabs/NewsTab'));
const HoldersTab     = lazy(() => import('./components/Tabs/HoldersTab'));

// â”€â”€â”€ Suspense fallbacks â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const TabFallback = () => <SkeletonPanel />;

const TICKER_TABS = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'options', label: 'Options', icon: Layers },
  { id: 'financials', label: 'Financials', icon: FileText },
  { id: 'analysts', label: 'Analysts', icon: Target },
  { id: 'estimates', label: 'Estimates', icon: DollarSign },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'holders', label: 'Holders', icon: ShieldCheck },
];

/** Stock hero bound to the live quote store, so ticks re-render only this subtree. */
const LiveStockHero = memo(function LiveStockHero({ symbol, overview, loading }) {
  const tick = useLiveQuote(symbol);
  const merged = useMemo(() => mergeQuote(overview, tick), [overview, tick]);
  return <StockHero overview={merged} loading={loading} />;
});

/** Trading chart bound to the live quote store. */
const LiveTradingChart = memo(function LiveTradingChart({ symbol, ...props }) {
  const tick = useLiveQuote(symbol);
  return <TradingChart symbol={symbol} latestTick={tick} {...props} />;
});

/**
 * Fade + small slide when the top-level view changes. Pure CSS (tw-animate-css):
 * no exit delay, no JS animation runtime; disabled by prefers-reduced-motion in app.css.
 */
function ViewTransition({ viewKey, fullWidth = false, children }) {
  return (
    <div key={viewKey} className={`mx-auto flex min-h-full min-w-0 w-full ${fullWidth ? '' : 'max-w-[1600px]'} animate-in flex-col fade-in-0 slide-in-from-bottom-1 duration-200 ease-out`}>
      {children}
    </div>
  );
}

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

import {
  Activity,
  Layers,
  FileText,
  Target,
  DollarSign,
  Newspaper,
  ShieldCheck,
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

  // /chart/NVDA?period=6mo&interval=1d is the full-screen chart page
  let chartRoute = null;
  try {
    chartRoute = parseChartUrl(window.location.pathname, window.location.search);
  } catch (e) {
    // ignore
  }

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

  const storedViewValue = read('view', 'quantpulse_current_view', defaultView);
  return {
    symbol: (chartRoute?.symbol || read('symbol', 'quantpulse_active_symbol', 'NVDA') || 'NVDA').toUpperCase(),
    view: chartRoute ? 'chart' : storedViewValue === 'chart' ? 'ticker' : storedViewValue,
    tab: read('tab', 'quantpulse_active_tab', 'overview'),
    indexTab: read('indexTab', 'quantpulse_index_tab', 'overview'),
    index: read('index', 'quantpulse_selected_index', 'SP500'),
    tier: read('tier', 'quantpulse_selected_tier', 'MEGA'),
    sector: read('sector', 'quantpulse_selected_sector', 'All'),
    navSection: read('section', 'quantpulse_nav_section', 'indices'),
    period: chartRoute?.period || read('period', 'quantpulse_current_period', '6mo'),
    interval: chartRoute?.interval || read('interval', 'quantpulse_current_interval', '1d'),
    investor: read('investor', 'quantpulse_selected_investor', null),
  };
}

// Friendly human-readable label generator for navigation breadcrumbs & back buttons
function getLabelForState(state) {
  if (!state) return 'Indices Hub';
  const { view, symbol, selectedIndex, selectedTier, selectedInvestorId } = state;
  if (view === 'calendar') return 'Market Calendar';
  if (view === 'assistant') return 'Super Formula';
  if (view === 'scanner') return 'Morning Scanner';
  if (view === 'strategies') return 'Strategy Presets';
  if (view === 'change-password') return 'Change Password';
  if (view === 'admin') return 'Admin Console';
  if (view === 'users') return 'Users';
  if (view === 'premium') return 'Premium Strategies';
  if (view === 'portfolio') return 'Portfolio';
  if (view === 'ticker') return symbol ? symbol.toUpperCase() : 'Stock Studio';
  if (view === 'chart') return symbol ? `${symbol.toUpperCase()} chart` : 'Chart';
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

/**
 * URL for a navigation snapshot. The full-screen chart has a path of its own (/chart/NVDA?...);
 * every other view keeps the existing ?view=... query on the root path.
 */
function urlFor(state, chartExtras) {
  if (state.view === 'chart') {
    return buildChartUrl({
      symbol: state.symbol,
      period: state.period,
      interval: state.interval,
      adjusted: chartExtras?.adjusted,
      strategyId: chartExtras?.strategyId,
      instances: chartExtras?.instances,
    });
  }
  const qs = buildQueryString(state);
  return `/${qs ? `?${qs}` : ''}${window.location.hash}`;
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
  // Sidebar is a docked panel on desktop (>= 1024px) and an overlay drawer on phones/tablets.
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => typeof window === 'undefined' || window.innerWidth >= 1024);

  // Selected Investor ID for Profiles deep-dive
  const [selectedInvestorId, setSelectedInvestorId] = useState(initial.investor);

  // Automatically reset scroll position when active view or active ticker changes.
  // On phones/tablets the sidebar is a drawer, so close it after navigating.
  useEffect(() => {
    if (window.innerWidth < 1024) setIsSidebarOpen(false);
    scrollToTop();
    const timer = setTimeout(scrollToTop, 25);
    return () => clearTimeout(timer);
  }, [currentView, activeSymbol, scrollToTop]);

  // Authentication state & modal controls
  const {
    user,
    isAuthenticated,
    isAuthModalOpen,
    authModalTab,
    closeAuthModal,
    isChangePasswordOpen,
    closeChangePassword,
  } = useAuth();

  // Technical Indicators state & presets hook
  const {
    chart,
    activeIndicators,
    isIndicatorModalOpen,
    setIsIndicatorModalOpen,
    applyPreset: handleApplyPreset,
  } = useIndicatorSettings();

  // Latest chart settings for URL building without re-creating the navigation callbacks.
  const chartExtrasRef = useRef(null);
  chartExtrasRef.current = {
    adjusted: chart.adjusted,
    strategyId: chart.strategy?.strategyId || null,
    instances: chart.instances,
  };

  // Timeframe: 6mo by default
  const [currentPeriod, setCurrentPeriod] = useState(initial.period);
  const [currentInterval, setCurrentInterval] = useState(initial.interval);

  // User Platform Management (Watchlists, Presets)
  const [isUserPlatformOpen, setIsUserPlatformOpen] = useState(false);
  const [userPlatformTab, setUserPlatformTab] = useState('watchlists');
  const [accountTab, setAccountTab] = useState('watchlists');
  const [assistantPremium, setAssistantPremium] = useState(null);
  if (assistantPremium && currentView !== 'premium') setAssistantPremium(null);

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
    window.history.replaceState(initialSnapshot, '', urlFor(initialSnapshot, chartExtrasRef.current));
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
      ((nextView === 'ticker' || nextView === 'chart') && nextSymbol !== activeSymbol) ||
      (nextView === 'ticker' && nextActiveTab !== activeTab) ||
      (nextView === 'indices' && nextIndexTab !== indexStudioTab) ||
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

    const newUrl = urlFor(nextSnapshot, chartExtrasRef.current);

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
      localStorage.setItem('quantpulse_current_view', currentView === 'chart' ? 'ticker' : currentView);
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

      const newUrl = urlFor(
        {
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
        },
        { adjusted: chart.adjusted, strategyId: chart.strategy?.strategyId || null, instances: chart.instances }
      );

      if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== newUrl) {
        const curState = window.history.state || {};
        window.history.replaceState({ ...curState, activeTab, indexStudioTab, period: currentPeriod, interval: currentInterval }, '', newUrl);
      }
    } catch (err) {
      console.warn('Failed to sync state to URL/localStorage:', err);
    }
  }, [activeSymbol, currentView, activeTab, indexStudioTab, selectedIndex, selectedTier, selectedSector, navSection, currentPeriod, currentInterval, selectedInvestorId, chart.adjusted, chart.strategy, chart.instances]);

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
          const chartRoute = parseChartUrl(window.location.pathname, window.location.search);
          const params = new URLSearchParams(window.location.search);
          const sym = chartRoute?.symbol || params.get('symbol') || params.get('ticker');
          const vw = chartRoute ? 'chart' : params.get('view');
          const tab = params.get('tab');
          const iTab = params.get('indexTab');
          const idx = params.get('index');
          const tier = params.get('tier');
          const sec = params.get('sector');
          const navSec = params.get('section');
          const per = chartRoute?.period || params.get('period');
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
          if (chartRoute?.interval) setCurrentInterval(chartRoute.interval);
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
    if (currentView === 'chart') {
      return { view: 'ticker', label: activeSymbol };
    }
    if (currentView === 'ticker') {
      return { view: 'indices', label: 'Indices Hub' };
    }
    if (currentView === 'investors' && selectedInvestorId) {
      return { view: 'investors', selectedInvestorId: null, label: 'Profiles Hub' };
    }
    return null;
  }, [navHistoryStack, currentView, selectedInvestorId, activeSymbol]);

  // Back navigation handler: operates seamlessly with browser history
  const handleGoBack = useCallback(() => {
    if (navHistoryStack.length > 0) {
      window.history.back();
    } else {
      if (currentView === 'chart') {
        navigateTo({ view: 'ticker' }, { push: false, replace: true });
      } else if (currentView === 'ticker') {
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
          if (!controller.signal.aborted) setUniverseStocks(res.stocks || []);
        } else {
          // Default to indices
          const res = await getIndexConstituents(selectedIndex || 'SP500', 700, 0, controller.signal);
          if (!controller.signal.aborted) setUniverseStocks(res.constituents || []);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Error loading universe constituents:', err);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingUniverse(false);
      }
    }

    loadUniverseData();
    return () => { controller.abort(); };
  }, [selectedIndex, selectedTier, navSection, isAuthenticated]);

  // History requests: only the latest one may update the chart; the price basis (adjusted / raw) comes from chart settings.
  const historyReqRef = useRef(0);
  const historyControllerRef = useRef(null);
  const adjustedLiveRef = useRef(chart.adjusted);
  adjustedLiveRef.current = chart.adjusted;
  const adjustedFetchedRef = useRef(chart.adjusted);

  const loadHistory = useCallback(async (symbol, period, interval) => {
    const id = ++historyReqRef.current;
    historyControllerRef.current?.abort();
    const controller = new AbortController();
    historyControllerRef.current = controller;
    adjustedFetchedRef.current = adjustedLiveRef.current;
    setLoadingHistory(true);
    try {
      const hist = await getTickerHistory(symbol, period, interval, controller.signal, adjustedLiveRef.current);
      if (!controller.signal.aborted && id === historyReqRef.current) setHistoryData(hist);
    } catch (err) {
      if (!controller.signal.aborted && id === historyReqRef.current) {
        setHistoryData(null);
        console.error('Error fetching period history:', err);
      }
    } finally {
      if (!controller.signal.aborted && id === historyReqRef.current) setLoadingHistory(false);
    }
  }, []);

  // 2. Fetch Overview & History whenever activeSymbol changes
  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    historyControllerRef.current?.abort();
    const historyController = new AbortController();
    historyControllerRef.current = historyController;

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

      const requestId = ++historyReqRef.current;
      adjustedFetchedRef.current = adjustedLiveRef.current;
      // A slow or failed overview must not hold a ready chart behind its loading state.
      await Promise.allSettled([
        getTickerOverview(activeSymbol, controller.signal)
          .then((ov) => { if (!controller.signal.aborted) setOverview(ov); })
          .catch((err) => { if (!controller.signal.aborted) console.error('Error loading ticker overview:', err); })
          .finally(() => { if (!controller.signal.aborted) setLoadingOverview(false); }),
        getTickerHistory(activeSymbol, currentPeriod, currentInterval, historyController.signal, adjustedLiveRef.current)
          .then((hist) => {
            if (!historyController.signal.aborted && requestId === historyReqRef.current) setHistoryData(hist);
          })
          .catch((err) => { if (!historyController.signal.aborted) console.error('Error loading ticker history:', err); })
          .finally(() => {
            if (!historyController.signal.aborted && requestId === historyReqRef.current) setLoadingHistory(false);
          }),
      ]);
    }

    loadCoreData();
    return () => {
      controller.abort();
      historyControllerRef.current?.abort();
    };
  }, [activeSymbol, isAuthenticated]);

  // 2b. Live ticks are consumed by LiveStockHero / LiveTradingChart through the liveQuotes store,
  //     so App itself never re-renders on a tick.

  // 3. Fetch History when Period or Interval changes
  const handlePeriodChange = useCallback(async (period, interval) => {
    setCurrentPeriod(period);
    setCurrentInterval(interval);
    await loadHistory(activeSymbol, period, interval);
  }, [activeSymbol, loadHistory]);

  // Switching between adjusted and raw prices needs fresh candles.
  useEffect(() => {
    if (!isAuthenticated || adjustedFetchedRef.current === chart.adjusted) return;
    loadHistory(activeSymbol, currentPeriod, currentInterval);
  }, [chart.adjusted, isAuthenticated, activeSymbol, currentPeriod, currentInterval, loadHistory]);

  // 4. Lazy-load Tab Data based on activeTab
  useEffect(() => {
    const controller = new AbortController();

    async function loadTabData() {
      try {
        if (activeTab === 'options' && !optionsData) {
          setLoadingOptions(true);
          const res = await getTickerOptions(activeSymbol, null, controller.signal);
          if (!controller.signal.aborted) setOptionsData(res);
        } else if (activeTab === 'financials' && !financials) {
          setLoadingFinancials(true);
          const res = await getTickerFinancials(activeSymbol, controller.signal);
          if (!controller.signal.aborted) setFinancials(res);
        } else if (activeTab === 'analysts' && !analystData) {
          setLoadingAnalysts(true);
          const res = await getTickerAnalysts(activeSymbol, controller.signal);
          if (!controller.signal.aborted) setAnalystData(res);
        } else if (activeTab === 'estimates' && !estimatesData) {
          setLoadingEstimates(true);
          const res = await getTickerEstimates(activeSymbol, controller.signal);
          if (!controller.signal.aborted) setEstimatesData(res);
        } else if (activeTab === 'news' && !newsData) {
          setLoadingNews(true);
          const res = await getTickerNews(activeSymbol, controller.signal);
          if (!controller.signal.aborted) setNewsData(res);
        } else if (activeTab === 'holders' && !holdersData) {
          setLoadingHolders(true);
          const res = await getTickerHolders(activeSymbol, controller.signal);
          if (!controller.signal.aborted) setHoldersData(res);
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('Failed to load tab data:', err);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingOptions(false);
          setLoadingFinancials(false);
          setLoadingAnalysts(false);
          setLoadingEstimates(false);
          setLoadingNews(false);
          setLoadingHolders(false);
        }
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


  const toggleSidebar = useCallback(() => setIsSidebarOpen((v) => !v), []);
  // The chart that opens the modal passes its own timeframe + handlers (the index page has its own); the sidebar passes nothing.
  const [modalContext, setModalContext] = useState(null);
  const openIndicatorModal = useCallback((ctx) => {
    setModalContext(ctx && typeof ctx.period === 'string' ? ctx : null);
    setIsIndicatorModalOpen(true);
  }, [setIsIndicatorModalOpen]);
  // Strategies page -> chart. Rule strategies run on the chart (signals + backtest); old indicator-only
  // presets just switch their indicators on. The timeframe is moved to the nearest one the strategy supports.
  const handleApplyStrategyToChart = useCallback((indicatorMap, timeframe, strategyDef) => {
    if (strategyDef) {
      const ref = strategyDef.author === 'QuantPulse' ? { strategyId: strategyDef.id } : { strategyDef };
      chart.actions.applyStrategy(ref);
      const combined = combineSupports([{ id: strategyDef.id, name: strategyDef.name, supports: strategySupports(strategyDef) }]);
      const wanted = { period: currentPeriod, interval: timeframe && isIntervalAllowed(combined, timeframe) ? timeframe : currentInterval };
      const combo = nearestValidCombo(combined, wanted);
      if (combo && (combo.period !== currentPeriod || combo.interval !== currentInterval)) {
        handlePeriodChange(combo.period, combo.interval);
      }
    } else {
      handleApplyPreset(indicatorMap);
      if (timeframe && timeframe !== currentInterval) handlePeriodChange(currentPeriod, timeframe);
    }
    setCurrentView('ticker');
  }, [chart.actions, currentPeriod, currentInterval, handlePeriodChange, handleApplyPreset]);
  const handleOpenChart = useCallback((sym) => {
    if (!sym) return;
    navigateTo({ view: 'chart', symbol: sym }, { push: true });
  }, [navigateTo]);
  const handleSelectChartSymbol = useCallback((sym) => {
    if (!sym) return;
    navigateTo({ view: 'chart', symbol: sym }, { push: true });
  }, [navigateTo]);
  const openUserPlatform = useCallback((tab) => {
    setUserPlatformTab(tab || 'watchlists');
    setIsUserPlatformOpen(true);
  }, []);
  const handleIntervalChange = useCallback((newI) => handlePeriodChange(currentPeriod, newI), [handlePeriodChange, currentPeriod]);
  const goHome = useCallback(() => setCurrentView('indices'), []);

  const assistant = isAuthenticated && currentView !== 'assistant' && (
    <Suspense fallback={null}>
      <MarketAssistant key={user.id} app={{
        openChat: () => navigateTo({ view: 'assistant' }, { push: true }),
        view: currentView, symbol: activeSymbol, period: currentPeriod, interval: currentInterval,
        tab: currentView === 'ticker' ? activeTab : currentView === 'indices' ? indexStudioTab : null,
        chart, overview, historyData, analystData, loadingHistory, isAdmin: user.role === 'admin',
        loading: currentView === 'chart' ? loadingHistory : currentView === 'ticker' && (
          { overview: loadingOverview, options: loadingOptions, financials: loadingFinancials, analysts: loadingAnalysts,
            estimates: loadingEstimates, news: loadingNews, holders: loadingHolders }[activeTab]),
        navigate(action) {
          const next = { view: action.view };
          if (action.symbol) next.symbol = action.symbol;
          if (action.view === 'account' && action.tab) setAccountTab(action.tab);
          if (action.view === 'ticker' && action.tab) next.activeTab = action.tab;
          if (action.view === 'indices' && action.tab) next.indexStudioTab = action.tab;
          if (action.index) Object.assign(next, { selectedIndex: action.index, navSection: 'indices' });
          if (action.tier) Object.assign(next, { selectedTier: action.tier, navSection: 'tiers' });
          navigateTo(next);
        },
        showChart(symbol, combo) {
          if (symbol === activeSymbol && (combo.period !== currentPeriod || combo.interval !== currentInterval)) {
            handlePeriodChange(combo.period, combo.interval);
          }
          navigateTo({ view: 'chart', symbol, ...combo });
        },
        openPremium(selection) {
          setAssistantPremium(previous => ({ ...selection, key: (previous?.key || 0) + 1 }));
          navigateTo({ view: 'premium' });
        },
      }} />
    </Suspense>
  );

  const showIndicesBar = currentView === 'indices' || currentView === 'universe' || currentView === 'ticker';
  const viewKey = currentView === 'ticker' ? `ticker-${activeSymbol}` : currentView === 'investors' ? `investors-${selectedInvestorId || 'hub'}` : currentView;

  const indicatorModal = isIndicatorModalOpen ? (
    <Suspense fallback={null}>
      <IndicatorModalCenter
        isOpen={isIndicatorModalOpen}
        onClose={() => setIsIndicatorModalOpen(false)}
        chart={chart}
        period={modalContext?.period ?? currentPeriod}
        interval={modalContext?.interval ?? currentInterval}
        onChangeTimeframe={modalContext?.onChangeTimeframe ?? handlePeriodChange}
        initialTab={modalContext?.tab || 'Indicators'}
        candles={modalContext?.candles ?? (historyData?.candles || [])}
        symbol={modalContext?.symbol ?? activeSymbol}
        onNavigateView={(view) => {
          setIsIndicatorModalOpen(false);
          handleChangeView(view);
        }}
      />
    </Suspense>
  ) : null;

  // Full-screen chart: its own page, no header / sidebar / mobile nav.
  if (isAuthenticated && currentView === 'chart') {
    return (
      <AssistantView.Provider value={currentView}>
        {assistant}
        <Suspense fallback={<ViewFallback />}>
          <ChartWorkspace
            symbol={activeSymbol}
            overview={overview}
            historyData={historyData}
            loading={loadingHistory}
            period={currentPeriod}
            interval={currentInterval}
            onChangeTimeframe={handlePeriodChange}
            chart={chart}
            isMarketOpen={Boolean(marketStatus?.is_open || marketStatus?.is_live)}
            onBack={handleGoBack}
            onSelectSymbol={handleSelectChartSymbol}
            onChangeView={handleChangeView}
            onOpenIndicatorModal={openIndicatorModal}
          />
        </Suspense>
        {indicatorModal}
      </AssistantView.Provider>
    );
  }

  return (
    <AssistantView.Provider value={isAuthenticated ? currentView : null}>
    {assistant}
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <Header
        activeSymbol={activeSymbol}
        onSelectSymbol={handleSelectStock}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={toggleSidebar}
        currentView={currentView}
        onChangeView={handleChangeView}
        selectedInvestorId={selectedInvestorId}
        onGoBack={handleGoBack}
        backTarget={backTarget}
        canGoBack={navHistoryStack.length > 0}
        onOpenUserModal={openUserPlatform}
        onNavigateAccount={handleNavigateAccount}
      />

      {!isAuthenticated ? (
        <LoginScreen />
      ) : (
        <div className="relative flex min-h-0 flex-1">
          {isSidebarOpen && currentView !== 'assistant' && (
            <button
              type="button"
              aria-label="Close sidebar"
              className="fixed inset-0 top-14 z-20 bg-black/40 lg:hidden"
              onClick={() => setIsSidebarOpen(false)}
            />
          )}
          {/* Super Formula has its own chat history sidebar, so the market sidebar steps aside there. */}
          {currentView !== 'assistant' && <WatchlistSidebar
            isOpen={isSidebarOpen}
            selectedIndex={selectedIndex}
            onSelectIndex={handleSelectIndexStocks}
            selectedTier={selectedTier}
            onSelectTier={handleSelectTier}
            selectedSector={selectedSector}
            onSelectSector={setSelectedSector}
            navSection={navSection}
            onOpenUniverseView={handleOpenUniverseView}
            selectedInvestorId={selectedInvestorId}
            onSelectInvestor={handleSelectInvestor}
            onOpenInvestorsView={() => handleSelectInvestor(null)}
            stockSignals={historyData?.signals || {}}
            onOpenIndicatorModal={openIndicatorModal}
            activeIndicatorsCount={activeIndicatorsCount}
            universeStocks={universeStocks}
            currentView={currentView}
            onOpenCalendarView={handleOpenCalendarView}
            onOpenScannerView={handleOpenScannerView}
            onChangeView={handleChangeView}
          />}

          <main ref={mainContentRef} data-assistant-view={currentView} className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain max-lg:pb-[calc(4rem+env(safe-area-inset-bottom))]">
            {showIndicesBar && (
              <TopIndicesBar
                indices={indicesSummary}
                marketStatus={marketStatus}
                selectedIndex={selectedIndex}
                onSelectIndex={handleSelectIndexStudio}
                onRefresh={handleManualRefreshIndices}
                isRefreshing={isRefreshingIndices}
                autoRefreshEnabled={autoRefreshEnabled}
                onToggleAutoRefresh={() => setAutoRefreshEnabled((v) => !v)}
              />
            )}

            <ViewTransition viewKey={viewKey} fullWidth={currentView === 'assistant'}>
              <Suspense fallback={<ViewFallback />}>
                {currentView === 'account' && (
                  <UserAccountWorkspace
                    initialTab={accountTab}
                    onBack={goHome}
                    onSelectStock={(sym) => {
                      handleSelectStock(sym);
                      setCurrentView('ticker');
                    }}
                    onApplyPreset={(preset) => {
                      handleApplyPreset(preset);
                      setCurrentView('ticker');
                    }}
                    activeIndicators={activeIndicators}
                  />
                )}

                {currentView === 'strategies' && (
                  <StrategyPresetsPage
                    onBack={goHome}
                    onApplyToChart={handleApplyStrategyToChart}
                    appliedStrategyId={chart.strategy?.strategyId || chart.strategy?.strategyDef?.id || null}
                    onRemoveStrategy={chart.actions.removeStrategy}
                  />
                )}

                {currentView === 'change-password' && <ChangePasswordPage onBack={goHome} onSuccess={goHome} />}

                {currentView === 'admin' && <AdminPanelPage user={user} onBack={goHome} />}

                {currentView === 'users' && <UsersPage user={user} onBack={goHome} />}

                {currentView === 'premium' && <PremiumPage key={assistantPremium?.key} initialSelection={assistantPremium} onBack={goHome} />}

                {currentView === 'calendar' && <MarketCalendar onSelectStock={handleSelectStock} />}

                {currentView === 'assistant' && <ChatPage key={user.id} user={user} onOpenSymbol={(sym) => navigateTo({ view: 'chart', symbol: sym }, { push: true })} />}

                {currentView === 'scanner' && <MorningScanner onSelectStock={handleSelectStock} />}

                {currentView === 'portfolio' && <PortfolioPage onSelectStock={handleSelectStock} />}

                {currentView === 'indices' && (
                  <IndexStudio
                    indexId={selectedIndex}
                    indexMeta={activeIndexMeta}
                    activeTab={indexStudioTab}
                    onChangeTab={setIndexStudioTab}
                    onSelectStock={handleSelectStock}
                    onOpenIndicatorModal={openIndicatorModal}
                    onOpenFullscreen={handleOpenChart}
                    chart={chart}
                    marketStatus={marketStatus}
                    refreshTrigger={indicesRefreshTrigger}
                    onManualRefresh={handleManualRefreshIndices}
                  />
                )}

                {currentView === 'universe' && (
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
                  <InvestorsHub selectedInvestorId={selectedInvestorId} onSelectInvestor={handleSelectInvestor} onSelectStock={handleSelectStock} />
                )}

                {currentView === 'ticker' && (
                  <div className="flex flex-col gap-4 p-4 md:p-6">
                    <LiveStockHero symbol={activeSymbol} overview={overview} loading={loadingOverview} />

                    <LiveTradingChart
                      symbol={activeSymbol}
                      historyData={historyData}
                      currentPeriod={currentPeriod}
                      onPeriodChange={handlePeriodChange}
                      currentInterval={currentInterval}
                      onIntervalChange={handleIntervalChange}
                      loading={loadingHistory}
                      chart={chart}
                      onOpenIndicatorModal={openIndicatorModal}
                      onOpenFullscreen={handleOpenChart}
                      isMarketOpen={Boolean(marketStatus?.is_open || marketStatus?.is_live)}
                    />

                    <Tabs value={activeTab} onValueChange={setActiveTab} className="gap-4">
                      <TabsList variant="line" className="sticky top-0 z-10 bg-background">
                        {TICKER_TABS.map(({ id, label, icon: Icon }) => (
                          <TabsTrigger key={id} value={id}>
                            <Icon className="size-3.5" />
                            {label}
                          </TabsTrigger>
                        ))}
                      </TabsList>
                    </Tabs>

                    <Suspense fallback={<TabFallback />}>
                      <div key={activeTab} data-assistant-reading className={cn('animate-in fade-in-0 duration-200')}>
                        {activeTab === 'overview' && <OverviewTab overview={overview} historyData={historyData} />}
                        {activeTab === 'options' && (
                          <OptionsTab
                            symbol={activeSymbol}
                            optionsData={optionsData}
                            currentPrice={overview?.currentPrice}
                            onSelectExpiration={handleSelectExpiration}
                            loading={loadingOptions}
                          />
                        )}
                        {activeTab === 'financials' && <FinancialsTab financials={financials} loading={loadingFinancials} />}
                        {activeTab === 'analysts' && <AnalystsTab analystData={analystData} currentPrice={overview?.currentPrice} loading={loadingAnalysts} />}
                        {activeTab === 'estimates' && <EstimatesTab estimatesData={estimatesData} currentPrice={overview?.currentPrice} loading={loadingEstimates} />}
                        {activeTab === 'news' && <NewsTab newsData={newsData} loading={loadingNews} />}
                        {activeTab === 'holders' && <HoldersTab holdersData={holdersData} loading={loadingHolders} />}
                      </div>
                    </Suspense>
                  </div>
                )}
              </Suspense>
            </ViewTransition>
          </main>
        <MobileNav currentView={currentView} onChangeView={handleChangeView} />
        </div>
      )}

      {indicatorModal}

      <Suspense fallback={null}>
        {isAuthenticated && isAuthModalOpen && <AuthModal isOpen={isAuthModalOpen} onClose={closeAuthModal} initialTab={authModalTab} />}
        {isChangePasswordOpen && <ChangePasswordModal isOpen={isChangePasswordOpen} onClose={closeChangePassword} />}
        {isUserPlatformOpen && (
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
        )}
      </Suspense>
    </div>
    </AssistantView.Provider>
  );
}
