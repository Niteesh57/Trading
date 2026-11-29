import { formatCurrency, formatDate } from '@/utils/formatters';
import { cn, toneClass } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, Hint, Metric, MetricGrid, SkeletonPanel, SkeletonRows } from '@/components/shared';
import { RangeBar } from './parts/RangeBar';
import { gradeVariant } from './parts/ratings';

const RATING_BUCKETS = [
  { key: 'strongBuy', label: 'Strong Buy', bar: 'bg-gain', dot: 'bg-gain' },
  { key: 'buy', label: 'Buy', bar: 'bg-gain/55', dot: 'bg-gain/55' },
  { key: 'hold', label: 'Hold', bar: 'bg-warn', dot: 'bg-warn' },
  { key: 'sell', label: 'Sell', bar: 'bg-loss/55', dot: 'bg-loss/55' },
  { key: 'strongSell', label: 'Strong Sell', bar: 'bg-loss', dot: 'bg-loss' },
];

function actionVariant(action = '') {
  const a = String(action).toLowerCase();
  if (a.startsWith('up')) return 'gain';
  if (a.startsWith('down')) return 'loss';
  return 'outline';
}

import { useStockReport } from '../Assistant/surfaces';
import { analystsReport } from '../Assistant/stockReports';

export default function AnalystsTab({ analystData, currentPrice, loading }) {
  useStockReport('analysts', analystData, loading, () => analystsReport(analystData, currentPrice));
  if (loading) {
    return (
      <div role="status" aria-label="Loading analyst data" aria-busy="true" className="flex flex-col gap-4">
        <SkeletonPanel />
        <Card className="p-5">
          <SkeletonRows rows={5} />
        </Card>
      </div>
    );
  }

  if (!analystData) {
    return <Card data-assistant-target="analysts"><EmptyState title="Analyst data unavailable" description="Coverage could not be loaded. Reopen this tab to try again." /></Card>;
  }

  const { price_targets = {}, recommendations = [], upgrades_downgrades = [] } = analystData;

  const current = price_targets.current || currentPrice;
  const { low, mean, median, high } = price_targets;

  const upsidePct = current && mean && current > 0 ? ((mean - current) / current) * 100 : null;

  const latestRec = recommendations.find(r => r.period === '0m') || recommendations[0];
  const totalRatings = latestRec ? RATING_BUCKETS.reduce((sum, b) => sum + (latestRec[b.key] || 0), 0) : 0;

  return (
    <div data-assistant-target={!totalRatings ? 'analysts' : undefined} className="flex flex-col gap-4">
      <Card data-assistant-target="analyst_targets">
        <CardHeader>
          <CardTitle>
            <Hint id="price_target">Price targets</Hint>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {low && high ? (
            <div className="flex flex-col gap-5">
              <MetricGrid cols={5}>
                <Metric label="Average target" hint="price_target" value={formatCurrency(mean)} size="lg" />
                <Metric
                  label="Upside"
                  hint="target_upside"
                  value={upsidePct != null ? `${upsidePct >= 0 ? '+' : ''}${upsidePct.toFixed(1)}%` : '—'}
                  tone={upsidePct}
                  size="lg"
                />
                <Metric label="Low" hint="target_range" value={formatCurrency(low)} />
                <Metric label="Median" value={formatCurrency(median)} />
                <Metric label="High" hint="target_range" value={formatCurrency(high)} />
              </MetricGrid>

              <div className="flex flex-col gap-2">
                <RangeBar
                  low={low}
                  high={high}
                  value={current}
                  mid={mean}
                  lowLabel={formatCurrency(low)}
                  highLabel={formatCurrency(high)}
                />
                <div className="flex flex-wrap gap-4 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full bg-foreground" /> Current {formatCurrency(current)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-full border-2 border-foreground bg-card" /> Average target {formatCurrency(mean)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">No price target consensus available.</p>
          )}
        </CardContent>
      </Card>

      {latestRec && totalRatings > 0 && (
        <Card data-assistant-target="analysts">
          <CardHeader>
            <CardTitle>
              <Hint id="analyst_rating">Recommendations</Hint>
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              <Hint id="num_analysts">{`${totalRatings} analysts`}</Hint>
            </span>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full">
              {RATING_BUCKETS.map((b) => {
                const n = latestRec[b.key] || 0;
                if (n <= 0) return null;
                return (
                  <Hint key={b.key} label={`${b.label}: ${n}`}>
                    <div className={cn('h-full w-(--w)', b.bar)} style={{ '--w': `${(n / totalRatings) * 100}%` }} />
                  </Hint>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-5">
              {RATING_BUCKETS.map((b) => {
                const n = latestRec[b.key] || 0;
                return (
                  <div key={b.key} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <span className={cn('size-2 rounded-sm', b.dot)} />
                      {b.label}
                    </span>
                    <span className="font-mono font-medium tabular-nums">
                      {n}
                      <span className="ml-1 text-[11px] text-muted-foreground">{Math.round((n / totalRatings) * 100)}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <Card data-assistant-target="analyst_changes">
        <CardHeader>
          <CardTitle>Upgrades &amp; downgrades</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {upgrades_downgrades.length === 0 ? (
            <EmptyState title="No recent rating changes" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Date</TableHead>
                  <TableHead>Firm</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>From</TableHead>
                  <TableHead numeric className="pr-5">
                    <Hint id="price_target">Target</Hint>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {upgrades_downgrades.slice(0, 15).map((item, idx) => {
                  const target = item.currentPriceTarget;
                  const diff = target && current ? target - current : null;
                  return (
                    <TableRow key={idx} data-assistant-target={idx === 0 ? 'analyst_change_latest' : undefined}>
                      <TableCell className="pl-5 text-muted-foreground">{formatDate(item.Date || item.index || item.gradeDate)}</TableCell>
                      <TableCell className="font-medium">{item.Firm}</TableCell>
                      <TableCell>
                        <Badge variant={actionVariant(item.Action)} className="capitalize">
                          {item.Action || 'Updated'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {item.ToGrade ? <Badge variant={gradeVariant(item.ToGrade)}>{item.ToGrade}</Badge> : '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{item.FromGrade || '—'}</TableCell>
                      <TableCell numeric className={cn('pr-5', target ? toneClass(diff) : undefined)}>
                        {target ? formatCurrency(target) : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
