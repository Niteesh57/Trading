import { Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Hint } from '@/components/shared/Hint';
import { LivePrice, Metric, MetricGrid, PageHeader, PriceChange } from '@/components/shared';
import IndexVectorLogo from '../IndexVectorLogo';

const fmt2 = (v) => (v != null && !Number.isNaN(Number(v)) ? Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');
const fmt1 = (v) => (v != null && !Number.isNaN(Number(v)) ? Number(v).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—');

/** Low–high range with a marker for the current price. */
function RangeMetric({ label, hint, low, high, pct, sub }) {
  const hasRange = low != null && high != null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        <Hint id={hint}>{label}</Hint>
      </span>
      <span className="flex items-baseline justify-between gap-2 font-mono text-[13px] font-medium tabular-nums">
        <span>{fmt1(low)}</span>
        <span>{fmt1(high)}</span>
      </span>
      <div className="relative mt-0.5 h-1 w-full rounded-full bg-muted">
        {hasRange && (
          <>
            <div className="absolute inset-y-0 left-0 w-(--pct) rounded-full bg-foreground/30" style={{ '--pct': `${pct}%` }} />
            <div
              className="absolute top-1/2 left-(--pct) size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground"
              style={{ '--pct': `${pct}%` }}
            />
          </>
        )}
      </div>
      {sub && <span className="truncate text-[11px] text-muted-foreground">{sub}</span>}
    </div>
  );
}

export default function IndexHeader({
  indexId,
  indexMeta,
  marketStatus,
  isSyncing,
  updatedLabel,
  price,
  change,
  changePct,
  dayLow,
  dayHigh,
  dayRangePct,
  yearLow,
  yearHigh,
  yearRangePct,
  totalMarketCap,
  totalStocks,
}) {
  const isOpen = Boolean(marketStatus?.is_open);
  const name = indexId === 'NASDAQ100' ? 'Nasdaq 100' : indexMeta?.name || `${indexId} Index`;
  const symbol = indexMeta?.symbol || `^${indexId}`;
  const weighting = indexMeta?.weight_type === 'price' ? 'Price-weighted' : 'Cap-weighted';
  const n = Number(changePct) || 0;

  return (
    <>
      <div className="flex items-center gap-3">
        <IndexVectorLogo indexId={indexId} size="md" />
        <PageHeader
          className="min-w-0 flex-1"
          title={name}
          description={
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono">{symbol}</span>
              <span aria-hidden="true">·</span>
              <Hint id="weight_method">{weighting}</Hint>
              {updatedLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Updated {updatedLabel}</span>
                </>
              )}
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-baseline gap-2">
                <LivePrice value={price} format={fmt2} className="text-[28px] leading-none font-semibold tracking-tight" />
                <PriceChange value={n}>
                  {change != null ? `${Number(change) >= 0 ? '+' : ''}${Number(change).toFixed(2)} ` : ''}({n >= 0 ? '+' : ''}
                  {n.toFixed(2)}%)
                </PriceChange>
              </div>
              {isOpen ? (
                <Hint id="live_badge" asChild>
                  <Badge variant="gain" className="cursor-help">
                    <span className="size-1.5 rounded-full bg-gain" />
                    Live
                  </Badge>
                </Hint>
              ) : (
                <Hint
                  id="delayed_badge"
                  body="US markets are closed (regular hours 9:30 AM–4:00 PM ET). Showing the last close."
                  asChild
                >
                  <Badge variant="outline" className="cursor-help">
                    <Clock />
                    Closed
                  </Badge>
                </Hint>
              )}
              {isSyncing && (
                <Hint label="Constituent quotes are refreshing in the background" asChild>
                  <Badge variant="info" className="cursor-help">
                    Syncing
                  </Badge>
                </Hint>
              )}
            </div>
          }
        />
      </div>

      {indexMeta?.description && <p className="-mt-3 max-w-3xl text-[13px] text-muted-foreground">{indexMeta.description}</p>}

      <Card>
        <CardContent className="pt-4">
          <MetricGrid cols={4}>
            <RangeMetric label="Day range" hint="day_range" low={dayLow} high={dayHigh} pct={dayRangePct} />
            <RangeMetric
              label="52W range"
              hint="week52_range"
              low={yearLow}
              high={yearHigh}
              pct={yearRangePct}
              sub={yearLow != null && yearHigh != null ? `${yearRangePct.toFixed(0)}% of range` : null}
            />
            <Metric
              label="Total cap"
              hint="index_total_cap"
              value={totalMarketCap ? `$${(totalMarketCap / 1e12).toFixed(2)}T` : '—'}
            />
            <Metric label="Members" hint="constituents" value={totalStocks || '—'} />
          </MetricGrid>
        </CardContent>
      </Card>
    </>
  );
}
