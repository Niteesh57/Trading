import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { Clock, Pause, Play, RefreshCw, SearchX } from 'lucide-react';
import { getMarketStatus, getMorningScanner } from '@/services/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, Hint, PageHeader, SkeletonRows } from '@/components/shared';
import { Skeleton } from '@/components/ui/misc';
import { cn } from '@/lib/utils';
import ScannerSummary from './parts/ScannerSummary';
import ScannerFilters from './parts/ScannerFilters';
import ScannerTable from './parts/ScannerTable';
import ScannerCards from './parts/ScannerCards';
import { GAP_LEADER, POLL_INTERVAL_MS, RVOL_SURGE, sortStocks } from './parts/scannerUtils';

function formatClock(tsSeconds) {
  if (!tsSeconds) return null;
  return new Date(tsSeconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function MorningScanner({ onSelectStock }) {
  const [scannerData, setScannerData] = useState(null);
  const [marketStatus, setMarketStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [activeFilter, setActiveFilter] = useState('all'); // all | orb | rvol | gappers | vwap
  const [viewMode, setViewMode] = useState('table'); // table | cards
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('score'); // score | gap | rvol | change
  const [minPrice, setMinPrice] = useState('');
  const [minRvol, setMinRvol] = useState('');
  const [minGap, setMinGap] = useState('');
  const [sector, setSector] = useState('');

  const inFlight = useRef(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [res, status] = await Promise.all([
        getMorningScanner({ limit: 45, refresh: isRefresh }),
        getMarketStatus().catch(() => null),
      ]);
      setScannerData(res);
      if (status) setMarketStatus(status);
      setError(res?.error && !res?.stocks?.length ? res.error : null);
    } catch (err) {
      console.error('Failed to load morning scanner:', err);
      setError(err?.message || 'Failed to load scanner data.');
    } finally {
      inFlight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Poll every 60 s while enabled and the tab is visible.
  useEffect(() => {
    if (!autoRefresh) return undefined;
    let timer = null;
    const start = () => {
      if (!timer) timer = setInterval(() => loadData(true), POLL_INTERVAL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) start();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [autoRefresh, loadData]);

  const rawStocks = useMemo(() => scannerData?.stocks || [], [scannerData]);
  const summary = scannerData?.summary || {};

  const sectors = useMemo(
    () => [...new Set(rawStocks.map((s) => s.sector).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [rawStocks]
  );

  const scanTypes = useMemo(
    () => [
      { id: 'all', label: 'All', count: rawStocks.length },
      { id: 'orb', label: 'ORB breakouts', count: summary.active_breakouts_count || 0 },
      { id: 'rvol', label: `RVOL >${RVOL_SURGE}x` },
      { id: 'gappers', label: `Gap >${GAP_LEADER}%` },
      { id: 'vwap', label: 'Above VWAP' },
    ],
    [rawStocks.length, summary.active_breakouts_count]
  );

  const filteredStocks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const pMin = parseFloat(minPrice);
    const rMin = parseFloat(minRvol);
    const gMin = parseFloat(minGap);
    return rawStocks.filter((stock) => {
      if (q) {
        const hit =
          stock.symbol.toLowerCase().includes(q) ||
          (stock.name || '').toLowerCase().includes(q) ||
          (stock.sector || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (!Number.isNaN(pMin) && (stock.current_price || 0) < pMin) return false;
      if (!Number.isNaN(rMin) && (stock.rvol || 0) < rMin) return false;
      if (!Number.isNaN(gMin) && Math.abs(stock.gap_pct || 0) < gMin) return false;
      if (sector && stock.sector !== sector) return false;

      if (activeFilter === 'rvol') return (stock.rvol || 0) >= RVOL_SURGE;
      if (activeFilter === 'orb') return stock.orb_status === 'BULLISH BREAKOUT';
      if (activeFilter === 'gappers') return Math.abs(stock.gap_pct || 0) >= GAP_LEADER;
      if (activeFilter === 'vwap') return stock.is_above_vwap;
      return true;
    });
  }, [rawStocks, searchQuery, activeFilter, minPrice, minRvol, minGap, sector]);

  const sortedStocks = useMemo(() => sortStocks(filteredStocks, sortBy), [filteredStocks, sortBy]);

  const hasActiveFilters = Boolean(searchQuery || minPrice || minRvol || minGap || sector || activeFilter !== 'all');
  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setMinPrice('');
    setMinRvol('');
    setMinGap('');
    setSector('');
    setActiveFilter('all');
  }, []);

  const refreshNow = useCallback(() => loadData(true), [loadData]);
  const isOpen = marketStatus?.is_open;
  const updatedAt = formatClock(scannerData?.timestamp);
  useAssistantSurface('scanner', {
    stocks: () => loading && !scannerData ? null : sortedStocks,
    controls: {
      filter: field(activeFilter, ['all', 'orb', 'rvol', 'gappers', 'vwap'], setActiveFilter),
      sort: field(sortBy, ['score', 'gap', 'rvol', 'change'], setSortBy),
      layout: field(viewMode, ['table', 'cards'], setViewMode),
      search: field(searchQuery, null, setSearchQuery),
      sector: field(sector, ['', ...sectors], setSector),
    },
    read: () => loading || error ? 'Scanner data is currently unavailable.' :
      `Scanner · ${updatedAt || 'update time unavailable'} · ${sortedStocks.length} matches. ` +
      sortedStocks.slice(0, 6).map(s => `${s.symbol}: gap ${s.gap_pct ?? 'unavailable'}%, relative volume ${s.rvol ?? 'unavailable'}.`).join(' '),
  });

  const headerActions = (
    <>
      <Hint id={isOpen ? 'live_badge' : 'delayed_badge'}>
        <Badge variant={isOpen ? 'gain' : 'outline'} tabIndex={0} className="cursor-help">
          {isOpen ? (
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-gain opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-gain" />
            </span>
          ) : (
            <Clock />
          )}
          {isOpen ? 'Live' : 'Closed'}
        </Badge>
      </Hint>
      {updatedAt && (
        <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
          Updated {updatedAt}
          {!autoRefresh && ' · paused'}
        </span>
      )}
      <Hint label={autoRefresh ? 'Pause auto-refresh (every 60 s)' : 'Resume auto-refresh (every 60 s)'}>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => setAutoRefresh((v) => !v)}
          aria-label={autoRefresh ? 'Pause auto-refresh' : 'Resume auto-refresh'}
        >
          {autoRefresh ? <Pause /> : <Play />}
        </Button>
      </Hint>
      <Hint label="Refresh now">
        <Button variant="outline" size="icon-sm" onClick={refreshNow} disabled={refreshing || loading} aria-label="Refresh now">
          <RefreshCw className={cn(refreshing && 'animate-spin')} />
        </Button>
      </Hint>
    </>
  );

  return (
    <div data-assistant-target="stocks" className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        title="Morning scanner"
        description={summary.market_session_date ? `Intraday momentum · session ${summary.market_session_date}` : 'Intraday momentum'}
        actions={headerActions}
      />

      {loading && !scannerData ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-20 w-full rounded-xl" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-32 rounded-xl" />
            ))}
          </div>
        </div>
      ) : (
        <ScannerSummary summary={summary} stocks={rawStocks} totalScanned={scannerData?.total_scanned || 0} onSelectStock={onSelectStock} />
      )}

      <ScannerFilters
        scanTypes={scanTypes}
        activeFilter={activeFilter}
        onFilterChange={setActiveFilter}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        minPrice={minPrice}
        onMinPriceChange={setMinPrice}
        minRvol={minRvol}
        onMinRvolChange={setMinRvol}
        minGap={minGap}
        onMinGapChange={setMinGap}
        sectors={sectors}
        sector={sector}
        onSectorChange={setSector}
        sortBy={sortBy}
        onSortChange={setSortBy}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      {loading && !scannerData ? (
        <Card className="p-4">
          <SkeletonRows rows={10} />
        </Card>
      ) : error && rawStocks.length === 0 ? (
        <Card>
          <ErrorState title="Scanner unavailable" description={error} onRetry={refreshNow} />
        </Card>
      ) : sortedStocks.length === 0 ? (
        <Card>
          <EmptyState
            icon={SearchX}
            title={rawStocks.length ? 'No stocks match these filters' : 'No scanner results yet'}
            description={rawStocks.length ? 'Loosen a filter or reset to see the full list.' : 'Results appear once intraday data is available.'}
            action={
              hasActiveFilters ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : null
            }
          />
        </Card>
      ) : viewMode === 'cards' ? (
        <ScannerCards stocks={sortedStocks} onSelectStock={onSelectStock} />
      ) : (
        <Card className="overflow-hidden">
          <ScannerTable stocks={sortedStocks} sortBy={sortBy} onSort={setSortBy} onSelectStock={onSelectStock} />
        </Card>
      )}
    </div>
  );
}
