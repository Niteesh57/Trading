import { useState } from 'react';
import { LineChart } from 'lucide-react';
import { formatLargeNumber } from '@/utils/formatters';
import { cn, toneClass } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, Hint, Metric, MetricGrid, SkeletonPanel, SkeletonRows } from '@/components/shared';
import { isNum } from './parts/format';

import { useStockReport } from '../Assistant/surfaces';
import { estimateTarget, estimatesReport } from '../Assistant/stockReports';

// Human-friendly labels for yfinance period codes
const PERIOD_LABELS = {
  '0q': { title: 'Current quarter', tag: '0Q' },
  '+1q': { title: 'Next quarter', tag: '+1Q' },
  '0y': { title: 'Current year', tag: '0Y' },
  '+1y': { title: 'Next year', tag: '+1Y' },
  LTG: { title: 'Long-term growth', tag: '5Y' },
};

const VIEWS = [
  { id: 'all', label: 'All' },
  { id: 'eps', label: 'EPS' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'revisions', label: 'Revisions' },
  { id: 'growth', label: 'Growth' },
];

const periodMeta = (p) => PERIOD_LABELS[p] || { title: p, tag: p };
const usd = (v) => (isNum(v) ? `$${Number(v).toFixed(2)}` : '—');
const big = (v) => (v ? formatLargeNumber(v) : '—');
const signedPct = (v, digits = 1) => (v != null ? `${v >= 0 ? '+' : ''}${v.toFixed(digits)}%` : '—');
const growthPct = (g) => (isNum(g) ? Number(g) * 100 : null);

function PeriodCell({ period }) {
  const meta = periodMeta(period);
  return (
    <TableCell className="pl-5">
      <span className="inline-flex items-center gap-2">
        <Badge variant="outline" className="w-10 font-mono">
          {meta.tag}
        </Badge>
        <span className="font-medium">{meta.title}</span>
      </span>
    </TableCell>
  );
}

function EstimateTable({ rows, kind }) {
  const fmt = kind === 'eps' ? usd : big;
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Period</TableHead>
          <TableHead numeric>
            <Hint id={kind === 'eps' ? 'eps_estimate' : 'revenue_estimate'}>Consensus</Hint>
          </TableHead>
          <TableHead numeric>
            <Hint id="estimate_low_high">Low</Hint>
          </TableHead>
          <TableHead numeric>
            <Hint id="estimate_low_high">High</Hint>
          </TableHead>
          <TableHead numeric>Year ago</TableHead>
          <TableHead numeric>
            <Hint id="growth_estimate">Growth</Hint>
          </TableHead>
          <TableHead numeric className="pr-5">
            <Hint id="num_analysts">Analysts</Hint>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, idx) => {
          const g = growthPct(row.growth);
          return (
            <TableRow key={idx} data-assistant-target={estimateTarget(kind, row.period)}>
              <PeriodCell period={row.period} />
              <TableCell numeric className="font-semibold">
                {kind === 'eps' ? usd(row.avg) : big(row.avg)}
              </TableCell>
              <TableCell numeric className="text-muted-foreground">
                {fmt(row.low)}
              </TableCell>
              <TableCell numeric className="text-muted-foreground">
                {fmt(row.high)}
              </TableCell>
              <TableCell numeric className="text-muted-foreground">
                {kind === 'eps' ? usd(row.yearAgoEps) : big(row.yearAgoRevenue)}
              </TableCell>
              <TableCell numeric className={cn('font-medium', toneClass(g))}>
                {signedPct(g)}
              </TableCell>
              <TableCell numeric className="pr-5 text-muted-foreground">
                {row.numberOfAnalysts || '—'}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function TrendTable({ rows }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Period</TableHead>
          <TableHead numeric>Current</TableHead>
          <TableHead numeric>7d ago</TableHead>
          <TableHead numeric>30d ago</TableHead>
          <TableHead numeric className="pr-5">90d ago</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, idx) => {
          const ago90 = row['90daysAgo'];
          // Positive when the estimate has risen over 90 days.
          const delta90 = isNum(row.current) && isNum(ago90) ? row.current - ago90 : null;
          return (
            <TableRow key={idx} data-assistant-target={estimateTarget("trend", row.period)}>
              <PeriodCell period={row.period} />
              <TableCell numeric className="font-semibold">
                {usd(row.current)}
              </TableCell>
              <TableCell numeric className="text-muted-foreground">
                {usd(row['7daysAgo'])}
              </TableCell>
              <TableCell numeric className="text-muted-foreground">
                {usd(row['30daysAgo'])}
              </TableCell>
              <TableCell numeric className={cn('pr-5', toneClass(delta90))}>
                {usd(ago90)}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function RevisionsTable({ rows }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Period</TableHead>
          <TableHead numeric>Up 7d</TableHead>
          <TableHead numeric>Up 30d</TableHead>
          <TableHead numeric>Down 7d</TableHead>
          <TableHead numeric className="pr-5">Down 30d</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, idx) => (
          <TableRow key={idx} data-assistant-target={estimateTarget("revisions", row.period)}>
            <PeriodCell period={row.period} />
            <TableCell numeric className={row.upLast7days ? 'text-gain' : 'text-muted-foreground'}>
              {row.upLast7days || 0}
            </TableCell>
            <TableCell numeric className={row.upLast30days ? 'text-gain' : 'text-muted-foreground'}>
              {row.upLast30days || 0}
            </TableCell>
            <TableCell numeric className={row.downLast7Days ? 'text-loss' : 'text-muted-foreground'}>
              {row.downLast7Days || 0}
            </TableCell>
            <TableCell numeric className={cn('pr-5', row.downLast30days ? 'text-loss' : 'text-muted-foreground')}>
              {row.downLast30days || 0}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function GrowthTable({ rows }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Period</TableHead>
          <TableHead numeric>
            <Hint id="growth_estimate">Stock</Hint>
          </TableHead>
          <TableHead numeric>S&amp;P 500</TableHead>
          <TableHead className="pr-5 text-right">vs market</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((item, idx) => {
          const stockVal = growthPct(item.stockTrend);
          const indexVal = growthPct(item.indexTrend);
          const outperforming = stockVal != null && indexVal != null ? stockVal >= indexVal : null;
          return (
            <TableRow key={idx} data-assistant-target={estimateTarget("growth", item.period)}>
              <PeriodCell period={item.period} />
              <TableCell numeric className={cn('font-semibold', toneClass(stockVal))}>
                {stockVal != null ? signedPct(stockVal) : 'N/A'}
              </TableCell>
              <TableCell numeric className="text-muted-foreground">
                {signedPct(indexVal)}
              </TableCell>
              <TableCell className="pr-5 text-right">
                {outperforming != null ? (
                  <Badge variant={outperforming ? 'gain' : 'loss'}>{outperforming ? 'Ahead' : 'Behind'}</Badge>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Section({ title, hint, children }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{hint ? <Hint id={hint}>{title}</Hint> : title}</CardTitle>
      </CardHeader>
      <CardContent className="px-0 pb-2">{children}</CardContent>
    </Card>
  );
}

function GrowthSub({ growth, suffix }) {
  const g = growthPct(growth);
  if (g == null) return null;
  return <span className={toneClass(g)}>{`${signedPct(g)} ${suffix}`}</span>;
}

/** Props: estimatesData, currentPrice (accepted for API compatibility), loading. */
export default function EstimatesTab({ estimatesData, loading }) {
  const [activeSubView, setActiveSubView] = useState('all');

  const estimateView = q => ['eps','revenue','growth','revisions','trend'].includes(q.metric)
    ? (q.metric === 'trend' ? 'revisions' : q.metric) : 'all';
  useStockReport('estimates', estimatesData, loading, () => estimatesReport(estimatesData),
    target => { if (!target.startsWith('est_')) return false; setActiveSubView('all'); return true; },
    q => setActiveSubView(estimateView(q)), q => activeSubView === estimateView(q));

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <SkeletonPanel />
        <Card className="p-5">
          <SkeletonRows rows={5} />
        </Card>
      </div>
    );
  }

  if (!estimatesData || !estimatesData.has_estimates) {
    return (
      <Card data-assistant-target="estimates">
        <EmptyState
          icon={LineChart}
          title="No analyst estimates"
          description="Consensus EPS and revenue forecasts are usually only published for US stocks with analyst coverage."
        />
      </Card>
    );
  }

  const { earnings_estimate = [], revenue_estimate = [], eps_trend = [], eps_revisions = [], growth_estimates = [] } = estimatesData;

  const nextQtrEps = earnings_estimate.find((e) => e.period === '+1q') || earnings_estimate[0];
  const nextQtrRev = revenue_estimate.find((r) => r.period === '+1q') || revenue_estimate[0];
  const curYearEps = earnings_estimate.find((e) => e.period === '0y') || earnings_estimate[1];

  const totalUp30 = eps_revisions.reduce((sum, r) => sum + (Number(r.upLast30days) || 0), 0);
  const totalDown30 = eps_revisions.reduce((sum, r) => sum + (Number(r.downLast30days) || 0), 0);
  const revisionSentiment = totalUp30 > totalDown30 ? 'Bullish' : totalUp30 < totalDown30 ? 'Bearish' : 'Neutral';
  const sentimentVariant = revisionSentiment === 'Bullish' ? 'gain' : revisionSentiment === 'Bearish' ? 'loss' : 'outline';

  const show = (id) => activeSubView === 'all' || activeSubView === id;

  return (
    <div className="flex flex-col gap-4">
      <Card data-assistant-target="estimates">
        <CardContent className="pt-5">
          <MetricGrid cols={4}>
            <Metric
              label={`EPS · ${periodMeta(nextQtrEps?.period).tag || 'Qtr'}`}
              hint="eps_estimate"
              size="lg"
              value={usd(nextQtrEps?.avg)}
              sub={
                <>
                  <GrowthSub growth={nextQtrEps?.growth} suffix="YoY" />
                  <span className="ml-1.5">{nextQtrEps?.numberOfAnalysts || 0} analysts</span>
                </>
              }
            />
            <Metric
              label={`Revenue · ${periodMeta(nextQtrRev?.period).tag || 'Qtr'}`}
              hint="revenue_estimate"
              size="lg"
              value={big(nextQtrRev?.avg)}
              sub={
                <>
                  <GrowthSub growth={nextQtrRev?.growth} suffix="YoY" />
                  <span className="ml-1.5">{nextQtrRev?.numberOfAnalysts || 0} analysts</span>
                </>
              }
            />
            <Metric
              label={`EPS · ${periodMeta(curYearEps?.period).tag || 'FY'}`}
              hint="eps_estimate"
              size="lg"
              value={usd(curYearEps?.avg)}
              sub={
                growthPct(curYearEps?.growth) != null ? (
                  <GrowthSub growth={curYearEps?.growth} suffix="vs prior FY" />
                ) : (
                  `Prior: ${usd(curYearEps?.yearAgoEps)}`
                )
              }
            />
            <Metric
              label="Revisions · 30d"
              hint="revisions"
              size="lg"
              value={
                <span className="inline-flex items-baseline gap-2">
                  <span className="text-gain">+{totalUp30}</span>
                  <span className="text-base text-loss">−{totalDown30}</span>
                </span>
              }
              sub={<Badge variant={sentimentVariant}>{revisionSentiment}</Badge>}
            />
          </MetricGrid>
        </CardContent>
      </Card>

      <ToggleGroup type="single" size="md" value={activeSubView} onValueChange={setActiveSubView} aria-label="Estimates view">
        {VIEWS.map((v) => (
          <ToggleGroupItem key={v.id} value={v.id}>
            {v.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      {show('eps') && earnings_estimate.length > 0 && (
        <Section title="EPS estimates" hint="eps_estimate">
          <EstimateTable rows={earnings_estimate} kind="eps" />
        </Section>
      )}

      {show('revenue') && revenue_estimate.length > 0 && (
        <Section title="Revenue estimates" hint="revenue_estimate">
          <EstimateTable rows={revenue_estimate} kind="revenue" />
        </Section>
      )}

      {show('revisions') && (eps_trend.length > 0 || eps_revisions.length > 0) && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {eps_trend.length > 0 && (
            <Section title="EPS trend · 90 days" hint="eps_trend">
              <TrendTable rows={eps_trend} />
            </Section>
          )}
          {eps_revisions.length > 0 && (
            <Section title="Revisions" hint="revisions">
              <RevisionsTable rows={eps_revisions} />
            </Section>
          )}
        </div>
      )}

      {show('growth') && growth_estimates.length > 0 && (
        <Section title="Growth vs S&P 500" hint="growth_estimate">
          <GrowthTable rows={growth_estimates} />
        </Section>
      )}
    </div>
  );
}
