import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Hint } from '@/components/shared/Hint';
import { SkeletonChart, SkeletonRows } from '@/components/shared';
import { PERIOD_INTERVAL_RULES } from '@/lib/chartIntervals';
import { liveSocket } from '../../services/liveSocket';
import {
  getIndexHistory,
  getIndexOptions,
  getIndexAnalysis,
  getIndexConstituentsList,
  getSectorMovers,
} from '../../services/api';
import IndexHeader from './studio/IndexHeader';
import { BreadthPanel, InsightsPanel } from './studio/BreadthPanel';
import MoversPanel from './studio/MoversPanel';
import SectorPanel from './studio/SectorPanel';
import ConstituentsPanel from './studio/ConstituentsPanel';

const TradingChart = lazy(() => import('../TradingChart'));
const OptionsTab = lazy(() => import('../Tabs/OptionsTab'));

export default function IndexStudio({
  indexId = 'SP500',
  indexMeta = null,
  activeTab = 'overview',
  onChangeTab,
  onSelectStock,
  onOpenIndicatorModal,
  onOpenFullscreen,
  chart,
  marketStatus = null,
  refreshTrigger = 0,
  // `onManualRefresh` is accepted from App but not used here (refresh arrives via refreshTrigger).
}) {
  // Timestamp of the last data update (shown in ET, no ticking seconds)
  const [chartUpdatedTimestamp, setChartUpdatedTimestamp] = useState(Date.now());
  // Data states
  const [historyData, setHistoryData] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [optionsData, setOptionsData] = useState(null);

  // Sector filter for movers
  const [selectedMoverSector, setSelectedMoverSector] = useState('All');
  const [sectorMoversData, setSectorMoversData] = useState(null);
  const [loadingSectorMovers, setLoadingSectorMovers] = useState(false);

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

  // Live WebSocket tick for the index. Only the header price and the chart consume it;
  // every heavy child below is memoised with stable props so a tick does not re-render it.
  const [latestLiveTick, setLatestLiveTick] = useState(null);

  useEffect(() => {
    const symbolToWatch = indexMeta?.symbol || indexId;
    if (!symbolToWatch) return undefined;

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

  // Stable stock-select callback so memoised tables don't re-render when the parent passes a new function.
  const onSelectStockRef = useRef(onSelectStock);
  onSelectStockRef.current = onSelectStock;
  const handleSelectStock = useCallback((symbol) => onSelectStockRef.current?.(symbol), []);

  // Constituents tab state
  const [constituentStatusFilter, setConstituentStatusFilter] = useState('all'); // 'all', 'losers', 'gainers'
  const [constituentSectorFilter, setConstituentSectorFilter] = useState('All');
  const [constituentSortBy, setConstituentSortBy] = useState('drag');
  const [constituentSearch, setConstituentSearch] = useState('');
  const [constituentsList, setConstituentsList] = useState([]);
  const [totalConstituentsCount, setTotalConstituentsCount] = useState(0);
  const [loadingConstituents, setLoadingConstituents] = useState(false);

  // 1. Index analysis (breadth, drag, boost, sectors, insights)
  const fetchAnalysis = useCallback(
    async (force = false) => {
      // Only show the skeleton on a cold mount when data is empty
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
    },
    [indexId]
  );

  // Sector-filtered movers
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

  // 2. Index history (candles & technicals)
  const fetchHistory = useCallback(
    async (p = period, i = interval, isRetry = false) => {
      setLoadingHistory(true);
      const rule = PERIOD_INTERVAL_RULES[String(p).toLowerCase()] || PERIOD_INTERVAL_RULES['6mo'];
      try {
        const data = await getIndexHistory(indexId, p, i);
        setHistoryData(data);
        // Auto-fallback: empty candles on a non-default interval → retry with the default interval
        if ((!data?.candles || data.candles.length === 0) && !isRetry) {
          if (i !== rule.defaultInterval) {
            setInterval(rule.defaultInterval);
            fetchHistory(p, rule.defaultInterval, true);
          }
        }
      } catch (err) {
        console.error('Error fetching index history:', err);
        if (i !== rule.defaultInterval) {
          setInterval(rule.defaultInterval);
          fetchHistory(p, rule.defaultInterval, true);
        }
      } finally {
        setLoadingHistory(false);
      }
    },
    [indexId, period, interval]
  );

  // 3. Options chain (keeps the selected expiration)
  const fetchOptions = useCallback(
    async (exp = selectedExpiration, under = underlyingType) => {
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
    },
    [indexId, selectedExpiration, underlyingType]
  );

  // 4. Constituents
  const fetchConstituents = useCallback(
    async (force = false) => {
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
    },
    [indexId, constituentStatusFilter, constituentSectorFilter, constituentSortBy, constituentSearch]
  );

  // Load analysis + history on index change (backend uses a 30-minute cache)
  useEffect(() => {
    fetchAnalysis(false);
    fetchHistory();
  }, [indexId, fetchAnalysis, fetchHistory]);

  // Update the timestamp only when data changes
  useEffect(() => {
    if (analysisData || historyData) {
      setChartUpdatedTimestamp(Date.now());
    }
  }, [analysisData, historyData, refreshTrigger]);

  // Lazy-load options when the options tab is open or on refresh
  useEffect(() => {
    if (activeTab === 'options') {
      fetchOptions(selectedExpiration, underlyingType);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, indexId, underlyingType, refreshTrigger]);

  // Lazy-load constituents when the constituents tab is open
  useEffect(() => {
    if (activeTab === 'constituents') {
      fetchConstituents(refreshTrigger > 0);
    }
  }, [activeTab, constituentStatusFilter, constituentSectorFilter, constituentSortBy, constituentSearch, refreshTrigger, fetchConstituents]);

  const handlePeriodChange = useCallback(
    (newPeriod, newInterval) => {
      setPeriod(newPeriod);
      setInterval(newInterval);
      fetchHistory(newPeriod, newInterval);
    },
    [fetchHistory]
  );

  const handleIntervalChange = useCallback((newI) => handlePeriodChange(period, newI), [handlePeriodChange, period]);

  const handleSelectExpiration = useCallback(
    (expDate) => {
      setSelectedExpiration(expDate);
      fetchOptions(expDate, underlyingType);
    },
    [fetchOptions, underlyingType]
  );

  const handleToggleUnderlying = useCallback(
    (type) => {
      setUnderlyingType(type);
      setSelectedExpiration(null);
      fetchOptions(null, type);
    },
    [fetchOptions]
  );

  const handleResetConstituentFilters = useCallback(() => {
    setConstituentStatusFilter('all');
    setConstituentSectorFilter('All');
    setConstituentSearch('');
  }, []);

  const handleChangeTab = useCallback((tab) => onChangeTab?.(tab), [onChangeTab]);

  // Hero stats (live tick first)
  const heroPrice = latestLiveTick?.price ?? indexMeta?.current_price ?? analysisData?.top_boosts?.[0]?.current_price;
  const heroChange = latestLiveTick?.change ?? indexMeta?.price_change;
  const heroChangePct = latestLiveTick?.change_percent ?? indexMeta?.price_change_pct ?? 0;
  const breadth = analysisData?.breadth;
  const totalStocks =
    (breadth ? (breadth.advancers || 0) + (breadth.decliners || 0) + (breadth.unchanged || 0) : 0) || indexMeta?.active_constituents || 0;

  const formattedChartUpdatedET = useMemo(() => {
    try {
      return `${new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(chartUpdatedTimestamp))} ET`;
    } catch {
      return null;
    }
  }, [chartUpdatedTimestamp]);

  // Day and 52-week ranges with fallbacks
  const lastCandle = historyData?.candles?.length ? historyData.candles[historyData.candles.length - 1] : null;
  const dayLow = indexMeta?.day_low ?? (lastCandle?.low > 0 ? lastCandle.low : null);
  const dayHigh = indexMeta?.day_high ?? (lastCandle?.high > 0 ? lastCandle.high : null);
  const yearLow = indexMeta?.year_low ?? historyData?.technicals?.fiftyTwoWeekLow ?? null;
  const yearHigh = indexMeta?.year_high ?? historyData?.technicals?.fiftyTwoWeekHigh ?? null;

  const rangePct = (low, high) => {
    if (low != null && high != null && high > low && heroPrice != null) {
      return Math.min(97, Math.max(3, ((heroPrice - low) / (high - low)) * 100));
    }
    return 50;
  };

  const chartSymbol = indexMeta?.symbol || `^${indexId}`;
  useAssistantSurface('indices', {
    stocks: activeTab === 'constituents' ? () => loadingConstituents ? null : constituentsList : undefined,
    context: { symbol: indexMeta?.symbol || null, period, interval },
    controls: {
      index_tab: field(activeTab, ['overview', 'options', 'constituents'], onChangeTab),
      underlying: field(underlyingType, ['index', 'etf'], setUnderlyingType),
      constituent_search: field(constituentSearch, null, setConstituentSearch),
      constituent_filter: field(constituentStatusFilter, ['all', 'gainers', 'losers'], setConstituentStatusFilter),
    },
    read: () => activeTab === 'constituents' ? `${indexId}: ${totalConstituentsCount} matching constituents. ${constituentsList.slice(0, 8).map(c => c.symbol).join(', ')}.` :
      (document.querySelector('[data-assistant-index] [role="tabpanel"][data-state="active"]')?.innerText || `${indexId} · ${activeTab}`).slice(0, 1500),
  });
  const isMarketLive = Boolean(analysisData?.is_market_live);
  const optionsSymbol = underlyingType === 'etf' ? indexMeta?.etf_proxy || 'SPY' : indexMeta?.options_symbol || '^SPX';

  return (
    <div data-assistant-index className="flex flex-col gap-6 p-4 md:p-6">
      <IndexHeader
        indexId={indexId}
        indexMeta={indexMeta}
        marketStatus={marketStatus}
        isSyncing={Boolean(analysisData?.is_syncing)}
        updatedLabel={formattedChartUpdatedET}
        price={heroPrice}
        change={heroChange}
        changePct={heroChangePct}
        dayLow={dayLow}
        dayHigh={dayHigh}
        dayRangePct={rangePct(dayLow, dayHigh)}
        yearLow={yearLow}
        yearHigh={yearHigh}
        yearRangePct={rangePct(yearLow, yearHigh)}
        totalMarketCap={analysisData?.total_market_cap}
        totalStocks={totalStocks}
      />

      <Tabs value={activeTab} onValueChange={handleChangeTab} className="gap-6">
        <TabsList variant="line">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="options">
            Options
            {indexMeta?.options_symbol && (
              <Badge variant="outline" className="font-mono">
                {indexMeta.options_symbol}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="constituents">
            Constituents
            {totalStocks > 0 && (
              <Badge variant="outline" className="font-mono">
                {totalStocks}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-6">
          <div id="index-candlestick-chart" className="min-w-0">
            <Suspense fallback={<SkeletonChart />}>
              <TradingChart
                symbol={chartSymbol}
                historyData={historyData}
                currentPeriod={period}
                onPeriodChange={handlePeriodChange}
                currentInterval={interval}
                onIntervalChange={handleIntervalChange}
                loading={loadingHistory}
                chart={chart}
                onOpenIndicatorModal={onOpenIndicatorModal}
                onOpenFullscreen={onOpenFullscreen}
                latestTick={latestLiveTick}
                isMarketOpen={isMarketLive}
              />
            </Suspense>
          </div>

          <BreadthPanel breadth={breadth} loading={loadingAnalysis && !analysisData} />
          <InsightsPanel analysisData={analysisData} />
          <MoversPanel
            analysisData={analysisData}
            sectorMoversData={sectorMoversData}
            selectedSector={selectedMoverSector}
            loadingSector={loadingSectorMovers || (loadingAnalysis && !analysisData)}
            onSelectSector={handleSelectMoverSector}
            onSelectStock={handleSelectStock}
          />
          <SectorPanel
            sectors={analysisData?.sector_breakdown}
            selectedSector={selectedMoverSector}
            onSelectSector={handleSelectMoverSector}
          />
        </TabsContent>

        <TabsContent value="options" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Hint label="Option chain source: the cash index or its ETF proxy" asChild>
              <span className="cursor-help text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Underlying</span>
            </Hint>
            <ToggleGroup type="single" size="sm" value={underlyingType} onValueChange={handleToggleUnderlying} aria-label="Option underlying">
              <ToggleGroupItem value="index">
                Index <span className="font-mono text-muted-foreground">{indexMeta?.options_symbol || '^SPX'}</span>
              </ToggleGroupItem>
              <ToggleGroupItem value="etf">
                ETF <span className="font-mono text-muted-foreground">{indexMeta?.etf_proxy || 'SPY'}</span>
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          <Suspense fallback={<SkeletonRows rows={8} />}>
            <OptionsTab
              symbol={optionsSymbol}
              optionsData={optionsData}
              currentPrice={optionsData?.underlying_price || heroPrice}
              onSelectExpiration={handleSelectExpiration}
              loading={loadingOptions}
            />
          </Suspense>
        </TabsContent>

        <TabsContent value="constituents">
          <ConstituentsPanel
            active={activeTab === 'constituents'}
            indexId={indexId}
            shortName={indexMeta?.short_name}
            constituents={constituentsList}
            totalCount={totalConstituentsCount || analysisData?.total_constituents || totalStocks}
            loading={loadingConstituents}
            statusFilter={constituentStatusFilter}
            sectorFilter={constituentSectorFilter}
            sortBy={constituentSortBy}
            search={constituentSearch}
            advancers={breadth?.advancers}
            decliners={breadth?.decliners}
            onStatusFilter={setConstituentStatusFilter}
            onSortBy={setConstituentSortBy}
            onSearch={setConstituentSearch}
            onResetFilters={handleResetConstituentFilters}
            onSelectStock={handleSelectStock}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
