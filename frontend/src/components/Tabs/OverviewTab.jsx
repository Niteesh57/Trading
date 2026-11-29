import { useEffect, useState } from 'react';
import { ExternalLink, Globe, MapPin, Users } from 'lucide-react';
import { formatCurrency, formatLargeNumber, formatVolume } from '@/utils/formatters';
import { getTickerCalendarEvents } from '@/services/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress, Skeleton } from '@/components/ui/misc';
import { Hint, Metric, MetricGrid } from '@/components/shared';
import { dividendYieldRatio, fmtNum, fmtRatioPct } from './parts/format';
import { verdictVariant } from './parts/ratings';
import InsightsSection from './parts/InsightsSection';

import { useStockReport } from '../Assistant/surfaces';
import { statisticsReport, statTarget } from '../Assistant/stockReports';

function StatRow({ label, hint, value }) {
  return (
    <div data-assistant-target={statTarget(hint)} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4 border-b border-dashed py-2.5 last:border-0">
      <span className="truncate text-[13px] text-muted-foreground">{hint ? <Hint id={hint}>{label}</Hint> : label}</span>
      <span className="text-right font-mono text-[13px] font-semibold tabular-nums">{value ?? '—'}</span>
    </div>
  );
}

function StatGroup({ title, rows }) {
  return (
    <div className="flex min-w-0 flex-col rounded-lg border bg-muted/30 px-4 pt-3 pb-1">
      <span className="mb-1 text-xs font-semibold tracking-wide text-foreground/70 uppercase">{title}</span>
      {rows.map((r) => (
        <StatRow key={r.label} {...r} />
      ))}
    </div>
  );
}

const usd = (v) => (v ? `$${Number(v).toFixed(2)}` : '—');
const range = (lo, hi) => (lo ? `${formatCurrency(lo)} – ${formatCurrency(hi)}` : '—');

function statisticGroups(overview) {
  return [
    {
      title: 'Valuation',
      rows: [
        { label: 'Market cap', hint: 'market_cap', value: formatLargeNumber(overview.marketCap) },
        { label: 'Enterprise value', hint: 'enterprise_value', value: formatLargeNumber(overview.enterpriseValue) },
        { label: 'Trailing P/E', hint: 'pe_ratio', value: overview.trailingPE ? fmtNum(overview.trailingPE) : '—' },
        { label: 'Forward P/E', hint: 'forward_pe', value: overview.forwardPE ? fmtNum(overview.forwardPE) : '—' },
        { label: 'PEG ratio', hint: 'peg_ratio', value: overview.pegRatio ? fmtNum(overview.pegRatio) : '—' },
        {
          label: 'Price / Sales',
          hint: 'ps_ratio',
          value: overview.priceToSalesTrailing12Months ? fmtNum(overview.priceToSalesTrailing12Months) : '—',
        },
        { label: 'Price / Book', hint: 'pb_ratio', value: overview.priceToBook ? fmtNum(overview.priceToBook) : '—' },
      ],
    },
    {
      title: 'Trading',
      rows: [
        { label: 'Previous close', hint: 'prev_close', value: formatCurrency(overview.previousClose) },
        { label: 'Open', hint: 'open', value: formatCurrency(overview.open) },
        { label: 'Day range', hint: 'day_range', value: range(overview.dayLow, overview.dayHigh) },
        { label: '52W range', hint: 'week52_range', value: range(overview.fiftyTwoWeekLow, overview.fiftyTwoWeekHigh) },
        { label: '50-day avg', hint: 'sma50', value: formatCurrency(overview.fiftyDayAverage) },
        { label: '200-day avg', hint: 'sma200', value: formatCurrency(overview.twoHundredDayAverage) },
        { label: 'Avg volume (3M)', hint: 'avg_volume', value: formatVolume(overview.averageVolume) },
      ],
    },
    {
      title: 'Shares',
      rows: [
        { label: 'Shares outstanding', hint: 'shares_outstanding', value: formatVolume(overview.sharesOutstanding) },
        { label: 'Float', hint: 'float', value: formatVolume(overview.floatShares) },
        { label: 'Short ratio', hint: 'short_ratio', value: overview.shortRatio ? fmtNum(overview.shortRatio) : '—' },
        { label: 'Beta (5Y)', hint: 'beta', value: overview.beta ? fmtNum(overview.beta) : '—' },
        { label: 'EPS (TTM)', hint: 'eps', value: usd(overview.trailingEps) },
        { label: 'Forward EPS', hint: 'eps_estimate', value: usd(overview.forwardEps) },
        { label: 'Revenue (TTM)', hint: 'revenue', value: formatLargeNumber(overview.revenue) },
      ],
    },
    {
      title: 'Dividends & profitability',
      rows: [
        { label: 'Annual dividend', hint: 'dividend_rate', value: overview.dividendRate ? formatCurrency(overview.dividendRate) : '—' },
        { label: 'Dividend yield', hint: 'dividend_yield', value: fmtRatioPct(dividendYieldRatio(overview)) },
        { label: 'Payout ratio', hint: 'payout_ratio', value: overview.payoutRatio ? fmtRatioPct(overview.payoutRatio) : '—' },
        { label: 'Profit margin', hint: 'net_margin', value: overview.profitMargins ? fmtRatioPct(overview.profitMargins) : '—' },
        {
          label: 'Operating margin',
          hint: 'operating_margin',
          value: overview.operatingMargins ? fmtRatioPct(overview.operatingMargins) : '—',
        },
        { label: 'ROE', hint: 'roe', value: overview.returnOnEquity ? fmtRatioPct(overview.returnOnEquity) : '—' },
        { label: 'ROA', hint: 'roa', value: overview.returnOnAssets ? fmtRatioPct(overview.returnOnAssets) : '—' },
      ],
    },
  ];
}

export default function OverviewTab({ overview, historyData }) {
  const [tickerCalendar, setTickerCalendar] = useState(null);
  const [loadingCalendar, setLoadingCalendar] = useState(false);

  useEffect(() => {
    if (!overview?.symbol) return;
    let isMounted = true;
    setLoadingCalendar(true);
    getTickerCalendarEvents(overview.symbol)
      .then((data) => {
        if (isMounted) setTickerCalendar(data);
      })
      .catch((err) => console.error('Error fetching ticker calendar:', err))
      .finally(() => {
        if (isMounted) setLoadingCalendar(false);
      });
    return () => {
      isMounted = false;
    };
  }, [overview?.symbol]);

  const groups = overview ? statisticGroups(overview) : [];
  useStockReport('statistics', overview, false, () => statisticsReport(groups));
  if (!overview) return null;

  const signals = historyData?.signals || {};
  const verdict = signals.summary || 'NEUTRAL';
  const score = signals.score ?? 50;



  const events = tickerCalendar?.upcoming_events || [];
  const description = overview.description || overview.summary || overview.longBusinessSummary;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>
            <Hint id="technical_summary">Technical summary</Hint>
          </CardTitle>
          <Badge variant={verdictVariant(verdict)} className="text-xs">
            {verdict}
          </Badge>
        </CardHeader>
        <CardContent>
          <MetricGrid cols={4}>
            <Metric
              label="Score"
              hint="technical_summary"
              value={`${score} / 100`}
              sub={<Progress value={score} className="mt-1" />}
            />
            <Metric
              data-assistant-target="rsi" label="RSI (14)"
              hint="rsi"
              value={Number.isFinite(signals.rsi_value) ? signals.rsi_value.toFixed(1) : '—'}
              sub={signals.rsi_status || 'Neutral'}
            />
            <Metric data-assistant-target="ma" label="MA trend" hint="trend" value={signals.ma_status || '—'} valueClassName="font-sans" />
            <Metric data-assistant-target="macd" label="MACD" hint="macd" value={signals.macd_status || '—'} valueClassName="font-sans" />
          </MetricGrid>
        </CardContent>
      </Card>

      <Card data-assistant-target="statistics">
        <CardHeader>
          <CardTitle>Key statistics</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 2xl:grid-cols-4">
            {groups.map((g) => (
              <StatGroup key={g.title} title={g.title} rows={g.rows} />
            ))}
          </div>
        </CardContent>
      </Card>

      <Card data-assistant-target="stock_events" aria-busy={loadingCalendar}>
        <CardHeader>
          <CardTitle>Upcoming events</CardTitle>
        </CardHeader>
        <CardContent>
          {events.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {events.map((ev, idx) => (
                <div key={idx} className="flex flex-col gap-1.5 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={ev.event_type === 'dividend' ? 'gain' : 'outline'} className="capitalize">
                      {ev.badge || ev.event_type}
                    </Badge>
                    {ev.status && <span className="text-[11px] text-muted-foreground">{ev.status}</span>}
                  </div>
                  <span className="text-[13px] font-medium">{ev.title}</span>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {ev.date}
                    {ev.time ? ` · ${ev.time}` : ''}
                  </span>
                  {ev.description && <p className="text-xs text-muted-foreground">{ev.description}</p>}
                </div>
              ))}
            </div>
          ) : loadingCalendar ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
              <Skeleton className="h-24 rounded-lg" />
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">No upcoming earnings or dividend dates.</p>
          )}
        </CardContent>
      </Card>

      <InsightsSection symbol={overview.symbol} currentPrice={overview.currentPrice} />

      <Card>
        <CardHeader>
          <CardTitle>About {overview.name}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            {overview.sector && (
              <Badge variant="outline">
                <Hint id="sector">Sector</Hint>: {overview.sector}
              </Badge>
            )}
            {overview.industry && <Badge variant="outline">Industry: {overview.industry}</Badge>}
            {overview.fullTimeEmployees && (
              <Badge variant="outline">
                <Users /> {formatVolume(overview.fullTimeEmployees)} employees
              </Badge>
            )}
            {overview.city && (
              <Badge variant="outline">
                <MapPin /> {overview.city}, {overview.state || overview.country}
              </Badge>
            )}
            {overview.website && (
              <Badge variant="outline" asChild>
                <a href={overview.website} target="_blank" rel="noopener noreferrer" className="hover:bg-accent hover:text-foreground">
                  <Globe /> Website <ExternalLink />
                </a>
              </Badge>
            )}
          </div>
          <p className="w-full text-sm leading-relaxed text-muted-foreground xl:columns-2 xl:gap-10">
            {description || 'No company description available.'}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
