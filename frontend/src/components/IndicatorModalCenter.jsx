import { memo, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Minus, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, ScrollArea } from '@/components/ui/misc';
import { EmptyState, Hint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { INDICATORS, defaultParams } from '@/lib/indicators';
import * as strategyLib from '@/lib/strategies';
import { planAddition, indicatorBlockReason, isLibraryId, resolveLibraryId, resolveStrategy, restrictionItems, describeCombo } from '@/lib/chartState';
import { INDICATORS_REGISTRY } from '../indicators/registry';
import { HIDDEN_INDICATORS } from '@/lib/indicators';
import { getStrategyPresets } from '../services/api';
import { useChartCommands } from '../hooks/useChartControls';
import { TRADINGVIEW_PATTERNS } from './chart/indicatorLibraryData';

const { STRATEGIES, describeStrategy, strategySupports, presetToStrategy } = strategyLib;

const LIBRARY_TABS = [
  { id: 'Indicators', label: 'All indicators' },
  { id: 'Strategies', label: 'Strategies' },
  { id: 'Patterns', label: 'Candlestick patterns' },
];
const CATEGORY_PREFIX = 'cat:';
// Volume is a switch on the toolbar, not an instance; ids replaced by the library are not listed twice.
const SKIP_LEGACY = new Set(['Volume', 'Net%1Volume', 'Volume_24h']);

function buildRows() {
  const rows = INDICATORS.map((def) => ({
    key: def.id,
    id: def.id,
    verified: true,
    name: def.name,
    shortName: def.shortName,
    category: def.category,
    description: def.description,
    formula: def.formula,
    needsVolume: Boolean(def.requiresVolume),
  }));
  for (const ind of INDICATORS_REGISTRY) {
    if (SKIP_LEGACY.has(ind.id) || HIDDEN_INDICATORS[ind.id] || resolveLibraryId(ind.id)) continue;
    rows.push({
      key: `legacy:${ind.id}`,
      id: ind.id,
      verified: false,
      name: ind.name,
      shortName: ind.shortName,
      category: ind.category || 'Other',
      description: ind.description,
      formula: null,
      needsVolume: false,
    });
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

const ROWS = buildRows();
const CATEGORIES = [...new Set(ROWS.map((r) => r.category).filter(Boolean))].sort();

const rowClass = 'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors hover:bg-accent';

function signalVariant(signal) {
  if (signal === 'bullish') return 'gain';
  if (signal === 'bearish') return 'loss';
  return 'outline';
}

/* ── Rows ──────────────────────────────────────────────────────────────── */
const IndicatorRow = memo(function IndicatorRow({ row, count, blockedReason, onAdd, onRemoveOne }) {
  const blocked = Boolean(blockedReason);
  const addButton = (
    <Button variant="outline" size="xs" disabled={blocked} onClick={() => onAdd(row.id)} aria-label={`Add ${row.name}`}>
      <Plus />
      Add
    </Button>
  );
  return (
    <div className={cn(rowClass, count > 0 && 'bg-muted/60')}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className={cn('truncate text-[13px]', count > 0 ? 'font-semibold' : 'font-medium')}>{row.name}</span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{row.shortName}</span>
          <Hint id={row.verified ? 'indicator_verified' : 'indicator_beta'} asChild>
            <Badge variant={row.verified ? 'gain' : 'warn'}>{row.verified ? 'Verified' : 'Beta'}</Badge>
          </Hint>
          {count > 0 && <Badge variant="secondary" className="font-mono tabular-nums">×{count}</Badge>}
        </div>
        {row.description && (
          <span className="line-clamp-2 text-[12px] text-muted-foreground" title={row.description}>
            {row.description}
          </span>
        )}
        {row.formula && (
          <span className="truncate font-mono text-[11px] text-muted-foreground/80" title={row.formula}>
            {row.formula}
          </span>
        )}
        {blocked && <span className="text-[12px] text-info">{blockedReason}</span>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {count > 0 && (
          <Hint label="Remove the last one added" asChild>
            <Button variant="ghost" size="icon-xs" onClick={() => onRemoveOne(row.id)} aria-label={`Remove ${row.name}`}>
              <Minus />
            </Button>
          </Hint>
        )}
        {blocked ? (
          <Hint id="indicator_blocked" body={blockedReason} asChild>
            <span className="inline-flex cursor-not-allowed">{addButton}</span>
          </Hint>
        ) : (
          addButton
        )}
      </div>
    </div>
  );
});

const StrategyRow = memo(function StrategyRow({ strat, isActive, blockedReason, switchNote, onApply, onRemove }) {
  const text = useMemo(() => {
    try {
      return describeStrategy(strat);
    } catch {
      return null;
    }
  }, [strat]);
  const note = strategySupports(strat)?.note;
  const noRules = !strat.entry || !strat.exit;
  const apply = (
    <Button variant={isActive ? 'secondary' : 'outline'} size="xs" disabled={Boolean(blockedReason) || isActive} onClick={() => onApply(strat)}>
      {isActive ? (
        <>
          <Check />
          Active
        </>
      ) : (
        'Apply'
      )}
    </Button>
  );
  return (
    <div className={cn('flex flex-col gap-2 rounded-lg border p-3 transition-colors', isActive && 'border-foreground/40 bg-muted')}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-semibold">{strat.name}</span>
          {strat.category && <Badge variant="outline">{strat.category}</Badge>}
          <Badge variant="outline">{strat.author || 'Strategy'}</Badge>
          {noRules && <Badge variant="warn">Indicators only</Badge>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {isActive && (
            <Hint id="strategy_badge_remove" asChild>
              <Button variant="outline" size="xs" onClick={onRemove}>
                <Trash2 />
                Remove
              </Button>
            </Hint>
          )}
          {blockedReason ? (
            <Hint label={blockedReason} asChild>
              <span className="inline-flex cursor-not-allowed">{apply}</span>
            </Hint>
          ) : (
            apply
          )}
        </div>
      </div>
      {strat.description && <p className="text-[12px] text-muted-foreground">{strat.description}</p>}
      {text && !noRules && (
        <div className="flex flex-col gap-0.5 rounded-md bg-muted/50 p-2 text-[12px]">
          <p>
            <span className="font-semibold">Buy when </span>
            {text.entryText}
          </p>
          <p>
            <span className="font-semibold">Sell when </span>
            {text.exitText}
          </p>
          {text.indicatorLines?.length > 0 && (
            <p className="font-mono text-[11px] text-muted-foreground">{text.indicatorLines.join(' · ')}</p>
          )}
        </div>
      )}
      {note && <p className="text-[12px] text-info">{note}</p>}
      {blockedReason && <p className="text-[12px] text-warn">Cannot be applied: {blockedReason}</p>}
      {!blockedReason && switchNote && !isActive && <p className="text-[12px] text-muted-foreground">{switchNote}</p>}
    </div>
  );
});

const PatternRow = memo(function PatternRow({ pat, candles }) {
  const detection = useMemo(() => {
    try {
      return pat.detect(candles);
    } catch {
      return { detected: false, status: 'Unavailable', signal: 'neutral' };
    }
  }, [pat, candles]);
  return (
    <div className={rowClass}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] font-medium">{pat.name}</span>
          <Badge variant="outline" className="shrink-0">
            {pat.category}
          </Badge>
        </div>
        <span className="text-[12px] text-muted-foreground">{pat.description}</span>
      </div>
      <Hint id="pattern_status" asChild>
        <Badge variant={signalVariant(detection.signal)}>{detection.detected ? detection.status : 'Not on the latest candles'}</Badge>
      </Hint>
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
/**
 * Indicator and strategy library.
 *  chart: settings object from useIndicatorSettings()
 *  period / interval / onChangeTimeframe: the chart being edited (indicators that do not work on the current
 *    timeframe are listed but disabled; applying a strategy switches the timeframe when needed)
 */
export default function IndicatorModalCenter({
  isOpen = false,
  onClose,
  chart,
  period = '6mo',
  interval = '1d',
  onChangeTimeframe,
  initialTab = 'Indicators',
  candles = [],
  symbol = 'NVDA',
  onNavigateView,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState(initialTab);
  const [userStrategies, setUserStrategies] = useState([]);
  const query = useDeferredValue(searchQuery).toLowerCase().trim();
  const { instances, strategy, actions } = chart;
  const commands = useChartCommands({ chart, period, interval, onChangeTimeframe });

  useEffect(() => {
    if (isOpen) setSelectedTab(initialTab || 'Indicators');
  }, [isOpen, initialTab]);

  // Saved presets from the strategy builder.
  useEffect(() => {
    if (!isOpen || typeof presetToStrategy !== 'function') return undefined;
    let mounted = true;
    getStrategyPresets()
      .then((list) => {
        if (!mounted) return;
        const converted = [];
        for (const preset of list || []) {
          try {
            converted.push(presetToStrategy(preset));
          } catch {
            // skip presets that cannot be converted
          }
        }
        setUserStrategies(converted);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [isOpen]);

  const combo = useMemo(() => ({ period, interval }), [period, interval]);
  const counts = useMemo(() => {
    const map = new Map();
    for (const i of instances) map.set(i.id, (map.get(i.id) || 0) + 1);
    return map;
  }, [instances]);

  const categoryCounts = useMemo(() => {
    const out = {};
    for (const r of ROWS) out[r.category] = (out[r.category] || 0) + 1;
    return out;
  }, []);

  const filteredRows = useMemo(() => {
    if (query) {
      return ROWS.filter(
        (r) =>
          r.name.toLowerCase().includes(query) ||
          r.shortName?.toLowerCase().includes(query) ||
          r.category?.toLowerCase().includes(query) ||
          r.description?.toLowerCase().includes(query)
      );
    }
    if (selectedTab.startsWith(CATEGORY_PREFIX)) return ROWS.filter((r) => r.category === selectedTab.slice(CATEGORY_PREFIX.length));
    return ROWS;
  }, [query, selectedTab]);

  const allStrategies = useMemo(() => [...STRATEGIES, ...userStrategies], [userStrategies]);
  const filteredStrategies = useMemo(() => {
    if (!query) return allStrategies;
    return allStrategies.filter(
      (s) => s.name?.toLowerCase().includes(query) || s.description?.toLowerCase().includes(query) || s.category?.toLowerCase().includes(query)
    );
  }, [allStrategies, query]);

  const filteredPatterns = useMemo(() => {
    if (!query) return TRADINGVIEW_PATTERNS;
    return TRADINGVIEW_PATTERNS.filter((p) => p.name.toLowerCase().includes(query) || p.description.toLowerCase().includes(query));
  }, [query]);

  // Strategy compatibility: what would applying it do to the timeframe?
  const activeStrategyId = resolveStrategy(strategy)?.id ?? null;
  const manualItems = useMemo(() => restrictionItems(instances.filter((i) => !i.fromStrategy), null), [instances]);
  const strategyPlans = useMemo(() => {
    const map = new Map();
    for (const s of allStrategies) {
      const plan = planAddition(manualItems, [{ id: s.id, name: s.name, supports: strategySupports(s) }], combo);
      map.set(s.id, plan);
    }
    return map;
  }, [allStrategies, manualItems, combo]);

  const handleAdd = useCallback(
    (id) => {
      commands.addIndicator(id, isLibraryId(id) ? defaultParams(id) : undefined);
    },
    [commands]
  );

  const handleRemoveOne = useCallback(
    (id) => {
      for (let i = instances.length - 1; i >= 0; i--) {
        if (instances[i].id === id) {
          actions.removeIndicator(instances[i].uid);
          return;
        }
      }
    },
    [instances, actions]
  );

  const handleApplyStrategy = useCallback(
    (strat) => {
      const ref = STRATEGIES.some((s) => s.id === strat.id) ? { strategyId: strat.id } : { strategyDef: strat };
      commands.applyStrategy(ref);
    },
    [commands]
  );

  const selectTab = (id) => {
    setSelectedTab(id);
    setSearchQuery('');
  };

  const isStrategiesTab = selectedTab === 'Strategies';
  const isPatternsTab = selectedTab === 'Patterns';
  const emptyTitle = query ? `No results for “${searchQuery.trim()}”` : 'Nothing here yet';
  const strategyName = resolveStrategy(strategy)?.name;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent data-assistant-overlay="Indicators and strategies" className="flex h-[85dvh] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:h-[80dvh]">
        <div className="flex flex-col gap-3 border-b px-5 pt-4 pb-3">
          <div className="flex flex-wrap items-center gap-2 pr-8">
            <DialogTitle>Indicators &amp; strategies</DialogTitle>
            <Badge variant="outline" className="font-mono">
              {symbol}
            </Badge>
            <Badge variant="outline" className="font-mono">
              {describeCombo(combo)}
            </Badge>
            <DialogDescription className="sr-only">Add indicators and strategies to the chart.</DialogDescription>
            {(instances.length > 0 || strategy) && (
              <Hint id="strategy_reset_all" asChild>
                <Button variant="ghost" size="xs" onClick={commands.resetAll} className="ml-auto">
                  <RotateCcw />
                  Reset all
                </Button>
              </Hint>
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isStrategiesTab ? 'Search strategies' : isPatternsTab ? 'Search patterns' : 'Search indicators, e.g. RSI, MACD, Bollinger'}
              className="pr-9 pl-9"
              aria-label="Search"
            />
            {searchQuery && (
              <Hint label="Clear search" asChild>
                <Button variant="ghost" size="icon-xs" onClick={() => setSearchQuery('')} aria-label="Clear search" className="absolute top-1/2 right-1 -translate-y-1/2">
                  <X />
                </Button>
              </Hint>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          <nav className="hidden w-52 shrink-0 border-r sm:block">
            <ScrollArea className="h-full">
              <div className="flex flex-col gap-0.5 p-2">
                {LIBRARY_TABS.map((tab) => (
                  <NavButton
                    key={tab.id}
                    active={selectedTab === tab.id}
                    onClick={() => selectTab(tab.id)}
                    count={tab.id === 'Strategies' ? allStrategies.length : tab.id === 'Patterns' ? TRADINGVIEW_PATTERNS.length : ROWS.length}
                  >
                    {tab.label}
                  </NavButton>
                ))}
                <div className="mt-3 mb-1 px-2.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Categories</div>
                {CATEGORIES.map((cat) => (
                  <NavButton key={cat} active={selectedTab === CATEGORY_PREFIX + cat} onClick={() => selectTab(CATEGORY_PREFIX + cat)} count={categoryCounts[cat]}>
                    {cat}
                  </NavButton>
                ))}
              </div>
            </ScrollArea>
          </nav>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex gap-1 overflow-x-auto border-b px-3 py-2 sm:hidden">
              {LIBRARY_TABS.map((tab) => (
                <Button key={tab.id} size="xs" variant={selectedTab === tab.id ? 'secondary' : 'ghost'} onClick={() => selectTab(tab.id)}>
                  {tab.label}
                </Button>
              ))}
            </div>

            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-1 p-3">
                {isStrategiesTab && (
                  <>
                    {strategyName && (
                      <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2">
                        <span className="text-[12px]">
                          Active strategy: <span className="font-semibold">{strategyName}</span>
                        </span>
                        <Hint id="strategy_badge_remove" asChild>
                          <Button variant="outline" size="xs" onClick={commands.removeStrategy}>
                            <Trash2 />
                            Remove
                          </Button>
                        </Hint>
                      </div>
                    )}
                    {onNavigateView && (
                      <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2">
                        <span className="text-[12px] text-muted-foreground">Build and save your own strategies in Strategy Studio.</span>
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
                        {filteredStrategies.map((s) => {
                          const plan = strategyPlans.get(s.id);
                          return (
                            <StrategyRow
                              key={s.id}
                              strat={s}
                              isActive={activeStrategyId === s.id}
                              blockedReason={plan && !plan.ok ? plan.reason : ''}
                              switchNote={plan?.ok && plan.changed ? `Applying switches the chart to ${describeCombo(plan.combo)}.` : ''}
                              onApply={handleApplyStrategy}
                              onRemove={commands.removeStrategy}
                            />
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {isPatternsTab &&
                  (filteredPatterns.length === 0 ? (
                    <EmptyState title={emptyTitle} />
                  ) : (
                    filteredPatterns.map((pat) => <PatternRow key={pat.id} pat={pat} candles={candles} />)
                  ))}

                {!isStrategiesTab &&
                  !isPatternsTab &&
                  (filteredRows.length === 0 ? (
                    <EmptyState title={emptyTitle} />
                  ) : (
                    filteredRows.map((row) => (
                      <IndicatorRow
                        key={row.key}
                        row={row}
                        count={counts.get(row.id) || 0}
                        blockedReason={row.verified ? indicatorBlockReason(row.id, instances, strategy, combo) || '' : ''}
                        onAdd={handleAdd}
                        onRemoveOne={handleRemoveOne}
                      />
                    ))
                  ))}
              </div>
            </ScrollArea>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
          <span className="text-[12px] text-muted-foreground">
            <span className="font-mono font-medium text-foreground tabular-nums">{instances.length}</span> on <span className="font-medium text-foreground">{symbol}</span>
            {strategyName ? ` · ${strategyName}` : ''}
          </span>
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
