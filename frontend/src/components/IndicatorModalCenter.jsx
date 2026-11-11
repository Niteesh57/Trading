import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, RotateCcw, Search, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, ScrollArea, Switch } from '@/components/ui/misc';
import { EmptyState, Hint, InfoHint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { INDICATORS_REGISTRY } from '../data/indicatorsRegistry';
import { calculateIndicator } from '../utils/indicatorsEngine';
import { isIndicatorActive, getActiveCount } from '../hooks/useIndicatorSettings';
import { getBuiltinStrategyTemplates, getStrategyPresets } from '../services/api';
import { TRADINGVIEW_BUILTIN_STRATEGIES, TRADINGVIEW_PATTERNS } from './chart/indicatorLibraryData';

// eslint-disable-next-line react/only-export-components
export { TRADINGVIEW_BUILTIN_STRATEGIES, TRADINGVIEW_PATTERNS };

const LIBRARY_TABS = [
  { id: 'Indicators', label: 'All indicators' },
  { id: 'Strategies', label: 'Strategies' },
  { id: 'Patterns', label: 'Patterns' },
  { id: 'Profiles', label: 'Volume profiles' },
  { id: 'Options', label: 'Volatility' },
];

const CATEGORY_PREFIX = 'cat:';
const CATEGORIES = [...new Set(INDICATORS_REGISTRY.map((ind) => ind.category).filter(Boolean))].sort();
const SORTED_REGISTRY = [...INDICATORS_REGISTRY].sort((a, b) => a.name.localeCompare(b.name));
const EMPTY = {};

const SEARCH_PLACEHOLDER = {
  Strategies: 'Search strategies',
  Patterns: 'Search patterns',
};

function matchesTab(ind, tab) {
  const id = ind.id?.toLowerCase() || '';
  if (tab.startsWith(CATEGORY_PREFIX)) return ind.category === tab.slice(CATEGORY_PREFIX.length);
  switch (tab) {
    case 'Profiles':
      return ind.category === 'Volume & Flow' || ind.category === 'Breadth' || id.includes('volume') || id.includes('profile') || id.includes('vwap');
    case 'Options':
      return ind.category === 'Volatility' || id.includes('volatility') || id.includes('greeks') || id.includes('atr') || id.includes('bollinger');
    default:
      return true;
  }
}

function signalVariant(signal) {
  if (signal === 'bullish') return 'gain';
  if (signal === 'bearish') return 'loss';
  return 'outline';
}

/* ── Rows ──────────────────────────────────────────────────────────────── */
// Controls inside a clickable row must not also trigger the row's toggle.
const stop = (e) => e.stopPropagation();

const rowClass =
  'group flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50';

const IndicatorRow = memo(function IndicatorRow({ ind, isActive, onToggle, calc }) {
  const toggle = () => onToggle?.(ind.id);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      }}
      className={cn(rowClass, isActive && 'bg-muted')}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn('truncate text-[13px]', isActive ? 'font-semibold' : 'font-medium')}>{ind.name}</span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{ind.shortName}</span>
        </div>
        {ind.description && (
          <span className="truncate text-[12px] text-muted-foreground" title={ind.description}>
            {ind.description}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2" onClick={stop} onKeyDown={stop}>
        {calc?.value && calc.value !== '—' && (
          <Hint id="indicator_preview">
            <Badge variant={signalVariant(calc.signal)} className="max-w-28 truncate font-mono tabular-nums">
              {calc.value}
            </Badge>
          </Hint>
        )}
        {ind.description && <InfoHint body={ind.description} label={ind.name} />}
        <Switch checked={isActive} onCheckedChange={toggle} aria-label={`Show ${ind.name}`} />
      </div>
    </div>
  );
});

const StrategyRow = memo(function StrategyRow({ strat, isActive, onApply }) {
  const indicatorNames = useMemo(
    () => (strat.indicators || []).map((ind) => (typeof ind === 'string' ? ind : ind.name || ind.id)),
    [strat.indicators]
  );
  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-lg border p-3 transition-colors hover:bg-accent/60',
        isActive && 'border-foreground/40 bg-muted'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-semibold">{strat.name}</span>
          <Badge variant="outline">{strat.author || 'Strategy'}</Badge>
          {strat.timeframe && (
            <Badge variant="outline" className="font-mono">
              {strat.timeframe}
            </Badge>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {strat.winRate && (
            <Hint id="strategy_win_rate">
              <Badge variant="gain" className="font-mono tabular-nums">
                {strat.winRate} win
              </Badge>
            </Hint>
          )}
          <Button variant={isActive ? 'secondary' : 'outline'} size="xs" onClick={() => onApply(strat)}>
            {isActive ? (
              <>
                <Check />
                Active
              </>
            ) : (
              'Apply'
            )}
          </Button>
        </div>
      </div>
      {strat.description && <p className="line-clamp-2 text-[12px] text-muted-foreground">{strat.description}</p>}
      {indicatorNames.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {indicatorNames.map((name, i) => (
            <Badge key={`${name}-${i}`} variant="secondary" className="font-normal">
              {String(name).replace(/_/g, ' ')}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
});

const PatternRow = memo(function PatternRow({ pat, candles, isActive, onToggle }) {
  const detection = useMemo(() => {
    try {
      return pat.detect(candles);
    } catch {
      return { detected: false, status: 'Active', signal: 'neutral' };
    }
  }, [pat, candles]);
  const toggle = () => onToggle?.(pat.id);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      }}
      className={cn(rowClass, isActive && 'bg-muted')}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn('truncate text-[13px]', isActive ? 'font-semibold' : 'font-medium')}>{pat.name}</span>
          <Badge variant="outline" className="shrink-0">
            {pat.category}
          </Badge>
        </div>
        <span className="truncate text-[12px] text-muted-foreground" title={pat.description}>
          {pat.description}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2" onClick={stop} onKeyDown={stop}>
        <Hint id="pattern_status">
          <Badge variant={signalVariant(detection.signal)}>{detection.status}</Badge>
        </Hint>
        {pat.reliability && (
          <InfoHint body={`${pat.description} Reliability: ${pat.reliability}.`} label={pat.name} />
        )}
        <Switch checked={isActive} onCheckedChange={toggle} aria-label={`Show ${pat.name}`} />
      </div>
    </div>
  );
});

function NavButton({ active, onClick, children, count }) {
  return (
    <button
      type="button"
      data-active={active}
      onClick={onClick}
      className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[active=true]:bg-accent data-[active=true]:font-medium data-[active=true]:text-foreground"
    >
      <span className="truncate">{children}</span>
      {count != null && <span className="font-mono text-[11px] tabular-nums">{count}</span>}
    </button>
  );
}

/* ── Modal ─────────────────────────────────────────────────────────────── */
export default function IndicatorModalCenter({
  isOpen = false,
  onClose,
  activeIndicators = {},
  onToggleIndicator,
  onResetIndicators,
  onApplyPreset,
  candles = [],
  symbol = 'NVDA',
  onNavigateView,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState('Indicators');
  const [builtinBlueprints, setBuiltinBlueprints] = useState([]);
  const [customPresets, setCustomPresets] = useState([]);
  const query = useDeferredValue(searchQuery).toLowerCase().trim();

  // Load backend templates & custom presets when the modal opens.
  useEffect(() => {
    if (!isOpen) return undefined;
    let mounted = true;
    Promise.all([getBuiltinStrategyTemplates().catch(() => []), getStrategyPresets().catch(() => [])])
      .then(([tpls, custom]) => {
        if (!mounted) return;
        setBuiltinBlueprints((tpls || []).map((t) => ({ ...t, author: 'Advanced Formula', type: 'blueprint' })));
        setCustomPresets((custom || []).map((c) => ({ ...c, author: 'My strategy', type: 'custom' })));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  const activeCount = useMemo(() => getActiveCount(activeIndicators), [activeIndicators]);

  const allStrategies = useMemo(
    () => [...customPresets, ...builtinBlueprints, ...TRADINGVIEW_BUILTIN_STRATEGIES],
    [customPresets, builtinBlueprints]
  );

  const isStrategyActive = useCallback(
    (strat) => {
      if (!strat?.indicators?.length) return false;
      return strat.indicators.every((ind) => isIndicatorActive(typeof ind === 'string' ? ind : ind.id || ind.key, activeIndicators));
    },
    [activeIndicators]
  );

  const categoryCounts = useMemo(() => {
    const counts = {};
    for (const ind of INDICATORS_REGISTRY) counts[ind.category] = (counts[ind.category] || 0) + 1;
    return counts;
  }, []);

  // Search spans every indicator; without a query the selected tab/category filters.
  const filteredIndicators = useMemo(() => {
    if (query) {
      return SORTED_REGISTRY.filter(
        (ind) =>
          ind.name.toLowerCase().includes(query) ||
          ind.shortName?.toLowerCase().includes(query) ||
          ind.tvCode?.toLowerCase().includes(query) ||
          ind.category?.toLowerCase().includes(query) ||
          ind.description?.toLowerCase().includes(query)
      );
    }
    return SORTED_REGISTRY.filter((ind) => matchesTab(ind, selectedTab));
  }, [query, selectedTab]);

  const filteredStrategies = useMemo(() => {
    if (!query) return allStrategies;
    return allStrategies.filter((s) => {
      if (s.name?.toLowerCase().includes(query)) return true;
      if (s.description?.toLowerCase().includes(query)) return true;
      if (s.author?.toLowerCase().includes(query)) return true;
      return (s.indicators || []).some((ind) => String(typeof ind === 'string' ? ind : ind.name || ind.id).toLowerCase().includes(query));
    });
  }, [allStrategies, query]);

  const filteredPatterns = useMemo(() => {
    if (!query) return TRADINGVIEW_PATTERNS;
    return TRADINGVIEW_PATTERNS.filter(
      (p) => p.name.toLowerCase().includes(query) || p.category.toLowerCase().includes(query) || p.description.toLowerCase().includes(query)
    );
  }, [query]);

  // Previews are computed lazily for visible rows only and cached per candle sample.
  const sample = useMemo(() => (candles?.length > 60 ? candles.slice(-60) : candles), [candles]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a fresh cache per candle sample
  const previewCache = useMemo(() => new Map(), [sample]);
  const isIndicatorList = selectedTab !== 'Strategies' && selectedTab !== 'Patterns';
  const previews = useMemo(() => {
    if (!isOpen || !isIndicatorList || !sample?.length) return EMPTY;
    const out = {};
    for (const ind of filteredIndicators) {
      if (!previewCache.has(ind.id)) {
        let res;
        try {
          res = calculateIndicator(ind.id, sample, { summaryOnly: true });
        } catch {
          res = { value: '—', status: 'Active', signal: 'neutral' };
        }
        previewCache.set(ind.id, res);
      }
      out[ind.id] = previewCache.get(ind.id);
    }
    return out;
  }, [isOpen, isIndicatorList, sample, filteredIndicators, previewCache]);

  const handleApplyStrategy = useCallback((strat) => onApplyPreset?.(strat), [onApplyPreset]);

  const selectTab = (id) => {
    setSelectedTab(id);
    setSearchQuery('');
  };

  const emptyTitle = query ? `No results for “${searchQuery.trim()}”` : 'Nothing here yet';

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent className="flex h-[85dvh] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:h-[80dvh]">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b px-5 pt-4 pb-3">
          <div className="flex items-center gap-2 pr-8">
            <DialogTitle>Indicators</DialogTitle>
            <Badge variant="outline" className="font-mono">
              {symbol}
            </Badge>
            {activeCount > 0 && <Badge variant="secondary" className="tabular-nums">{activeCount} active</Badge>}
            <DialogDescription className="sr-only">Add indicators, strategies and patterns to the chart.</DialogDescription>
            {activeCount > 0 && onResetIndicators && (
              <Button variant="ghost" size="xs" onClick={onResetIndicators} className="ml-auto">
                <RotateCcw />
                Reset
              </Button>
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={SEARCH_PLACEHOLDER[selectedTab] || 'Search indicators, e.g. RSI, MACD, Bollinger'}
              className="pr-9 pl-9"
              aria-label="Search"
            />
            {searchQuery && (
              <Hint label="Clear search">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                >
                  <X />
                </Button>
              </Hint>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex min-h-0 flex-1">
          <nav className="hidden w-52 shrink-0 border-r sm:block">
            <ScrollArea className="h-full">
              <div className="flex flex-col gap-0.5 p-2">
                {LIBRARY_TABS.map((tab) => (
                  <NavButton
                    key={tab.id}
                    active={selectedTab === tab.id}
                    onClick={() => selectTab(tab.id)}
                    count={
                      tab.id === 'Strategies'
                        ? allStrategies.length
                        : tab.id === 'Patterns'
                          ? TRADINGVIEW_PATTERNS.length
                          : tab.id === 'Indicators'
                            ? INDICATORS_REGISTRY.length
                            : null
                    }
                  >
                    {tab.label}
                  </NavButton>
                ))}
                <div className="mt-3 mb-1 px-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Categories
                </div>
                {CATEGORIES.map((cat) => (
                  <NavButton
                    key={cat}
                    active={selectedTab === CATEGORY_PREFIX + cat}
                    onClick={() => selectTab(CATEGORY_PREFIX + cat)}
                    count={categoryCounts[cat]}
                  >
                    {cat}
                  </NavButton>
                ))}
              </div>
            </ScrollArea>
          </nav>

          <div className="flex min-w-0 flex-1 flex-col">
            {/* Compact tab strip on small screens */}
            <div className="flex gap-1 overflow-x-auto border-b px-3 py-2 sm:hidden">
              {LIBRARY_TABS.map((tab) => (
                <Button
                  key={tab.id}
                  size="xs"
                  variant={selectedTab === tab.id ? 'secondary' : 'ghost'}
                  onClick={() => selectTab(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-1 p-3">
                {selectedTab === 'Strategies' && (
                  <>
                    {onNavigateView && (
                      <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2">
                        <span className="text-[12px] text-muted-foreground">Build and save your own presets in Strategy Studio.</span>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            onClose?.();
                            onNavigateView('strategies');
                          }}
                        >
                          Open Studio
                          <ExternalLink />
                        </Button>
                      </div>
                    )}
                    {filteredStrategies.length === 0 ? (
                      <EmptyState title={emptyTitle} />
                    ) : (
                      <div className="flex flex-col gap-2">
                        {filteredStrategies.map((strat) => (
                          <StrategyRow key={strat.id} strat={strat} isActive={isStrategyActive(strat)} onApply={handleApplyStrategy} />
                        ))}
                      </div>
                    )}
                  </>
                )}

                {selectedTab === 'Patterns' &&
                  (filteredPatterns.length === 0 ? (
                    <EmptyState title={emptyTitle} />
                  ) : (
                    filteredPatterns.map((pat) => (
                      <PatternRow
                        key={pat.id}
                        pat={pat}
                        candles={candles}
                        isActive={isIndicatorActive(pat.id, activeIndicators)}
                        onToggle={onToggleIndicator}
                      />
                    ))
                  ))}

                {isIndicatorList &&
                  (filteredIndicators.length === 0 ? (
                    <EmptyState title={emptyTitle} />
                  ) : (
                    filteredIndicators.map((ind) => (
                      <IndicatorRow
                        key={ind.id}
                        ind={ind}
                        isActive={isIndicatorActive(ind.id, activeIndicators)}
                        onToggle={onToggleIndicator}
                        calc={previews[ind.id]}
                      />
                    ))
                  ))}
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
          <span className="text-[12px] text-muted-foreground">
            <span className="font-mono font-medium text-foreground tabular-nums">{activeCount}</span> active on{' '}
            <span className="font-medium text-foreground">{symbol}</span>
          </span>
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
