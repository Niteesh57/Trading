import { useEffect, useMemo } from 'react';
import { BarChart3, CandlestickChart, ChartArea, ChartLine, ChevronDown, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Hint } from './Hint';
import { CANDLE_STYLES, INTERVAL_GROUPS, PERIODS, getDisplayLabel, getPeriodRule } from '@/lib/chartIntervals';
import { allowedIntervalsFor, disabledReason, isIntervalAllowed, isPeriodAllowed } from '@/lib/timeframes';
import { cn } from '@/lib/utils';

const STYLE_ICONS = {
  candles: CandlestickChart,
  hollow: CandlestickChart,
  heikin_ashi: CandlestickChart,
  bars: BarChart3,
  line: ChartLine,
  area: ChartArea,
  baseline: ChartArea,
};

export const SECONDS_REASON = 'Seconds candles are built from live ticks while the market is open';

/** Wraps a disabled control so its tooltip still opens (disabled buttons do not receive pointer events). */
function WithReason({ reason, children }) {
  if (!reason) return children;
  return (
    <Hint label={reason} asChild>
      <span className="inline-flex cursor-not-allowed">{children}</span>
    </Hint>
  );
}

/**
 * Range buttons. `restrictions` = combineSupports() result of what is applied on the chart; ranges that cannot
 * satisfy it are disabled (not hidden) with the reason as tooltip.
 */
export function PeriodSelector({ value, onChange, periods = PERIODS, restrictions = null, className }) {
  const reason = restrictions ? disabledReason(restrictions) : '';
  return (
    <Hint id="period" asChild>
      <ToggleGroup type="single" size="sm" value={value} onValueChange={onChange} className={cn('max-w-full overflow-x-auto', className)} aria-label="Chart range">
        {periods.map((p) => {
          const blocked = restrictions ? !isPeriodAllowed(restrictions, p.id) || allowedIntervalsFor(restrictions, p.id).length === 0 : false;
          return (
            <WithReason key={p.id} reason={blocked ? reason : ''}>
              <ToggleGroupItem value={p.id} disabled={blocked}>
                {p.label}
              </ToggleGroupItem>
            </WithReason>
          );
        })}
      </ToggleGroup>
    </Hint>
  );
}

/**
 * Interval buttons + "more" menu. Intervals the period cannot serve are hidden (data provider limits);
 * intervals an applied indicator/strategy cannot work with are disabled with the reason; seconds intervals are
 * disabled unless the live feed is connected and the market is open.
 */
export function IntervalSelector({ value = '1d', onChange, currentPeriod = '6mo', isLiveConnected = false, restrictions = null, className }) {
  const rule = getPeriodRule(currentPeriod);
  const normalized = String(value || '').toLowerCase();
  const allowed = useMemo(() => new Set(rule.allowedIntervals), [rule]);
  const reason = restrictions ? disabledReason(restrictions) : '';

  // Fall back to the period's default interval when the current one isn't supported.
  useEffect(() => {
    if (!allowed.has(normalized) && onChange) onChange(rule.defaultInterval);
  }, [allowed, normalized, rule.defaultInterval, onChange]);

  const groups = INTERVAL_GROUPS.map((g) => {
    if (g.requiresLive && !rule.allowSeconds) return null;
    const items = g.items.filter((it) => allowed.has(it.id));
    return items.length ? { ...g, items } : null;
  }).filter(Boolean);

  const pinnedSelected = rule.pinned.includes(normalized);
  const blockedBy = (id) => !isIntervalAllowed(restrictions, id);

  return (
    <div className={cn('inline-flex items-center gap-1', className)}>
      <Hint id="interval" asChild>
        <ToggleGroup type="single" size="sm" value={pinnedSelected ? normalized : ''} onValueChange={onChange} className="max-w-full overflow-x-auto" aria-label="Candle interval">
          {rule.pinned.map((p) => (
            <WithReason key={p} reason={blockedBy(p) ? reason : ''}>
              <ToggleGroupItem value={p} disabled={blockedBy(p)}>
                {getDisplayLabel(p)}
              </ToggleGroupItem>
            </WithReason>
          ))}
        </ToggleGroup>
      </Hint>
      {groups.some((g) => g.items.length > 0) && (
        <DropdownMenu>
          <Hint label="More intervals" asChild>
            <DropdownMenuTrigger asChild>
              <Button variant={pinnedSelected ? 'ghost' : 'secondary'} size="xs" className="gap-1 px-2">
                {!pinnedSelected && <span className="font-mono">{getDisplayLabel(normalized)}</span>}
                <ChevronDown className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuRadioGroup value={normalized} onValueChange={onChange}>
              {groups.map((g, gi) => (
                <div key={g.title}>
                  {gi > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="flex flex-col gap-0.5">
                    <span className="flex items-center justify-between">
                      {g.title}
                      {g.requiresLive && (
                        <span className={cn('inline-flex items-center gap-1 text-[10px]', isLiveConnected ? 'text-gain' : 'text-muted-foreground')}>
                          <Zap className="size-3" />
                          {isLiveConnected ? 'Live' : 'Market closed'}
                        </span>
                      )}
                    </span>
                    {g.requiresLive && !isLiveConnected && <span className="text-[10px] font-normal text-muted-foreground">{SECONDS_REASON}</span>}
                  </DropdownMenuLabel>
                  {g.items.map((it) => {
                    const secondsOff = g.requiresLive && !isLiveConnected;
                    const blocked = blockedBy(it.id);
                    return (
                      <DropdownMenuRadioItem key={it.id} value={it.id} disabled={secondsOff || blocked} className="items-start">
                        <div className="flex flex-col">
                          <span className="font-mono">{it.label}</span>
                          {blocked && !secondsOff && <span className="max-w-40 text-[10px] leading-tight text-muted-foreground">{reason}</span>}
                        </div>
                        <span className="ml-auto text-xs text-muted-foreground">{it.sub}</span>
                      </DropdownMenuRadioItem>
                    );
                  })}
                </div>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
export function CandleStyleSelector({ value = 'candles', onChange }) {
  const current = CANDLE_STYLES.find((s) => s.id === value) || CANDLE_STYLES[0];
  const Icon = STYLE_ICONS[current.id] || CandlestickChart;
  return (
    <DropdownMenu>
      <Hint id="candle_style" asChild>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="gap-1.5">
            <Icon />
            <span className="hidden sm:inline">{current.label}</span>
            <ChevronDown className="size-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Chart type</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {CANDLE_STYLES.map((s) => (
            <DropdownMenuRadioItem key={s.id} value={s.id} className="items-start">
              <div className="flex flex-col">
                <span>{s.label}</span>
                <span className="text-[11px] text-muted-foreground">{s.description}</span>
              </div>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
