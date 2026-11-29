import { memo } from 'react';
import { eventTarget } from '@/components/Assistant/page';
import { Globe } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatLargeNumber } from '@/utils/formatters';
import { Badge } from '@/components/ui/badge';
import { Hint } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import {
  SESSION_META,
  beatTone,
  earningsTiming,
  eventImpact,
  formatEps,
  formatUSTimeLabel,
  getCleanEventTitle,
  getEventSession,
  hasValue,
  isStockTicker,
} from './eventUtils';

function Value({ label, hint, value, className }) {
  return (
    <span className="inline-flex items-baseline gap-1 text-[11px] text-muted-foreground">
      {hint ? <Hint id={hint}>{label}</Hint> : label}
      <span className={cn('font-mono text-xs text-foreground tabular-nums', className)}>{value}</span>
    </span>
  );
}

/** Actual / forecast / previous figures for an event, in one compact row. */
export function EventValues({ ev }) {
  const d = ev.details || {};
  const items = [];

  if (ev.event_type === 'earnings') {
    if (hasValue(d.reported_eps)) {
      items.push(
        <Value key="act" label="EPS" hint="actual_forecast" value={formatEps(d.reported_eps)} className={beatTone(d.reported_eps, d.eps_estimate)} />
      );
    }
    if (hasValue(d.eps_estimate)) items.push(<Value key="est" label="Est" hint="eps_estimate" value={formatEps(d.eps_estimate)} />);
    if (hasValue(d.surprise_percent)) {
      items.push(
        <Value key="sur" label="Surprise" hint="eps_surprise" value={`${Number(d.surprise_percent).toFixed(1)}%`} className={beatTone(d.surprise_percent, 0)} />
      );
    }
    if (d.market_cap) items.push(<Value key="cap" label="Cap" hint="market_cap" value={formatLargeNumber(d.market_cap)} />);
  }

  if (ev.event_type === 'economic') {
    if (hasValue(d.actual)) {
      items.push(<Value key="act" label="Actual" hint="actual_forecast" value={d.actual} className={beatTone(d.actual, d.expected)} />);
    }
    if (hasValue(d.expected)) items.push(<Value key="exp" label="Forecast" hint="actual_forecast" value={d.expected} />);
    if (hasValue(d.last)) items.push(<Value key="prev" label="Previous" hint="prior_value" value={d.last} />);
  }

  if (ev.event_type === 'dividend') {
    if (hasValue(d.dividend_amount)) items.push(<Value key="amt" label="Amount" value={`$${d.dividend_amount}`} />);
    if (d.ex_dividend_date) items.push(<Value key="ex" label="Ex-date" hint="ex_dividend_date" value={d.ex_dividend_date} />);
    items.push(<Value key="pay" label="Pay" hint="dividend_pay_date" value={d.dividend_date || ev.event_date} />);
  }

  if (ev.event_type === 'ipo') {
    const range = hasValue(d.price_from) && hasValue(d.price_to) ? `$${d.price_from}–$${d.price_to}` : hasValue(d.price) ? `$${d.price}` : null;
    if (range) items.push(<Value key="px" label="Price" hint="ipo_price_range" value={range} />);
    if (d.exchange) items.push(<Value key="exch" label="Exchange" value={d.exchange} />);
    items.push(<Value key="act" label="Status" value={d.action || 'Expected'} />);
  }

  if (!items.length) return null;
  return <div className="flex flex-wrap gap-x-4 gap-y-1">{items}</div>;
}

/** One event row in the day timeline. */
export const EventCard = memo(function EventCard({ ev, selected, onSelect, onSelectStock }) {
  const session = SESSION_META[getEventSession(ev.hour)];
  const title = getCleanEventTitle(ev);
  const isEconomic = ev.event_type === 'economic';
  const timing = ev.event_type === 'earnings' ? earningsTiming(ev) : null;
  const impact = eventImpact(ev);
  const canOpen = Boolean(onSelectStock) && isStockTicker(ev);

  const select = () => onSelect(ev.event_id);

  return (
    <div
      role="button" data-assistant-target={eventTarget(ev)}
      tabIndex={0}
      aria-pressed={selected}
      onClick={select}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select();
        }
      }}
      className={cn(
        'flex cursor-pointer flex-col gap-2 rounded-lg border bg-card px-3 py-2.5 transition-colors outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/50',
        selected && 'border-foreground/40 bg-accent/60'
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {isEconomic ? (
          <div className="flex size-6 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
            <Globe className="size-3.5" />
          </div>
        ) : (
          <StockLogo symbol={ev.ticker} name={ev.company_name} src={ev.logo_url} size="xs" />
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            {canOpen ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectStock(ev.ticker);
                }}
                className="shrink-0 rounded-sm font-mono text-[13px] font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {ev.ticker}
              </button>
            ) : (
              <span className="shrink-0 font-mono text-[13px] font-semibold">{ev.ticker}</span>
            )}
            <span className="truncate text-[13px]" title={title}>
              {title}
            </span>
          </div>
          {!isEconomic && ev.company_name && (
            <span className="truncate text-xs text-muted-foreground" title={ev.company_name}>
              {ev.company_name}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {impact && (
            <Hint id="impact" asChild>
              <Badge variant={impact.variant}>{impact.label}</Badge>
            </Hint>
          )}
          {timing ? (
            <Hint id="earnings_time" asChild>
              <Badge variant="outline" className="font-mono">
                {timing}
              </Badge>
            </Hint>
          ) : (
            <span className="font-mono text-xs text-muted-foreground tabular-nums">
              {isEconomic && ev.event_time ? ev.event_time.replace(' EDT', ' ET') : formatUSTimeLabel(ev.hour ?? 12)}
            </span>
          )}
          <Hint label={session.label} asChild>
            <span aria-label={session.label} className={cn('size-1.5 rounded-full', session.dot)} />
          </Hint>
        </div>
      </div>

      <EventValues ev={ev} />
    </div>
  );
});
