import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, Layers, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Hint } from '@/components/shared/Hint';
import { EmptyState, PriceChange, SkeletonRows } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import { cn, toneClass } from '@/lib/utils';
import { formatCurrency, formatLargeNumber } from '@/utils/formatters';

const PAGE = 25;

const SORT_OPTIONS = [
  { value: 'drag', label: 'Largest drag' },
  { value: 'boost', label: 'Largest boost' },
  { value: 'losers_pct', label: 'Worst % change' },
  { value: 'gainers_pct', label: 'Best % change' },
  { value: 'weight', label: 'Index weight' },
  { value: 'market_cap', label: 'Market cap' },
  { value: 'symbol', label: 'Symbol (A–Z)' },
];

/**
 * Sortable column header. `keys` = [primary, alternate]; clicking an active column toggles to the alternate key
 * (e.g. best ↔ worst % change). Columns with a single key just select it.
 */
const ASCENDING_KEYS = new Set(['symbol', 'losers_pct', 'drag']);

function SortHead({ label, hint, keys, sortBy, onSort, numeric }) {
  const [primary, alt] = keys;
  const active = sortBy === primary || sortBy === alt;
  const next = sortBy === primary && alt ? alt : primary;
  const asc = ASCENDING_KEYS.has(sortBy);
  const Arrow = asc ? ArrowUp : ArrowDown;
  const button = (
    <button
      type="button"
      onClick={() => onSort(next)}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-sm uppercase outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50',
        numeric && 'flex-row-reverse',
        active && 'text-foreground'
      )}
    >
      <span className={cn(hint && 'underline decoration-muted-foreground/40 decoration-dotted underline-offset-[3px]')}>{label}</span>
      {active && <Arrow className="size-3" />}
    </button>
  );
  return (
    <TableHead numeric={numeric} aria-sort={active ? (asc ? 'ascending' : 'descending') : 'none'}>
      {hint ? (
        <Hint id={hint} asChild>
          {button}
        </Hint>
      ) : (
        button
      )}
    </TableHead>
  );
}

const ConstituentRow = memo(function ConstituentRow({ stock, onSelectStock }) {
  return (
    <TableRow data-assistant-target={'stock_' + stock.symbol} className="cursor-pointer" onClick={() => onSelectStock?.(stock.symbol)}>
      <TableCell>
        <div className="flex min-w-0 items-center gap-2.5">
          <StockLogo symbol={stock.symbol} name={stock.name} logoUrl={stock.logo_url} size="sm" />
          <div className="min-w-0">
            <div className="font-mono text-[12.5px] font-semibold">{stock.symbol}</div>
            <div className="max-w-56 truncate text-[11px] text-muted-foreground" title={stock.name}>
              {stock.name}
            </div>
          </div>
        </div>
      </TableCell>
      <TableCell className="text-muted-foreground">
        <span className="block max-w-40 truncate text-xs" title={stock.sector}>
          {stock.sector}
        </span>
      </TableCell>
      <TableCell numeric>{formatCurrency(stock.current_price)}</TableCell>
      <TableCell numeric>
        <PriceChange value={stock.price_change_pct} size="sm" showArrow={false} className="px-0" />
      </TableCell>
      <TableCell numeric>{stock.weight_pct != null ? `${stock.weight_pct.toFixed(3)}%` : '—'}</TableCell>
      <TableCell numeric className={toneClass(stock.contribution_pts)}>
        {stock.contribution_pts != null ? `${stock.contribution_pts >= 0 ? '+' : ''}${stock.contribution_pts.toFixed(3)}` : '—'}
      </TableCell>
      <TableCell numeric className="text-muted-foreground">
        {formatLargeNumber(stock.market_capitalization)}
      </TableCell>
      <TableCell className="w-10 pr-2">
        <Hint label={`Open ${stock.symbol}`} asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Open ${stock.symbol}`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStock?.(stock.symbol);
            }}
          >
            <ExternalLink />
          </Button>
        </Hint>
      </TableCell>
    </TableRow>
  );
});

/**
 * Constituents table with search, gainers/losers filter, sort, and progressive (infinite-scroll) rendering.
 * Memoised so live index ticks in the parent do not re-render it.
 */
function ConstituentsPanel({
  active,
  indexId,
  shortName,
  constituents,
  totalCount,
  loading,
  statusFilter,
  sectorFilter,
  sortBy,
  search,
  advancers,
  decliners,
  onStatusFilter,
  onSortBy,
  onSearch,
  onResetFilters,
  onSelectStock,
}) {
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);
  const total = constituents.length;

  // Page size resets to the first page whenever the filter key changes (derived, no effect needed).
  const filterKey = `${indexId}|${statusFilter}|${sectorFilter}|${sortBy}|${search}`;
  const [page, setPage] = useState({ key: filterKey, n: PAGE });
  const visible = page.key === filterKey ? page.n : PAGE;
  const setVisible = useCallback(
    (update) => setPage((p) => {
      const cur = p.key === filterKey ? p.n : PAGE;
      return { key: filterKey, n: typeof update === 'function' ? update(cur) : update };
    }),
    [filterKey]
  );

  // Scroll back to the top when filters change.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [filterKey]);

  // Load the next page when the sentinel scrolls into view.
  useEffect(() => {
    if (!active || loading || visible >= total) return undefined;
    const root = scrollRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel) return undefined;

    const loadMore = () => setVisible((prev) => Math.min(prev + PAGE, total));
    const check = () => {
      const r = sentinel.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      if (r.top <= rr.bottom + 300) loadMore();
    };
    const timer = setTimeout(check, 120);
    root.addEventListener('scroll', check, { passive: true });

    let observer = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && loadMore(), {
        root,
        rootMargin: '300px',
        threshold: 0.05,
      });
      observer.observe(sentinel);
    }
    return () => {
      clearTimeout(timer);
      root.removeEventListener('scroll', check);
      observer?.disconnect();
    };
  }, [active, loading, visible, total, setVisible]);

  const rows = useMemo(() => constituents.slice(0, visible), [constituents, visible]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={`Search ${shortName || 'index'} members`}
            aria-label="Search constituents"
            className="h-8 pl-8 text-[13px]"
          />
        </div>
        <ToggleGroup type="single" size="sm" value={statusFilter} onValueChange={onStatusFilter} aria-label="Filter by direction">
          <ToggleGroupItem value="all">
            All <span className="font-mono text-muted-foreground tabular-nums">{totalCount || '—'}</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="gainers">
            Gainers <span className="font-mono text-gain tabular-nums">{advancers || 0}</span>
          </ToggleGroupItem>
          <ToggleGroupItem value="losers">
            Losers <span className="font-mono text-loss tabular-nums">{decliners || 0}</span>
          </ToggleGroupItem>
        </ToggleGroup>
        <Select value={sortBy} onValueChange={onSortBy}>
          <SelectTrigger size="sm" className="w-44" aria-label="Sort constituents">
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
      </div>

      {loading ? (
        <SkeletonRows rows={10} className="p-3" />
      ) : total === 0 ? (
        <EmptyState
          icon={Layers}
          title="No constituents match your filter"
          action={
            <Button variant="outline" size="sm" onClick={onResetFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <>
          <div ref={scrollRef} className="max-h-[70vh] overflow-auto">
            <Table containerClassName="overflow-visible">
              <TableHeader sticky>
                <TableRow className="hover:bg-transparent">
                  <SortHead label="Company" keys={['symbol']} sortBy={sortBy} onSort={onSortBy} />
                  <TableHead>
                    <Hint id="sector">Sector</Hint>
                  </TableHead>
                  <TableHead numeric>Price</TableHead>
                  <SortHead label="Chg" hint="change_pct" keys={['gainers_pct', 'losers_pct']} sortBy={sortBy} onSort={onSortBy} numeric />
                  <SortHead label="Weight" hint="weight" keys={['weight']} sortBy={sortBy} onSort={onSortBy} numeric />
                  <SortHead label="Pts" hint="contribution_pts" keys={['boost', 'drag']} sortBy={sortBy} onSort={onSortBy} numeric />
                  <SortHead label="Mkt cap" hint="market_cap" keys={['market_cap']} sortBy={sortBy} onSort={onSortBy} numeric />
                  <TableHead className="w-10" aria-label="Actions" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((stock) => (
                  <ConstituentRow key={stock.symbol} stock={stock} onSelectStock={onSelectStock} />
                ))}
              </TableBody>
            </Table>
            <div ref={sentinelRef} className="h-px" aria-hidden="true" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
            <span className="font-mono tabular-nums">
              {rows.length} of {total}
            </span>
            {visible < total && (
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="xs" onClick={() => setVisible((p) => Math.min(p + PAGE, total))}>
                  <ChevronDown />
                  Load {Math.min(PAGE, total - visible)} more
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setVisible(total)}>
                  Show all
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

export default memo(ConstituentsPanel);
