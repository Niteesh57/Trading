import { memo, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Calendar as CalendarIcon, Check, Copy } from 'lucide-react';
import { formatLargeNumber } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/misc';
import { EmptyState, Hint, Metric, MetricGrid } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import { beatTone, earningsTiming, formatEps, hasValue, isStockTicker } from './eventUtils';

export const EventInspector = memo(function EventInspector({ event, parsedDate, stocksToday, dayEvents, onSelectEvent, onSelectStock }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  if (!event) {
    return (
      <Card>
        <EmptyState icon={CalendarIcon} title="No event selected" description="Pick an event in the timeline to see its details." />
      </Card>
    );
  }

  const d = event.details || {};
  const canOpen = Boolean(onSelectStock) && isStockTicker(event);
  const timing = event.event_type === 'earnings' ? earningsTiming(event) || d.timing : d.timing;

  const handleCopy = () => {
    const text = `${event.title}\nDate: ${event.event_date} (${event.event_time})\n${event.description}\nSource: Official Market Calendar`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Card>
      <CardHeader>
        <div className="min-w-0">
          <CardTitle className="truncate leading-snug" title={event.company_name}>
            {event.company_name}
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">
            <span className="font-mono">{event.ticker}</span> · <span className="capitalize">{event.event_type}</span>
          </p>
        </div>
        <CardAction>
          <Hint label={copied ? 'Copied' : 'Copy details'}>
            <Button variant="ghost" size="icon-xs" onClick={handleCopy} aria-label="Copy details">
              {copied ? <Check className="text-gain" /> : <Copy />}
            </Button>
          </Hint>
          {canOpen && (
            <Hint label={`Open ${event.ticker}`}>
              <Button variant="ghost" size="icon-xs" onClick={() => onSelectStock(event.ticker)} aria-label={`Open ${event.ticker}`}>
                <ArrowUpRight />
              </Button>
            </Hint>
          )}
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          {parsedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })} ·{' '}
          {event.event_time}
        </p>

        {event.description && <p className="text-[13px] leading-relaxed">{event.description}</p>}

        <MetricGrid cols={2}>
          <Metric label="Category" value={<span className="font-sans capitalize">{event.event_type}</span>} />
          <Metric label="Timing" hint={event.event_type === 'earnings' ? 'earnings_time' : undefined} value={timing || event.event_time} />
          {d.market_cap ? <Metric label="Market cap" hint="market_cap" value={formatLargeNumber(d.market_cap)} /> : null}
          {hasValue(d.eps_estimate) && <Metric label="EPS estimate" hint="eps_estimate" value={formatEps(d.eps_estimate)} />}
          {hasValue(d.reported_eps) && (
            <Metric
              label="Reported EPS"
              hint="actual_forecast"
              value={formatEps(d.reported_eps)}
              valueClassName={beatTone(d.reported_eps, d.eps_estimate)}
            />
          )}
          {hasValue(d.actual) && (
            <Metric label="Actual" hint="actual_forecast" value={d.actual} valueClassName={beatTone(d.actual, d.expected)} />
          )}
          {hasValue(d.expected) && <Metric label="Forecast" hint="actual_forecast" value={d.expected} />}
          {hasValue(d.last) && <Metric label="Previous" hint="prior_value" value={d.last} />}
          {d.ex_dividend_date && <Metric label="Ex-date" hint="ex_dividend_date" value={d.ex_dividend_date} />}
        </MetricGrid>

        <Separator />

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            {stocksToday.length} {stocksToday.length === 1 ? 'company' : 'companies'} on{' '}
            {parsedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
          {stocksToday.length > 0 ? (
            <div className="flex max-h-44 flex-wrap gap-1.5 overflow-y-auto p-1">
              {stocksToday.map((stk, i) => {
                const active = event.ticker === stk.symbol;
                return (
                  <Hint key={`${stk.symbol}-${i}`} label={`${stk.name || stk.symbol} (${stk.symbol})`}>
                    <button
                      type="button"
                      aria-label={`Show ${stk.symbol}`}
                      aria-pressed={active}
                      onClick={() => {
                        const ev = dayEvents.find((e) => e.ticker === stk.symbol);
                        if (ev) onSelectEvent(ev.event_id);
                      }}
                      className="cursor-pointer rounded-lg outline-none ring-offset-2 ring-offset-card focus-visible:ring-2 focus-visible:ring-ring/50 aria-pressed:ring-2 aria-pressed:ring-foreground"
                    >
                      <StockLogo symbol={stk.symbol} name={stk.name} src={stk.logo_url} size="sm" />
                    </button>
                  </Hint>
                );
              })}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">No company events</span>
          )}
        </div>

        {canOpen && (
          <Button variant="outline" size="sm" className="w-full" onClick={() => onSelectStock(event.ticker)}>
            Open {event.ticker}
            <ArrowUpRight />
          </Button>
        )}
      </CardContent>
    </Card>
  );
});
