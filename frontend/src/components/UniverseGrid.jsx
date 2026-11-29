import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { useVirtualizer } from '@tanstack/react-virtual';
import { LayoutGrid, List, Search, X } from 'lucide-react';
import StockSquareCard from './StockSquareCard';
import { matchesSector, GICS_SECTORS, computeSectorCounts } from '@/utils/sectorUtils';
import { EmptyState, Hint, PageHeader, SkeletonCards, SkeletonRows } from '@/components/shared';
import { Input } from '@/components/ui/misc';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const SORT_OPTIONS = [
  { value: 'market_cap', label: 'Market cap' },
  { value: 'symbol', label: 'Symbol A–Z' },
  { value: 'change', label: 'Top movers' },
];

// Grid geometry (px). Cards have a fixed height so rows never need measuring.
const CARD_H = 148;
const CARD_GAP = 12;
const MIN_CARD_W = 200;
const LIST_ROW_H = 48;
const LIST_GAP = 4;

const SORT_KEY = 'quantpulse_universe_sort_by';
const VIEW_KEY = 'quantpulse_universe_view';

function readPref(key, fallback, allowed) {
  try {
    const v = localStorage.getItem(key);
    return v && (!allowed || allowed.includes(v)) ? v : fallback;
  } catch {
    return fallback;
  }
}

function writePref(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage unavailable */
  }
}

/**
 * Stock universe browser.
 *
 * Virtualization: App's <main> is the scroll container, so the virtualizer uses that element
 * (found with `closest('main')`) as its scroll element and offsets rows by `scrollMargin`, the
 * distance from the top of <main>'s content to the top of the grid. The page header and toolbar
 * scroll away naturally and only the visible rows (plus overscan) are in the DOM.
 */
function UniverseGrid({
  title = 'S&P 500',
  stocks = [],
  loading = false,
  activeSymbol = '',
  onSelectStock,
  selectedSector = 'All',
  onSelectSector,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState(() => readPref(SORT_KEY, 'market_cap', SORT_OPTIONS.map((o) => o.value)));
  const [view, setView] = useState(() => readPref(VIEW_KEY, 'grid', ['grid', 'list']));

  useEffect(() => writePref(SORT_KEY, sortBy), [sortBy]);
  useEffect(() => writePref(VIEW_KEY, view), [view]);

  const sector = selectedSector || 'All';

  const filteredStocks = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const result = stocks.filter((stock) => {
      if (sector !== 'All' && !matchesSector(stock.sector, sector)) return false;
      if (q) {
        const sym = (stock.symbol || '').toLowerCase();
        const name = (stock.company_name || stock.name || '').toLowerCase();
        if (!sym.includes(q) && !name.includes(q)) return false;
      }
      return true;
    });

    result.sort((a, b) => {
      if (sortBy === 'market_cap') return (b.market_capitalization || 0) - (a.market_capitalization || 0);
      if (sortBy === 'symbol') return (a.symbol || '').localeCompare(b.symbol || '');
      if (sortBy === 'change') return (b.price_change_pct || 0) - (a.price_change_pct || 0);
      return 0;
    });
    return result;
  }, [stocks, searchQuery, sector, sortBy]);

  const availableSectors = useMemo(() => {
    const counts = computeSectorCounts(stocks || []);
    const list = [{ name: 'All', count: stocks.length }];
    GICS_SECTORS.forEach((sec) => {
      const count = counts[sec.name] || 0;
      if (count > 0) list.push({ name: sec.name, count });
    });
    return list;
  }, [stocks]);

  const handleSector = useCallback((value) => onSelectSector && onSelectSector(value), [onSelectSector]);
  useAssistantSurface('universe', {
    controls: {
      search: field(searchQuery, null, setSearchQuery),
      sort: field(sortBy, SORT_OPTIONS.map(o => o.value), setSortBy),
      sector: field(sector, availableSectors.map(s => s.name), handleSector),
      layout: field(view, ['grid', 'list'], setView),
    },
    read: () => loading ? 'The stock universe is loading.' :
      `${title} · ${filteredStocks.length} stocks. First displayed: ${filteredStocks.slice(0, 8).map(s => s.symbol).join(', ') || 'none'}.`,
  });

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    if (onSelectSector) onSelectSector('All');
  }, [onSelectSector]);

  /* ── Virtualization ──────────────────────────────────────────────────── */
  const pageRef = useRef(null);
  const listRef = useRef(null);
  const [scrollEl, setScrollEl] = useState(null);
  const [width, setWidth] = useState(0);
  const [scrollMargin, setScrollMargin] = useState(0);
  const showList = !loading && filteredStocks.length > 0;

  useLayoutEffect(() => {
    const node = listRef.current;
    const page = pageRef.current;
    if (!node || !page) return undefined;
    const main = node.closest('main') || document.scrollingElement || document.documentElement;
    setScrollEl(main);

    const measure = () => {
      setWidth(node.clientWidth);
      const offset = node.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
      setScrollMargin(Math.max(0, Math.round(offset)));
    };
    measure();

    // Page wrapper resizes whenever the header/toolbar wraps or the grid width changes.
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    ro.observe(page);
    return () => ro.disconnect();
  }, [showList, view]);

  const cols = view === 'list' ? 1 : Math.max(1, Math.floor((width + CARD_GAP) / (MIN_CARD_W + CARD_GAP)));
  const rowSize = view === 'list' ? LIST_ROW_H + LIST_GAP : CARD_H + CARD_GAP;
  const rowCount = Math.ceil(filteredStocks.length / cols);

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollEl,
    estimateSize: () => rowSize,
    overscan: 4,
    scrollMargin,
  });
  useAssistantSurface('universe.rows', {
    stocks: () => loading ? null : filteredStocks,
    revealStock: symbol => {
      const index = filteredStocks.findIndex(s => s.symbol === symbol);
      if (index >= 0) virtualizer.scrollToIndex(Math.floor(index / cols), { align: 'center' });
    },
  });

  useEffect(() => {
    virtualizer.measure();
  }, [virtualizer, rowSize, cols]);

  const virtualRows = virtualizer.getVirtualItems();
  const filtersActive = sector !== 'All' || searchQuery.trim() !== '';

  const description = loading
    ? 'Loading…'
    : filtersActive
      ? `${filteredStocks.length} of ${stocks.length} constituents`
      : `${stocks.length} constituents`;

  return (
    <div ref={pageRef} data-assistant-target="stocks" className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader title={title} description={description} />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search symbol or name"
            aria-label="Search stocks"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 pr-8 pl-8 text-[13px] [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <Hint label="Clear search">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-0.5 size-7 -translate-y-1/2"
              >
                <X />
              </Button>
            </Hint>
          )}
        </div>

        {availableSectors.length > 1 && (
          <Select value={sector} onValueChange={handleSector}>
            <SelectTrigger size="sm" aria-label="Sector" className="min-w-44">
              <SelectValue placeholder="Sector" />
            </SelectTrigger>
            <SelectContent>
              {availableSectors.map((sec) => (
                <SelectItem key={sec.name} value={sec.name}>
                  {sec.name === 'All' ? 'All sectors' : sec.name}
                  <span className="ml-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">{sec.count}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger size="sm" aria-label="Sort by" className="min-w-36">
            <span className="text-muted-foreground">Sort:</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <ToggleGroup type="single" value={view} onValueChange={setView} aria-label="View" className="ml-auto">
          <Hint label="Grid view">
            <ToggleGroupItem value="grid" aria-label="Grid view">
              <LayoutGrid />
            </ToggleGroupItem>
          </Hint>
          <Hint label="List view">
            <ToggleGroupItem value="list" aria-label="List view">
              <List />
            </ToggleGroupItem>
          </Hint>
        </ToggleGroup>
      </div>

      {/* Results */}
      {loading ? (
        view === 'list' ? (
          <SkeletonRows rows={12} />
        ) : (
          <SkeletonCards count={16} className="grid-cols-[repeat(auto-fill,minmax(200px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(200px,1fr))]" />
        )
      ) : filteredStocks.length === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={Search}
            title="No stocks match"
            description={sector !== 'All' ? `Nothing found in ${sector}.` : 'Try a different search.'}
            action={
              <Button variant="outline" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {view === 'list' && (
            <div className="flex h-8 items-center gap-3 px-3 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
              <span className="w-6 shrink-0" />
              <span className="w-16 shrink-0">Symbol</span>
              <span className="min-w-0 flex-1">Name</span>
              <span className="hidden w-44 shrink-0 lg:block">
                <Hint id="sector">Sector</Hint>
              </span>
              <span className="hidden w-20 shrink-0 text-right sm:block">
                <Hint id="market_cap">Mkt cap</Hint>
              </span>
              <span className="w-20 shrink-0 text-right">
                <Hint id="change_pct">Change</Hint>
              </span>
            </div>
          )}

          <div ref={listRef} className="relative h-(--total) w-full" style={{ '--total': `${virtualizer.getTotalSize()}px` }}>
            {virtualRows.map((row) => {
              const start = row.index * cols;
              const rowStocks = filteredStocks.slice(start, start + cols);
              return (
                <div
                  key={row.key}
                  className={
                    view === 'list'
                      ? 'absolute inset-x-0 top-0 h-(--h) translate-y-(--y)'
                      : 'absolute inset-x-0 top-0 grid h-(--h) translate-y-(--y) grid-cols-(--cols) gap-3'
                  }
                  style={{
                    '--y': `${row.start - virtualizer.options.scrollMargin}px`,
                    '--h': `${view === 'list' ? LIST_ROW_H : CARD_H}px`,
                    '--cols': `repeat(${cols}, minmax(0, 1fr))`,
                  }}
                >
                  {rowStocks.map((stock) => (
                    <StockSquareCard
                      key={stock.symbol}
                      stock={stock}
                      variant={view === 'list' ? 'row' : 'card'}
                      isSelected={stock.symbol === activeSymbol}
                      onClick={onSelectStock}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(UniverseGrid);
