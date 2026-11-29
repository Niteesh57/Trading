import { useEffect, useState } from 'react';
import { ArrowUpRight, ExternalLink, FileText, Landmark, Lightbulb, Minus, Newspaper, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrency } from '@/utils/formatters';
import { getTickerInsights } from '@/services/api';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { Hint, InfoHint } from '@/components/shared';

const SCORE_LABELS = {
  innovativeness: 'Innovativeness',
  hiring: 'Hiring',
  sustainability: 'Sustainability',
  insiderSentiments: 'Insider sentiment',
  earningsReports: 'Earnings reports',
  dividends: 'Dividends',
};

const OUTLOOKS = [
  { key: 'short_term', label: 'Short term' },
  { key: 'intermediate_term', label: 'Intermediate' },
  { key: 'long_term', label: 'Long term' },
];

const tone = (text, bull, bear) => (/bull/i.test(text || '') ? bull : /bear/i.test(text || '') ? bear : null);
const directionVariant = (d) => tone(d, 'gain', 'loss') || 'outline';
const ratingVariant = (r) => (/buy|overweight|outperform|strong/i.test(r || '') ? 'gain' : /sell|underweight|underperform/i.test(r || '') ? 'loss' : 'outline');
const valuationVariant = (v) => (/under/i.test(v || '') ? 'gain' : /over/i.test(v || '') ? 'loss' : 'outline');
const pct = (v) => `${Math.round(Math.max(0, Math.min(1, v)) * 100)}%`;
const clampPct = (v) => Math.max(0, Math.min(100, v));

function formatDay(value) {
  if (value == null) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function ExternalAnchor({ href, children, className }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn('inline-flex items-center gap-1 underline-offset-2 hover:underline', className)}>
      {children}
    </a>
  );
}

function Section({ title, hint, source, icon: Icon, children }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b pb-2">
        <h3 className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
          {Icon && <Icon className="size-3.5 text-muted-foreground" />}
          {hint ? <Hint id={hint}>{title}</Hint> : title}
        </h3>
        {source && <span className="text-[11px] text-muted-foreground">{source}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, hint, children, sub }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-muted/30 p-3">
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{hint ? <Hint id={hint}>{label}</Hint> : label}</span>
      <span className="flex min-h-7 items-center font-mono text-lg font-semibold tabular-nums">{children}</span>
      {sub && <span className="text-[11px] text-muted-foreground">{sub}</span>}
    </div>
  );
}

/* ── Technical outlook ─────────────────────────────────────────────────── */

function EvidenceMeter({ score, direction }) {
  const filled = Math.max(0, Math.min(4, Math.round(score || 0)));
  const color = tone(direction, 'bg-gain', 'bg-loss') || 'bg-foreground/40';
  return (
    <div className="flex gap-1" role="img" aria-label={`Evidence ${filled} of 4`}>
      {[1, 2, 3, 4].map((i) => (
        <span key={i} className={cn('h-1.5 flex-1 rounded-full', i <= filled ? color : 'bg-muted')} />
      ))}
    </div>
  );
}

function DirectionIcon({ direction, className }) {
  if (/bull/i.test(direction || '')) return <TrendingUp className={className} />;
  if (/bear/i.test(direction || '')) return <TrendingDown className={className} />;
  return <Minus className={className} />;
}

function OutlookTile({ label, outlook }) {
  const accent = tone(outlook.direction, 'border-t-gain', 'border-t-loss') || 'border-t-border';
  return (
    <div className={cn('flex min-w-0 flex-col gap-3 rounded-lg border border-t-2 bg-card p-3.5', accent)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Badge variant={directionVariant(outlook.direction)} className="gap-1">
          <DirectionIcon direction={outlook.direction} className="size-3" />
          {outlook.direction}
        </Badge>
      </div>
      <div className="flex flex-col gap-1.5">
        <EvidenceMeter score={outlook.score} direction={outlook.direction} />
        <span className="text-xs font-medium">
          <Hint id="insights_evidence">{outlook.score_description}</Hint>
        </span>
      </div>
      {outlook.state && <p className="text-xs leading-relaxed text-muted-foreground">{outlook.state}</p>}
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t pt-2.5 text-[11px] text-muted-foreground">
        <span>
          <Hint id="insights_sector_index">Sector</Hint>: <span className="font-medium text-foreground">{outlook.sector_direction || '—'}</span>
        </span>
        <span>
          Index: <span className="font-medium text-foreground">{outlook.index_direction || '—'}</span>
        </span>
      </div>
    </div>
  );
}

/* ── Price levels ──────────────────────────────────────────────────────── */

function LevelsTrack({ levels, price }) {
  const points = [
    { key: 'stop', label: 'Stop', value: levels.stop_loss, dot: 'bg-loss' },
    { key: 'support', label: 'Support', value: levels.support, dot: 'bg-gain' },
    { key: 'price', label: 'Price', value: price, dot: 'bg-foreground' },
    { key: 'resistance', label: 'Resistance', value: levels.resistance, dot: 'bg-chart-3' },
  ].filter((p) => typeof p.value === 'number');
  if (points.length < 2) return null;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const at = (v) => clampPct(((v - min) / span) * 100);
  const lo = typeof levels.support === 'number' ? at(levels.support) : null;
  const hi = typeof levels.resistance === 'number' ? at(levels.resistance) : null;

  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 px-4 py-3">
      <div className="relative mx-1 my-3 h-2 rounded-full bg-muted">
        {lo != null && hi != null && <div className="absolute inset-y-0 left-(--lo) w-(--w) rounded-full bg-foreground/15" style={{ '--lo': `${lo}%`, '--w': `${Math.max(hi - lo, 0)}%` }} />}
        {points.map((p) => (
          <span
            key={p.key}
            title={`${p.label}: ${formatCurrency(p.value)}`}
            className={cn(
              'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card left-(--at)',
              p.key === 'price' ? 'size-4 ring-2 ring-foreground/30' : 'size-3',
              p.dot
            )}
            style={{ '--at': `${at(p.value)}%` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {points
          .slice()
          .sort((a, b) => a.value - b.value)
          .map((p) => (
            <span key={p.key} className="inline-flex items-center gap-1.5">
              <span className={cn('size-2 rounded-full', p.dot)} />
              {p.label} <span className="font-mono text-foreground tabular-nums">{formatCurrency(p.value)}</span>
            </span>
          ))}
      </div>
    </div>
  );
}

/* ── Company scores ────────────────────────────────────────────────────── */

function ScoreRow({ label, company, sector }) {
  return (
    <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2.75rem] items-center gap-3 text-xs">
      <span className="truncate text-muted-foreground">{label}</span>
      <div className="relative h-2 rounded-full bg-muted">
        <div className="h-full w-(--w) rounded-full bg-chart-1" style={{ '--w': pct(company) }} />
        {sector != null && (
          <span className="absolute top-1/2 left-(--at) h-3.5 w-0.5 -translate-y-1/2 rounded-full bg-foreground/70" style={{ '--at': pct(sector) }} title={`Sector: ${pct(sector)}`} />
        )}
      </div>
      <span className="text-right font-mono font-medium tabular-nums">{pct(company)}</span>
    </div>
  );
}

/* ── Bull / bear ───────────────────────────────────────────────────────── */

function CasePanel({ title, items, icon: Icon, variant }) {
  if (!items?.length) return null;
  const bull = variant === 'bull';
  return (
    <div className={cn('flex min-w-0 flex-col gap-3 rounded-lg border p-4', bull ? 'border-gain/30 bg-gain/5' : 'border-loss/30 bg-loss/5')}>
      <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase', bull ? 'text-gain' : 'text-loss')}>
        <Icon className="size-4" /> {title}
      </span>
      <ul className="flex flex-col gap-3">
        {items.map((t, i) => (
          <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed">
            <span className={cn('mt-2 size-1.5 shrink-0 rounded-full', bull ? 'bg-gain' : 'bg-loss')} />
            <span className="text-foreground/85">{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── Reports, filings, news ────────────────────────────────────────────── */

function ReportRow({ report, symbol }) {
  const [open, setOpen] = useState(false);
  const long = (report.summary || '').length > 220;
  const others = (report.tickers || []).filter((t) => t !== symbol);
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {report.provider && <Badge variant="secondary">{report.provider}</Badge>}
        {report.type && <Badge variant="outline">{report.type}</Badge>}
        {formatDay(report.date) && <span className="text-[11px] text-muted-foreground">{formatDay(report.date)}</span>}
      </div>
      <h4 className="text-sm leading-snug font-semibold">
        {report.url ? (
          <ExternalAnchor href={report.url} className="text-foreground">
            {report.title}
            <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
          </ExternalAnchor>
        ) : (
          report.title
        )}
      </h4>
      {report.summary && (
        <p className={cn('max-w-4xl text-[13px] leading-relaxed text-muted-foreground', !open && 'line-clamp-3')}>{report.summary}</p>
      )}
      {others.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] text-muted-foreground">Also covers</span>
          {others.slice(0, 8).map((t) => (
            <Badge key={t} variant="outline" className="font-mono">
              {t}
            </Badge>
          ))}
          {others.length > 8 && <span className="text-[11px] text-muted-foreground">+{others.length - 8}</span>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {long && (
          <Button variant="ghost" size="xs" className="-ml-2 text-muted-foreground" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? 'Show less' : 'Show more'}
          </Button>
        )}
        {report.url && (
          <ExternalAnchor href={report.url} className="text-xs font-medium text-foreground">
            Read the full report <ExternalLink className="size-3" />
          </ExternalAnchor>
        )}
      </div>
    </li>
  );
}

function FilingRow({ filing }) {
  return (
    <li>
      <a
        href={filing.url}
        target="_blank"
        rel="noopener noreferrer"
        className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 p-3 text-[13px] outline-none hover:bg-accent focus-visible:bg-accent"
      >
        <Badge variant="outline" className="justify-center font-mono">
          {filing.form_type}
        </Badge>
        <span className="min-w-0">
          <span className="block truncate font-medium">{filing.title?.replace(/^[^:]+:\s*/, '') || filing.description}</span>
          {filing.description && <span className="block truncate text-xs text-muted-foreground">{filing.description}</span>}
        </span>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          {formatDay(filing.date)}
          <ExternalLink className="size-3" />
        </span>
      </a>
    </li>
  );
}

function InsightsBody({ data, symbol, currentPrice }) {
  const { outlook, key_levels: levels, valuation, recommendation: rec, company_scores: scores, thesis, reports, developments, filings } = data;
  const outlooks = outlook ? OUTLOOKS.filter((o) => outlook[o.key]) : [];
  const price = typeof currentPrice === 'number' && currentPrice > 0 ? currentPrice : null;
  const upside = rec?.target_price != null && price ? (rec.target_price / price - 1) * 100 : null;
  const snapshotSource = [levels?.provider, rec?.provider].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ');
  const hasSnapshot = Boolean(levels || valuation || rec);

  return (
    <div className="flex flex-col gap-8">
      {hasSnapshot && (
        <Section title="Analyst view and key levels" hint="insights_levels" source={snapshotSource}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {rec?.rating && (
              <Stat label="Rating" hint="insights_rating" sub={rec.provider}>
                <Badge variant={ratingVariant(rec.rating)} className="px-2.5 py-1 font-sans text-sm">
                  {rec.rating}
                </Badge>
              </Stat>
            )}
            {rec?.target_price != null && (
              <Stat
                label="Target price"
                hint="insights_target"
                sub={
                  upside != null ? (
                    <span className={upside >= 0 ? 'text-gain' : 'text-loss'}>
                      {upside >= 0 ? '+' : ''}
                      {upside.toFixed(1)}% vs current price
                    </span>
                  ) : undefined
                }
              >
                {formatCurrency(rec.target_price)}
              </Stat>
            )}
            {valuation && (
              <Stat
                label="Valuation"
                hint="insights_valuation"
                sub={[valuation.discount && `${valuation.discount} vs fair value`, valuation.relative_value].filter(Boolean).join(' · ') || undefined}
              >
                <Badge variant={valuationVariant(valuation.description)} className="px-2.5 py-1 font-sans text-sm">
                  {valuation.description}
                </Badge>
              </Stat>
            )}
            {levels?.stop_loss != null && (
              <Stat label="Stop loss" hint="insights_stop_loss" sub="Suggested exit level">
                {formatCurrency(levels.stop_loss)}
              </Stat>
            )}
          </div>
          {levels && <LevelsTrack levels={levels} price={price} />}
          {levels && (
            <div className="grid grid-cols-2 gap-3">
              {levels.support != null && (
                <Stat label="Support" hint="insights_support">
                  <span className="text-gain">{formatCurrency(levels.support)}</span>
                </Stat>
              )}
              {levels.resistance != null && (
                <Stat label="Resistance" hint="insights_resistance">
                  {formatCurrency(levels.resistance)}
                </Stat>
              )}
            </div>
          )}
        </Section>
      )}

      {outlooks.length > 0 && (
        <Section title="Technical outlook" hint="insights_outlook" source={outlook.provider}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {outlooks.map((o) => (
              <OutlookTile key={o.key} label={o.label} outlook={outlook[o.key]} />
            ))}
          </div>
        </Section>
      )}

      {thesis && (
        <Section title="Bull and bear case" hint="insights_thesis" source={[thesis.provider, formatDay(thesis.published)].filter(Boolean).join(' · ')}>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <CasePanel title="Bull case" items={thesis.bull} icon={TrendingUp} variant="bull" />
            <CasePanel title="Bear case" items={thesis.bear} icon={TrendingDown} variant="bear" />
          </div>
        </Section>
      )}

      {scores?.metrics?.length > 0 && (
        <Section title="Company scores" hint="insights_scores" source={scores.sector ? `Line = ${scores.sector} sector` : undefined}>
          <div className="grid grid-cols-1 gap-x-10 gap-y-3 md:grid-cols-2">
            {scores.metrics.map((m) => (
              <ScoreRow key={m.key} label={SCORE_LABELS[m.key] || m.key} company={m.company} sector={m.sector} />
            ))}
          </div>
        </Section>
      )}

      {reports?.length > 0 && (
        <Section title="Research reports" hint="insights_reports" icon={FileText} source="Opens on Yahoo Finance">
          <ul className="flex flex-col divide-y rounded-lg border">
            {reports.map((r, i) => (
              <ReportRow key={r.url || i} report={r} symbol={symbol} />
            ))}
          </ul>
        </Section>
      )}

      {filings?.length > 0 && (
        <Section title="Recent SEC filings" icon={Landmark} source="Opens on Yahoo Finance">
          <ul className="flex flex-col divide-y overflow-hidden rounded-lg border">
            {filings.map((f) => (
              <FilingRow key={f.url} filing={f} />
            ))}
          </ul>
        </Section>
      )}

      {developments?.length > 0 && (
        <Section title="Significant developments" hint="insights_developments" icon={Newspaper}>
          <ul className="flex flex-col gap-2.5">
            {developments.map((d, i) => (
              <li key={i} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-3 text-[13px]">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">{d.date || ''}</span>
                <span className="leading-snug">{d.headline}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/** "Insights" card for the stock Overview tab (Yahoo Finance insights: Trading Central, Argus, Morningstar). */
export default function InsightsSection({ symbol, currentPrice }) {
  const [state, setState] = useState({ symbol: null, data: null, error: false });

  useEffect(() => {
    if (!symbol) return undefined;
    const controller = new AbortController();
    getTickerInsights(symbol, controller.signal)
      .then((data) => !controller.signal.aborted && setState({ symbol, data, error: false }))
      .catch((e) => {
        if (e?.name !== 'AbortError' && !controller.signal.aborted) setState({ symbol, data: null, error: true });
      });
    return () => controller.abort();
  }, [symbol]);

  const ready = state.symbol === symbol;
  const data = ready ? state.data : null;

  return (
    <Card data-assistant-target="insights" aria-busy={!ready}>
      <CardHeader>
        <CardTitle>
          <span className="inline-flex items-center gap-2">
            <Lightbulb className="size-4" /> Insights
            <InfoHint id="insights_card" />
          </span>
        </CardTitle>
        {data?.has_insights && (
          <span className="text-[11px] text-muted-foreground">
            Third-party research via{' '}
            {data.source_url ? (
              <ExternalAnchor href={data.source_url} className="font-medium text-foreground">
                Yahoo Finance <ExternalLink className="size-3" />
              </ExternalAnchor>
            ) : (
              'Yahoo Finance'
            )}
          </span>
        )}
      </CardHeader>
      <CardContent>
        {!ready ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 rounded-lg" />
              ))}
            </div>
            <Skeleton className="h-28 rounded-lg" />
          </div>
        ) : data?.has_insights ? (
          <InsightsBody data={data} symbol={symbol} currentPrice={currentPrice} />
        ) : (
          <p className="text-[13px] text-muted-foreground">
            {state.error || data?.error ? 'Insights are unavailable right now. Try again later.' : `No third-party insights are published for ${symbol}.`}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
