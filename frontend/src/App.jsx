import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Header from './components/Header';
import StockHero from './components/StockHero';
import WatchlistSidebar from './components/WatchlistSidebar';
import TradingChart from './components/TradingChart';
import UniverseGrid from './components/UniverseGrid';
import IndicatorModalCenter from './components/IndicatorModalCenter';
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
  getStocksByTier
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

export default function App() {
  // Current view: 'universe' (Default discovery grid!) or 'ticker' (Deep dive studio)
  const [currentView, setCurrentView] = useState('universe');

  const [activeSymbol, setActiveSymbol] = useState('NVDA');
  const [selectedIndex, setSelectedIndex] = useState('SP500');
  const [selectedTier, setSelectedTier] = useState('MEGA');
  const [selectedSector, setSelectedSector] = useState('All');
  const [navSection, setNavSection] = useState('indices'); // 'indices', 'tiers', 'stocks'
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Indicator Center Modal (MUI / Untitled UI style centered dialog)
  const [isIndicatorModalOpen, setIsIndicatorModalOpen] = useState(false);

  // Active Technical Indicators across the app (None active by default)
  const [activeIndicators, setActiveIndicators] = useState({});

  // Timeframe: 6mo by default
  const [currentPeriod, setCurrentPeriod] = useState('6mo');
  const [currentInterval, setCurrentInterval] = useState('1d');

  // Active Tab in Stock Studio
  const [activeTab, setActiveTab] = useState('overview');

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
          setCurrentView('universe');
        }}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        currentView={currentView}
        onChangeView={setCurrentView}
        indexTitle={selectedIndex}
      />

      {/* Main Layout Area */}
      <div className="main-layout">
        {/* 3-Option Navigation Sidebar (Indices, Tiers, Stocks) */}
        <WatchlistSidebar
          isOpen={isSidebarOpen}
          activeSymbol={activeSymbol}
          onSelectSymbol={handleSelectStock}
          selectedIndex={selectedIndex}
          onSelectIndex={(idx) => {
            setSelectedIndex(idx);
            setNavSection('indices');
            setSelectedSector('All');
            setCurrentView('universe');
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
          stockSignals={historyData?.signals || {}}
          onOpenIndicatorModal={() => setIsIndicatorModalOpen(true)}
          activeIndicatorsCount={activeIndicatorsCount}
          universeStocks={universeStocks}
        />

        {/* Content Workspace */}
        <main className="content-workspace">
          {currentView === 'universe' ? (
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
          ) : (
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
