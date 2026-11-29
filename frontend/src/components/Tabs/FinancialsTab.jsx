import { memo, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { formatLargeNumber, formatPercent } from '@/utils/formatters';
import { getFinancialMetricTrend } from '@/utils/financialMetricsUtils';
import { cn } from '@/lib/utils';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/misc';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, Hint, InfoHint, Metric, MetricGrid, SkeletonRows } from '@/components/shared';
import { lineItemHint } from './parts/lineItemHints';
import { isNum } from './parts/format';

import { useStockReport } from '../Assistant/surfaces';
import { financialReport, financialTarget } from '../Assistant/stockReports';

const STATEMENTS = [
  { value: 'income_statement', label: 'Income statement' },
  { value: 'balance_sheet', label: 'Balance sheet' },
  { value: 'cash_flow', label: 'Cash flow' },
];

function readPref(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

/** Latest value of the first line item whose name matches one of `names` (case-insensitive). */
function latestValue(statement, names) {
  if (!statement?.metrics?.length || !statement.periods?.length) return null;
  const wanted = names.map((n) => n.toLowerCase());
  const row = statement.metrics.find((m) => wanted.includes(String(m.name).toLowerCase()));
  if (!row) return null;
  const v = row.values?.[statement.periods[0]];
  return isNum(v) ? Number(v) : null;
}

function ratio(a, b) {
  return a != null && b ? a / b : null;
}

function KeyStats({ financials, timeframe }) {
  const stats = useMemo(() => {
    const inc = financials.income_statement?.[timeframe];
    const bal = financials.balance_sheet?.[timeframe];
    const cf = financials.cash_flow?.[timeframe];
    const revenue = latestValue(inc, ['Total Revenue', 'Operating Revenue']);
    const gross = latestValue(inc, ['Gross Profit']);
    const opInc = latestValue(inc, ['Operating Income']);
    const net = latestValue(inc, ['Net Income', 'Net Income Common Stockholders']);
    const eps = latestValue(inc, ['Diluted EPS', 'Basic EPS']);
    const fcf = latestValue(cf, ['Free Cash Flow']);
    const debt = latestValue(bal, ['Total Debt']);
    const equity = latestValue(bal, ['Stockholders Equity', 'Common Stock Equity']);
    const pct = (r) => (r != null ? formatPercent(r * 100, false) : null);
    return [
      { label: 'Revenue', hint: 'revenue', value: revenue != null ? formatLargeNumber(revenue) : null },
      { label: 'Gross margin', hint: 'gross_margin', value: pct(ratio(gross, revenue)) },
      { label: 'Operating margin', hint: 'operating_margin', value: pct(ratio(opInc, revenue)) },
      { label: 'Net margin', hint: 'net_margin', value: pct(ratio(net, revenue)) },
      { label: 'EPS', hint: 'eps', value: eps != null ? `$${eps.toFixed(2)}` : null },
      { label: 'Free cash flow', hint: 'free_cash_flow', value: fcf != null ? formatLargeNumber(fcf) : null },
      { label: 'ROE', hint: 'roe', value: pct(ratio(net, equity)) },
      { label: 'Debt / Equity', hint: 'debt_equity', value: debt != null && equity ? (debt / equity).toFixed(2) : null },
    ].filter((s) => s.value != null);
  }, [financials, timeframe]);

  if (stats.length === 0) return null;
  const period = financials.income_statement?.[timeframe]?.periods?.[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Latest {timeframe === 'annual' ? 'year' : 'quarter'}</CardTitle>
        {period && <span className="font-mono text-xs text-muted-foreground">{period}</span>}
      </CardHeader>
      <CardContent>
        <MetricGrid cols={4}>
          {stats.map((s) => (
            <Metric key={s.label} label={s.label} hint={s.hint} value={s.value} />
          ))}
        </MetricGrid>
      </CardContent>
    </Card>
  );
}

const TrendArrow = memo(function TrendArrow({ trend, prevPeriod }) {
  const good = trend.sentiment === 'beneficial';
  const Icon = trend.direction === 'up' ? ArrowUp : ArrowDown;
  const pct = trend.pctChange != null ? ` (${trend.pctChange > 0 ? '+' : ''}${trend.pctChange.toFixed(1)}%)` : '';
  return (
    <Hint label={trend.label} body={`vs ${prevPeriod}: ${trend.delta > 0 ? '+' : ''}${formatLargeNumber(trend.delta)}${pct}`}>
      <span
        className={cn(
          'inline-flex size-4 shrink-0 cursor-help items-center justify-center rounded-full',
          good ? 'bg-gain-soft text-gain' : 'bg-loss-soft text-loss'
        )}
      >
        <Icon className="size-2.5" strokeWidth={3} />
      </span>
    </Hint>
  );
});

function StatementTable({ statementType, timeframe, comparisonMode, periods, metrics }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="sticky left-0 z-10 min-w-40 bg-muted pl-5 sm:min-w-56">Line item</TableHead>
          {periods.map((p) => (
            <TableHead key={p} numeric className="min-w-32 last:pr-5">
              {p}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {metrics.map((m) => {
          const hintId = lineItemHint(m.name);
          return (
            <TableRow key={m.name} className="group/row">
              <TableCell className="sticky left-0 z-10 bg-card pl-5 font-medium group-hover/row:bg-muted">
                {hintId ? <Hint id={hintId}>{m.name}</Hint> : m.name}
              </TableCell>
              {periods.map((p, pIdx) => {
                const val = m.values?.[p];
                // Quarterly + YoY compares 4 quarters back; otherwise the adjacent prior period.
                const prevPeriod = timeframe === 'quarterly' && comparisonMode === 'yoy' ? periods[pIdx + 4] : periods[pIdx + 1];
                const prevVal = prevPeriod ? m.values?.[prevPeriod] : undefined;
                const trend = getFinancialMetricTrend(m.name, val, prevVal, statementType);
                return (
                  <TableCell key={p} data-assistant-target={financialTarget(statementType, m.name, p)} numeric className="last:pr-5">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      {val !== null && val !== undefined ? formatLargeNumber(val) : '—'}
                      {trend ? <TrendArrow trend={trend} prevPeriod={prevPeriod} /> : <span className="size-4 shrink-0" />}
                    </span>
                  </TableCell>
                );
              })}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

export default function FinancialsTab({ financials, loading }) {
  const [statementType, setStatementType] = useState(() => readPref('quantpulse_financials_statement', 'income_statement'));
  const [timeframe, setTimeframe] = useState(() => readPref('quantpulse_financials_timeframe', 'quarterly'));
  const [comparisonMode, setComparisonMode] = useState(() => readPref('quantpulse_financials_comparison', 'sequential'));

  function revealReport(target) {
    const statement = STATEMENTS.find(s => target.startsWith('fin_' + s.value + '_'));
    if (!statement) return false;
    setTimeframe('annual');
    setStatementType(statement.value);
    return true;
  }
  function prepareReport(q) {
    setTimeframe('annual');
    if (q.statement) setStatementType(q.statement);
  }
  useStockReport('financials', financials, loading, q => financialReport(financials, q), revealReport, prepareReport,
    q => timeframe === 'annual' && (!q.statement || q.statement === statementType));

  useEffect(() => {
    try {
      localStorage.setItem('quantpulse_financials_statement', statementType);
      localStorage.setItem('quantpulse_financials_timeframe', timeframe);
      localStorage.setItem('quantpulse_financials_comparison', comparisonMode);
    } catch {
      /* storage unavailable */
    }
  }, [statementType, timeframe, comparisonMode]);

  if (loading) {
    return (
      <div role="status" aria-label="Loading financial statements" aria-busy="true" className="flex flex-col gap-4">
        <div className="flex flex-wrap justify-between gap-3">
          <Skeleton className="h-8 w-80 max-w-full" />
          <Skeleton className="h-8 w-48" />
        </div>
        <Card className="p-5">
          <SkeletonRows rows={8} />
        </Card>
      </div>
    );
  }

  if (!financials) {
    return <Card data-assistant-target="financials"><EmptyState title="Financial statements unavailable" description="Statements could not be loaded. Reopen this tab to try again." /></Card>;
  }

  const currentStatement = financials[statementType]?.[timeframe] || { periods: [], metrics: [] };
  const { periods = [], metrics = [] } = currentStatement;
  const earningsHistory = financials.earnings_history || [];
  const statementLabel = STATEMENTS.find((s) => s.value === statementType)?.label;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleGroup type="single" size="md" value={statementType} onValueChange={setStatementType} aria-label="Statement">
          {STATEMENTS.map((s) => (
            <Hint key={s.value} id={s.value}>
              <ToggleGroupItem value={s.value}>{s.label}</ToggleGroupItem>
            </Hint>
          ))}
        </ToggleGroup>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" size="md" value={timeframe} onValueChange={setTimeframe} aria-label="Period">
            <ToggleGroupItem value="quarterly">Quarterly</ToggleGroupItem>
            <ToggleGroupItem value="annual">Annual</ToggleGroupItem>
          </ToggleGroup>
          {timeframe === 'quarterly' && (
            <Hint id="compare_period">
              <ToggleGroup type="single" size="md" value={comparisonMode} onValueChange={setComparisonMode} aria-label="Compare against">
                <ToggleGroupItem value="sequential">vs prior qtr</ToggleGroupItem>
                <ToggleGroupItem value="yoy">vs prior year</ToggleGroupItem>
              </ToggleGroup>
            </Hint>
          )}
        </div>
      </div>

      <KeyStats financials={financials} timeframe={timeframe} />

      <Card data-assistant-target="financials" className="overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-1.5">
            <Hint id={statementType}>{statementLabel}</Hint>
            <InfoHint id="trend_arrow" />
          </CardTitle>
          <CardAction>
            <Badge variant="outline">USD · {periods.length} periods</Badge>
          </CardAction>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {metrics.length === 0 ? (
            <EmptyState title="No statement data for this period" />
          ) : (
            <StatementTable
              statementType={statementType}
              timeframe={timeframe}
              comparisonMode={comparisonMode}
              periods={periods}
              metrics={metrics}
            />
          )}
        </CardContent>
      </Card>

      {earningsHistory.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              <Hint id="earnings_history">Earnings history</Hint>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Quarter</TableHead>
                  <TableHead numeric>
                    <Hint id="eps_estimate">Estimate</Hint>
                  </TableHead>
                  <TableHead numeric>
                    <Hint id="eps_actual">Reported</Hint>
                  </TableHead>
                  <TableHead numeric className="pr-5">
                    <Hint id="eps_surprise">Surprise</Hint>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {earningsHistory.slice(0, 8).map((eh, i) => {
                  const surprise = eh.surprisePercent ?? eh.surprise_percent;
                  const isBeat = (surprise || 0) >= 0;
                  return (
                    <TableRow key={i}>
                      <TableCell className="pl-5 font-medium">{eh.index || eh.quarter || eh.period || `Q${i + 1}`}</TableCell>
                      <TableCell numeric>{eh.epsEstimate !== undefined ? `$${Number(eh.epsEstimate).toFixed(2)}` : '—'}</TableCell>
                      <TableCell numeric className="font-semibold">
                        {eh.epsActual !== undefined ? `$${Number(eh.epsActual).toFixed(2)}` : '—'}
                      </TableCell>
                      <TableCell numeric className="pr-5">
                        {surprise !== null && surprise !== undefined ? (
                          <Badge variant={isBeat ? 'gain' : 'loss'} className="font-mono">
                            {formatPercent(surprise * 100)} {isBeat ? 'Beat' : 'Miss'}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
