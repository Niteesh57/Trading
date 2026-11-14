import { useState } from 'react';
import { GitCompare, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Hint } from '@/components/shared';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { SERIES_DOT_CLASSES } from './chartSeries';
import { MAX_PEERS } from './compareSeries';
import { BENCHMARK_GROUPS, benchmarkName, isKnownBenchmark } from './benchmarks';
import TickerPicker from './TickerPicker';

const CUSTOM = '__custom__';

/**
 * Compare popover: search and add up to 4 symbols (overlaid as % return), pick a benchmark (curated list or any
 * searched ticker) and switch the relative-strength pane on. State lives in useChartCompare().
 */
export default function CompareControl({
  symbol,
  peers,
  benchmark,
  showBenchmark,
  showRelativeStrength,
  loading = false,
  error = null,
  onAddPeer,
  onRemovePeer,
  onBenchmarkChange,
  onToggleBenchmark,
  onToggleRelativeStrength,
  onClear,
}) {
  const [customOpen, setCustomOpen] = useState(false);
  const [problem, setProblem] = useState(null);
  const active = peers.length > 0 || showBenchmark || showRelativeStrength;
  const known = isKnownBenchmark(benchmark);

  const addPeer = (sym) => {
    if (sym === symbol) return setProblem(`${sym} is the chart symbol`);
    if (sym === benchmark && showBenchmark) return setProblem(`${sym} is already shown as the benchmark`);
    if (peers.length >= MAX_PEERS) return setProblem(`Up to ${MAX_PEERS} symbols`);
    setProblem(null);
    onAddPeer(sym);
  };

  const setBenchmark = (sym) => {
    if (sym === symbol) return setProblem('Pick a benchmark other than the chart symbol');
    setProblem(null);
    setCustomOpen(false);
    onBenchmarkChange(sym);
  };

  return (
    <Popover>
      <Hint id="compare_button" asChild>
      <PopoverTrigger asChild>
        <Button variant={active ? 'secondary' : 'outline'} size="sm" aria-label="Compare symbols">
          <GitCompare />
          <span className="hidden sm:inline">Compare</span>
          {peers.length + (showBenchmark ? 1 : 0) > 0 && (
            <Badge variant="secondary" className="ml-0.5 min-w-5 font-mono tabular-nums">
              {peers.length + (showBenchmark ? 1 : 0)}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      </Hint>
      <PopoverContent align="start" className="w-[22rem] space-y-4">
        <section className="space-y-2">
          <h3 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <Hint id="compare_symbols">Compare with</Hint>
          </h3>
          <TickerPicker
            onPick={addPeer}
            exclude={[symbol, ...peers]}
            disabled={peers.length >= MAX_PEERS}
            placeholder={peers.length >= MAX_PEERS ? `Limit of ${MAX_PEERS} reached` : 'Search ticker or company'}
            ariaLabel="Search a symbol to compare"
          />
          {peers.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5">
              {peers.map((p, i) => (
                <li key={p} className="inline-flex items-center gap-1.5 rounded-md border bg-card px-2 py-0.5 text-xs">
                  <span className={cn('size-2 rounded-full', SERIES_DOT_CLASSES[(i + 1) % SERIES_DOT_CLASSES.length])} />
                  <span className="font-mono font-medium">{p}</span>
                  <button type="button" onClick={() => onRemovePeer(p)} className="cursor-pointer text-muted-foreground hover:text-foreground" aria-label={`Remove ${p}`}>
                    <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">Overlay up to {MAX_PEERS} symbols as % return from the first bar of the range.</p>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <Hint id="compare_benchmark">Benchmark</Hint>
          </h3>
          <Select
            value={customOpen ? CUSTOM : known ? benchmark : CUSTOM}
            onValueChange={(v) => {
              if (v === CUSTOM) setCustomOpen(true);
              else setBenchmark(v);
            }}
          >
            <SelectTrigger size="sm" className="w-full" aria-label="Benchmark">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {BENCHMARK_GROUPS.map((g, gi) => (
                <SelectGroup key={g.label}>
                  {gi > 0 && <SelectSeparator />}
                  <SelectLabel className="text-[11px] font-medium tracking-wide uppercase">{g.label}</SelectLabel>
                  {g.items.map((b) => (
                    <SelectItem key={b.symbol} value={b.symbol}>
                      <span className="w-12 shrink-0 font-mono text-xs font-semibold">{b.symbol}</span>
                      <span className="truncate text-muted-foreground">{b.name}</span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
              <SelectSeparator />
              <SelectItem value={CUSTOM}>{known || customOpen ? 'Other ticker…' : `${benchmark} (custom)`}</SelectItem>
            </SelectContent>
          </Select>
          {(customOpen || !known) && (
            <TickerPicker onPick={setBenchmark} exclude={[symbol]} placeholder="Search any ticker as benchmark" ariaLabel="Search a benchmark ticker" />
          )}

          <label className="flex cursor-pointer items-center justify-between gap-2 text-sm">
            <Hint id="compare_show_benchmark" asChild>
              <span>
                Show <span className="font-mono font-medium">{benchmark}</span>
                {benchmarkName(benchmark) && <span className="text-muted-foreground"> · {benchmarkName(benchmark)}</span>}
              </span>
            </Hint>
            <input type="checkbox" checked={showBenchmark} onChange={(e) => onToggleBenchmark(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-2 text-sm">
            <Hint id="relative_strength">Relative strength pane</Hint>
            <input
              type="checkbox"
              checked={showRelativeStrength}
              onChange={(e) => onToggleRelativeStrength(e.target.checked)}
              className="size-4 accent-[var(--primary)]"
            />
          </label>
        </section>

        {(problem || error) && (
          <p role="alert" className="text-xs text-loss">
            {problem || error}
          </p>
        )}
        {loading && <p className="text-xs text-muted-foreground">Loading comparison…</p>}

        {active && (
          <Button variant="ghost" size="xs" className="text-muted-foreground" onClick={onClear}>
            Clear compare
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
