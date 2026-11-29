import { Clock, Info, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Hint } from '@/components/shared';
import { restrictionSummary } from '@/lib/chartState';
import { getDisplayLabel } from '@/lib/chartIntervals';
import { cn } from '@/lib/utils';

/** Only shown when something is worth saying: the provider returned a different interval, seconds candles build from live ticks, or data is delayed. */
export function DataSourceLabel({ dataSource, className }) {
  if (!dataSource || (!dataSource.intervalNote && !dataSource.stale)) return <span />;
  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground', className)}>
      {dataSource.intervalNote && (
        <>
          <Hint id={dataSource.intervalNote.startsWith('Building') ? 'chart_seconds_live' : 'chart_data_source'}>{dataSource.intervalNote}</Hint>
        </>
      )}
      {dataSource.stale && (
        <Hint id="chart_stale" asChild>
          <Badge variant="warn" className="h-4 gap-1 px-1.5 text-[10px]">
            <Clock className="size-3" />
            Delayed
          </Badge>
        </Hint>
      )}
    </div>
  );
}

/** Chip under the toolbar when applied indicators/strategies restrict the timeframe, with a "Why?" popover. */
export function RestrictionNotice({ restrictions, className }) {
  if (!restrictions) return null;
  const summary = restrictionSummary(restrictions) || 'An applied indicator or strategy limits the timeframe';
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground', className)}>
      <Info className="size-3.5 shrink-0 text-info" />
      <span className="min-w-0 truncate">{summary}</span>
      <Popover>
        <Hint id="chart_restriction_why" asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="rounded-sm font-medium text-foreground underline underline-offset-2 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              Why?
            </button>
          </PopoverTrigger>
        </Hint>
        <PopoverContent align="start" className="w-80">
          <div className="flex flex-col gap-2 text-[12px]">
            <span className="text-[13px] font-semibold">Why some ranges are disabled</span>
            {restrictions.notes.map((n) => (
              <p key={`${n.by}-${n.text}`}>
                <span className="font-medium">{n.by}:</span> <span className="text-muted-foreground">{n.text}</span>
              </p>
            ))}
            {restrictions.intervals && (
              <p className="text-muted-foreground">
                Allowed intervals: <span className="font-mono text-foreground">{[...restrictions.intervals].map(getDisplayLabel).join(', ')}</span>
              </p>
            )}
            {restrictions.periods && (
              <p className="text-muted-foreground">
                Allowed ranges: <span className="font-mono text-foreground">{[...restrictions.periods].join(', ')}</span>
              </p>
            )}
            <p className="text-muted-foreground">Remove or hide the indicator or strategy to use every interval again.</p>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** "Strategy: <name>" badge with an X that removes the strategy (signals and the indicators it added). */
export function StrategyBadge({ name, onRemove, onOpen, className }) {
  return (
    <span data-assistant-target="chart_strategy" className={cn('inline-flex items-center gap-0.5 rounded-md border bg-card pl-2 text-[11px] font-medium', className)}>
      <button type="button" onClick={onOpen} className="max-w-48 truncate rounded-sm py-0.5 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50">
        Strategy: {name}
      </button>
      <Hint id="strategy_badge_remove" asChild>
        <Button variant="ghost" size="icon-xs" className="size-6" onClick={onRemove} aria-label="Remove strategy">
          <X />
        </Button>
      </Hint>
    </span>
  );
}
