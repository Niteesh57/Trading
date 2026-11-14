import { memo } from 'react';
import { Info, TrendingDown, TrendingUp, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Hint } from '@/components/shared/Hint';
import { Metric, MetricGrid, SkeletonPanel } from '@/components/shared';
import { cn } from '@/lib/utils';

const fmtPctPlain = (v) => (v != null && !Number.isNaN(Number(v)) ? `${Number(v).toFixed(1)}%` : null);

/** Breadth: advancers/decliners, A/D ratio and optional trend-breadth figures. */
export const BreadthPanel = memo(function BreadthPanel({ breadth, loading }) {
  if (loading) return <SkeletonPanel />;
  if (!breadth || breadth.advancers === undefined) return null;

  const adv = breadth.advancers || 0;
  const dec = breadth.decliners || 0;
  const total = adv + dec;
  const advPct = breadth.gainers_pct ?? (total > 0 ? (adv / total) * 100 : 50);
  const decPct = breadth.losers_pct ?? (total > 0 ? (dec / total) * 100 : 50);
  const ratio = Number(breadth.ad_ratio);
  const hasNewHL = breadth.new_highs != null || breadth.new_lows != null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Breadth</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <MetricGrid cols={6}>
          <Metric label="Advancers" hint="advancers" value={adv} valueClassName="text-gain" sub={fmtPctPlain(advPct)} />
          <Metric label="Decliners" hint="decliners" value={dec} valueClassName="text-loss" sub={fmtPctPlain(decPct)} />
          <Metric label="Unchanged" hint="unchanged" value={breadth.unchanged || 0} />
          <Metric
            label="A/D ratio"
            hint="adv_dec"
            value={breadth.ad_ratio != null ? `${breadth.ad_ratio}:1` : '—'}
            valueClassName={!Number.isNaN(ratio) ? (ratio >= 1 ? 'text-gain' : 'text-loss') : undefined}
          />
          {breadth.above_sma50 != null && <Metric label="> 50-day" hint="above_sma50" value={fmtPctPlain(breadth.above_sma50)} />}
          {breadth.above_sma200 != null && <Metric label="> 200-day" hint="above_sma200" value={fmtPctPlain(breadth.above_sma200)} />}
          {hasNewHL && (
            <Metric label="New highs / lows" hint="new_highs_lows" value={`${breadth.new_highs ?? 0} / ${breadth.new_lows ?? 0}`} />
          )}
        </MetricGrid>
        <Hint label={`${adv} up (${fmtPctPlain(advPct)}) · ${dec} down (${fmtPctPlain(decPct)})`} asChild>
          <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full" tabIndex={0} role="img" aria-label="Advancers versus decliners">
            <div className="h-full w-(--adv) rounded-l-full bg-gain" style={{ '--adv': `${advPct}%` }} />
            <div className="h-full w-(--dec) rounded-r-full bg-loss" style={{ '--dec': `${decPct}%` }} />
          </div>
        </Hint>
      </CardContent>
    </Card>
  );
});

const INSIGHT_ICON = {
  bullish: [TrendingUp, 'text-gain'],
  boost: [TrendingUp, 'text-gain'],
  bearish: [TrendingDown, 'text-loss'],
  drag: [TrendingDown, 'text-loss'],
  call: [Zap, 'text-warn'],
};

function formatEt(ts) {
  try {
    return `${new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(new Date(ts))} ET`;
  } catch {
    return null;
  }
}

/** Generated observations from the analysis endpoint. */
export const InsightsPanel = memo(function InsightsPanel({ analysisData }) {
  const insights = analysisData?.insights;
  if (!insights || insights.length === 0) return null;

  const ts = analysisData.last_updated || analysisData.generated_at;
  const tsLabel = ts ? formatEt(ts) : null;
  const live = Boolean(analysisData.is_market_live);

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <Hint id="market_notes">Market notes</Hint>
        </CardTitle>
        <CardAction>
          <Hint label="Analysis is cached for 30 minutes" asChild>
            <span className="inline-flex cursor-help items-center gap-2 text-[11px] text-muted-foreground">
              <Badge variant={live ? 'gain' : 'outline'}>{live ? (analysisData.cached ? 'Cached' : 'Live') : 'Closed'}</Badge>
              {tsLabel && <span className="font-mono tabular-nums">{tsLabel}</span>}
            </span>
          </Hint>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {insights.map((ins, i) => {
            const [Icon, tone] = INSIGHT_ICON[ins.type] || [Info, 'text-info'];
            return (
              <li key={i} className="flex gap-2.5 rounded-lg border p-3">
                <Icon className={cn('mt-0.5 size-3.5 shrink-0', tone)} />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium">{ins.title}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{ins.text}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
});
