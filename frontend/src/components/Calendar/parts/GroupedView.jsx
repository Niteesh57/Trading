import { memo } from 'react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import { SESSION_META, getCleanEventTitle, getEventSession } from './eventUtils';

/** Events grouped by day across the loaded range. Clicking a day opens it in the day view. */
export const GroupedView = memo(function GroupedView({ days, stocksByDate, selectedDate, onOpenDay }) {
  const entries = Object.entries(days || {});
  if (!entries.length) return <EmptyState title="No scheduled events" description="Nothing is scheduled in the next 15 days." />;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      {entries.map(([dStr, evs]) => {
        const dObj = new Date(`${dStr}T12:00:00`);
        const dayStocks = stocksByDate?.[dStr] || [];
        const active = dStr === selectedDate;
        return (
          <button
            key={dStr}
            type="button"
            onClick={() => onOpenDay(dStr)}
            className={cn(
              'flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-colors outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50',
              active && 'border-foreground/40'
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-muted-foreground">{dObj.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                <span className="font-mono text-base font-semibold tabular-nums">{dObj.getDate()}</span>
                <span className="text-xs text-muted-foreground">{dObj.toLocaleDateString('en-US', { month: 'short' })}</span>
              </div>
              <Badge variant="outline" className="font-mono">
                {evs.length}
              </Badge>
            </div>

            {dayStocks.length > 0 && (
              <div className="flex items-center gap-1">
                {dayStocks.slice(0, 5).map((stk, i) => (
                  <StockLogo key={`${stk.symbol}-${i}`} symbol={stk.symbol} name={stk.name} src={stk.logo_url} size="xs" />
                ))}
                {dayStocks.length > 5 && (
                  <span className="pl-1 font-mono text-[11px] text-muted-foreground">+{dayStocks.length - 5}</span>
                )}
              </div>
            )}

            <ul className="flex flex-col gap-1.5">
              {evs.slice(0, 3).map((ev, i) => (
                <li key={`${ev.event_id || 'ev'}-${i}`} className="flex min-w-0 items-center gap-2 text-xs">
                  <span className={cn('size-1.5 shrink-0 rounded-full', SESSION_META[getEventSession(ev.hour)].dot)} />
                  <span className="shrink-0 font-mono font-medium">{ev.ticker}</span>
                  <span className="truncate text-muted-foreground">{getCleanEventTitle(ev)}</span>
                </li>
              ))}
              {evs.length > 3 && <li className="text-[11px] text-muted-foreground">+{evs.length - 3} more</li>}
            </ul>
          </button>
        );
      })}
    </div>
  );
});
