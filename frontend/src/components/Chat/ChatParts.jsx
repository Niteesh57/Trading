import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useElapsed } from './useElapsed';
import {
  Activity, ArrowDown, ArrowUp, ArrowUpDown, Brain, ChevronLeft, ChevronRight, Briefcase, Gauge, Layers, LineChart as LineChartIcon, Wallet, ChevronsUp, CircleAlert, CircleCheck, Database, FlaskConical,
  CalendarDays, FileText, Hourglass, Info, LayoutGrid, ListChecks, Newspaper, Ruler, Scale, ScanLine, ShieldAlert, Sheet, Sparkles, Spline, Star, TrendingUp, Trophy, Users, Wrench,
} from 'lucide-react';
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from 'recharts';
import { LevelsPanel } from './LevelsChart';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle } from '@/components/ui/code-block';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle,
} from '@/components/ui/trace';
import { cn } from '@/lib/utils';
import { clock, describeInput, formatCell, inlineTokens, isSigned, linkSymbols, mergeSeries, numericCell, parseBlocks, sortRows, splitFact, toCsv, toolLabel } from './format';

const LONG_JOB_SECONDS = 20;

const TOOL_ICONS = {
  market_movers: TrendingUp,
  gap_scan: ChevronsUp,
  indicator_values: Activity,
  indicator_screen: Activity,
  rsi_scan: Activity,
  backtest_strategy: FlaskConical,
  list_strategies: ListChecks,
  period_returns: TrendingUp,
  best_picks: Sparkles,
  compare_stocks: Scale,
  price_scan: ScanLine,
  sector_performance: LayoutGrid,
  stock_snapshot: FileText,
  market_news: Newspaper,
  market_events: CalendarDays,
  my_watchlist: Star,
  investor_holdings: Users,
  strategy_rankings: Trophy,
  macd_scan: Activity,
  bollinger_scan: Activity,
  adx_scan: Gauge,
  options_chain: Layers,
  best_options: Layers,
  my_positions: Briefcase,
  my_pnl: Wallet,
  portfolio_performance: LineChartIcon,
  portfolio_risk: ShieldAlert,
  level_analysis: Ruler,
  ma_analysis: Spline,
};
function ToolGlyph({ name, className }) {
  const Glyph = TOOL_ICONS[name] || Wrench;
  return <Glyph className={className} aria-hidden />;
}

const asOf = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : value || '';
};

// ---------- symbols: every ticker is a link that opens its chart ----------
export function SymbolLink({ symbol, onOpenSymbol, className }) {
  if (!onOpenSymbol) return <span className={cn('font-semibold', className)}>{symbol}</span>;
  return (
    <button type="button" onClick={() => onOpenSymbol(symbol)} title={`Open ${symbol} chart`}
      className={cn('cursor-pointer rounded-sm font-semibold text-primary underline decoration-primary/30 underline-offset-[3px] transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50', className)}>
      {symbol}
    </button>
  );
}

// ---------- answer text: a safe markdown subset (tables, lists, headings, quotes, code, emphasis, links) ----------
function Inline({ tokens, symbols, onOpenSymbol }) {
  return tokens.map((t, i) => {
    if (t.type === 'strong') return <strong key={i} className="font-semibold text-foreground in-[td]:text-inherit"><Inline tokens={t.children} symbols={symbols} onOpenSymbol={onOpenSymbol} /></strong>;
    if (t.type === 'em') return <em key={i} className="italic"><Inline tokens={t.children} symbols={symbols} onOpenSymbol={onOpenSymbol} /></em>;
    if (t.type === 'code') return <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{t.text}</code>;
    if (t.type === 'link') return <a key={i} href={t.href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2 hover:decoration-2">{t.text}</a>;
    if (t.type === 'symbol') return <SymbolLink key={i} symbol={t.symbol} onOpenSymbol={onOpenSymbol} />;
    return (
      <Fragment key={i}>
        {linkSymbols(t.text, symbols).map((bit, j) => (typeof bit === 'string'
          ? <Fragment key={j}>{bit}</Fragment>
          : <SymbolLink key={j} symbol={bit.symbol} onOpenSymbol={onOpenSymbol} />))}
      </Fragment>
    );
  });
}

function inline(text, symbols, onOpenSymbol) {
  return <Inline tokens={inlineTokens(text)} symbols={symbols} onOpenSymbol={onOpenSymbol} />;
}

function AnswerTable({ block, symbols, onOpenSymbol }) {
  const { header, rows } = block;
  const numeric = header.map((_, c) => block.align[c] === 'right' || (rows.length > 0 && rows.every(r => !r[c] || numericCell(r[c]) !== null)));
  return (
    <div className="my-1 overflow-hidden rounded-xl border bg-card">
      <div className="overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-thumb]:bg-foreground/25">
        <Table containerClassName="overflow-visible" className="text-[13px] leading-5">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {header.map((h, c) => (
                <TableHead key={c} numeric={numeric[c]} className={cn('h-9 px-3 first:pl-4 last:pr-4 normal-case tracking-normal', c === 0 && 'sticky left-0 z-[1] bg-muted')}>
                  {inline(h, symbols, onOpenSymbol)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={i} className="group/row even:bg-muted/25">
                {header.map((_, c) => {
                  const cell = r[c] ?? '';
                  const sign = numeric[c] ? numericCell(cell) : null;
                  return (
                    <TableCell key={c} numeric={numeric[c]}
                      className={cn('px-3 py-2 first:pl-4 last:pr-4 text-[13px]', c === 0 && 'sticky left-0 z-[1] bg-card group-hover/row:bg-muted',
                        sign === 1 && 'text-gain', sign === -1 && 'text-loss')}>
                      {inline(cell, symbols, onOpenSymbol)}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

const CALLOUT_ICONS = { Caveat: CircleAlert, Warning: CircleAlert, Risk: CircleAlert };

export function RichText({ text, symbols, onOpenSymbol, streaming = false }) {
  const blocks = useMemo(() => parseBlocks(text, { streaming }), [text, streaming]);
  const caret = streaming && <span aria-hidden className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse rounded-sm bg-foreground/60" />;
  return (
    <div className="space-y-3 text-[15px] leading-7 text-foreground/90">
      {blocks.map((block, i) => {
        const last = i === blocks.length - 1;
        const say = (t) => inline(t, symbols, onOpenSymbol);
        switch (block.type) {
          case 'heading': {
            const Tag = block.level <= 2 ? 'h3' : 'h4';
            return <Tag key={i} className={cn('pt-2 font-semibold text-foreground', block.level <= 2 ? 'text-base' : 'text-[15px]')}>{say(block.text)}</Tag>;
          }
          case 'table':
            return <AnswerTable key={i} block={block} symbols={symbols} onOpenSymbol={onOpenSymbol} />;
          case 'list': {
            const Tag = block.ordered ? 'ol' : 'ul';
            return (
              <Tag key={i} className={cn('space-y-1.5 pl-5 marker:text-muted-foreground', block.ordered ? 'list-decimal' : 'list-disc')}>
                {block.items.map((item, j) => <li key={j} className="pl-1">{say(item)}{last && j === block.items.length - 1 && caret}</li>)}
              </Tag>
            );
          }
          case 'quote':
            return <blockquote key={i} className="border-l-2 border-primary/40 pl-4 text-muted-foreground whitespace-pre-line">{say(block.text)}</blockquote>;
          case 'rule':
            return <hr key={i} className="border-border" />;
          case 'code':
            return (
              <CodeBlock key={i} size="sm">
                <CodeBlockHeader><CodeBlockTitle>{block.lang || 'text'}</CodeBlockTitle><CodeBlockActions><CodeBlockCopyButton value={block.text} /></CodeBlockActions></CodeBlockHeader>
                <CodeBlockContent>{block.text}</CodeBlockContent>
              </CodeBlock>
            );
          case 'callout': {
            const Icon = CALLOUT_ICONS[block.label] || Info;
            return (
              <div key={i} className="flex gap-2.5 rounded-lg border bg-muted/40 px-3.5 py-2.5 text-sm leading-6" role="note">
                <Icon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <p><span className="font-semibold text-foreground">{block.label}: </span>{say(block.text)}{last && caret}</p>
              </div>
            );
          }
          case 'source':
            // Source lines are hidden from users; keep the streaming caret if this was the last block.
            return last && caret ? <span key={i}>{caret}</span> : null;
          default:
            return <p key={i} className="whitespace-pre-line">{say(block.text)}{last && caret}</p>;
        }
      })}
      {!blocks.length && caret}
    </div>
  );
}

// ---------- reasoning: live "Thinking · 4s", folds to "Thought for 6s" ----------
export function ReasoningStep({ part }) {
  const running = !part.done;
  const elapsed = useElapsed(part.startedAt, running);
  const [open, setOpen] = useState();
  const line = (
    <TraceLine status={running ? 'running' : undefined}>
      <TraceIcon>{running ? <Spinner /> : <Brain />}</TraceIcon>
      <TraceTitle>{running ? 'Thinking' : `Thought for ${clock(part.seconds ?? elapsed)}`}</TraceTitle>
      {running && <TraceDescription>{clock(elapsed)}</TraceDescription>}
    </TraceLine>
  );
  if (!part.text.trim()) return line;
  return (
    <TraceCollapsible open={open ?? running} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="max-h-72 overflow-y-auto whitespace-pre-wrap text-[13px]">{part.text.trim()}</TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

// ---------- one tool call: status, live timer, progress bar, input/output on demand ----------
export function ToolStep({ part }) {
  const running = part.state === 'running';
  const elapsed = useElapsed(part.startedAt, running);
  const summary = describeInput(part.name, part.input);
  const progress = part.progress;
  const pct = progress && progress.total ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : null;
  const seconds = running ? elapsed : part.seconds;
  const details = JSON.stringify(part.state === 'error'
    ? { input: part.input, error: part.error }
    : { input: part.input, ...(part.output ? { output: { title: part.output.title, rows: part.output.rows?.length ?? 0, tables: part.output.tables?.length ?? 0, series: part.output.series?.length ?? 0, source: part.output.source, as_of: part.output.as_of } } : {}) }, null, 2);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine status={running ? 'running' : part.state === 'error' ? 'error' : undefined}>
            <TraceIcon>{running ? <Spinner /> : part.state === 'error' ? <CircleAlert /> : <CircleCheck className="text-gain" />}</TraceIcon>
            <ToolGlyph name={part.name} className="size-3.5 shrink-0 opacity-70" />
            <TraceTitle className="font-medium">{toolLabel(part.name, part.state)}</TraceTitle>
            {summary && <TraceDescription className="max-w-[22rem] truncate max-sm:hidden">{summary}</TraceDescription>}
            {seconds != null && <TraceDescription>{clock(seconds)}</TraceDescription>}
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <CodeBlock size="sm" variant={part.state === 'error' ? 'destructive' : 'default'}>
            <CodeBlockHeader>
              <CodeBlockTitle><Database />{part.name}</CodeBlockTitle>
              <CodeBlockActions><CodeBlockCopyButton value={details} /></CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent wrap className="max-h-64">{details}</CodeBlockContent>
          </CodeBlock>
        </TraceCollapsibleContent>
      </TraceCollapsible>

      {running && (
        <div className="ml-6 flex max-w-md flex-col gap-1.5" role="status" aria-live="polite">
          {pct != null ? (
            <>
              <Progress value={pct} className="h-1.5" aria-label={`${toolLabel(part.name, 'running')}: ${pct}%`} />
              <div className="flex justify-between gap-3 text-xs text-muted-foreground tabular-nums">
                <span className="truncate">{progress.message || `${progress.done} of ${progress.total}`}</span>
                <span>{pct}%</span>
              </div>
            </>
          ) : (
            <p className="text-shimmer text-xs">Working on it…</p>
          )}
          {elapsed > LONG_JOB_SECONDS && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Hourglass className="size-3" /> Long job, still running in the background. The result will appear here.</p>
          )}
        </div>
      )}
      {part.state === 'error' && <p className="ml-6 text-sm text-destructive">{part.error}</p>}
    </div>
  );
}

// ---------- result card ----------
const SERIES_COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'];
const shortDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

function SeriesChart({ series, rsi, equity }) {
  const data = useMemo(() => mergeSeries(series), [series]);
  const config = useMemo(() => Object.fromEntries(series.map((s, i) => [`s${i}`, { label: s.name, color: SERIES_COLORS[i % SERIES_COLORS.length] }])), [series]);
  if (data.length < 2) return null;
  return (
    <ChartContainer config={config} className="aspect-auto h-60 w-full">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={36} tickFormatter={shortDate} />
        <YAxis tickLine={false} axisLine={false} width={equity ? 56 : 36} domain={rsi ? [0, 100] : ['auto', 'auto']}
          tickFormatter={(v) => (equity ? `$${(v / 1000).toFixed(1)}k` : v)} />
        {rsi && <ReferenceLine y={70} strokeDasharray="4 4" />}
        {rsi && <ReferenceLine y={30} strokeDasharray="4 4" />}
        <ChartTooltip content={<ChartTooltipContent labelFormatter={shortDate} indicator="line" />} />
        {series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
        {series.map((s, i) => (
          <Line key={s.name} dataKey={`s${i}`} type="monotone" stroke={`var(--color-s${i})`} strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
        ))}
      </LineChart>
    </ChartContainer>
  );
}

const PAGE = 10;
const CHART_LABELS = {
  backtest_strategy: 'Equity curve (start $10k)',
  period_returns: 'Growth of 100 over the period (top 3)',
  compare_stocks: 'Growth of 100 over the period',
  stock_snapshot: 'Price, last 6 months',
  portfolio_performance: 'Time-weighted return vs benchmark (100 = first trade day)',
};

/** Tracks whether a horizontally scrollable box has more content to the left or right. */
function useHorizontalOverflow() {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdges(e => (e.left === left && e.right === right ? e : { left, right }));
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener('scroll', update, { passive: true });
    return () => { observer.disconnect(); el.removeEventListener('scroll', update); };
  }, [update]);
  const scroll = (dir) => ref.current?.scrollBy({ left: dir * Math.max(160, ref.current.clientWidth * 0.7), behavior: 'smooth' });
  return { ref, edges, scroll };
}

function DataTable({ columns, rows, onOpenSymbol, activeKey = null, onActivate }) {
  const [shown, setShown] = useState(PAGE);
  const [sort, setSort] = useState({ key: null, dir: 'desc' });
  const sorted = useMemo(() => sortRows(rows, sort.key, sort.dir), [rows, sort]);
  const { ref, edges, scroll } = useHorizontalOverflow();
  const toggle = (key) => setSort(s => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));
  if (!rows.length) return <p className="px-4 py-6 text-center text-sm text-muted-foreground">No rows matched.</p>;
  // The first column (usually Symbol) stays put while the rest scrolls sideways.
  const pin = (i, head) => i === 0 && cn('sticky left-0 z-[2]', head ? 'bg-muted' : 'bg-card', edges.left && 'shadow-[1px_0_0_var(--color-border)]');
  return (
    <>
      <div className="relative">
        <div ref={ref} tabIndex={0} role="region" aria-label="Results table, scrolls sideways"
          className="overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&::-webkit-scrollbar]:h-2.5 [&::-webkit-scrollbar-thumb]:bg-foreground/25">
          <Table containerClassName="overflow-visible">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {columns.map((c, i) => {
                  const active = sort.key === c.key;
                  const SortIcon = active ? (sort.dir === 'desc' ? ArrowDown : ArrowUp) : ArrowUpDown;
                  return (
                    <TableHead key={c.key} numeric={Boolean(c.unit)} className={cn('px-3 first:pl-4 last:pr-4', pin(i, true))}
                      aria-sort={active ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                      <button type="button" onClick={() => toggle(c.key)}
                        className={cn('inline-flex cursor-pointer items-center gap-1 uppercase hover:text-foreground', c.unit && 'flex-row-reverse')}>
                        {c.label}{c.unit && c.unit !== '%' && c.unit !== 'USD' ? ` (${c.unit})` : ''}
                        <SortIcon className={cn('size-3', !active && 'opacity-40')} />
                      </button>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sorted.slice(0, shown).map((row, i) => (
                <TableRow key={i} className={cn('group/row', onActivate && row.drawing_id && 'cursor-pointer', activeKey && row.drawing_id === activeKey && 'bg-muted')}
                  {...(onActivate && row.drawing_id ? {
                    onPointerEnter: () => onActivate(row.drawing_id, false),
                    onPointerLeave: () => onActivate(null, false),
                    onClick: () => onActivate(row.drawing_id, true),
                  } : {})}>
                  {columns.map((c, j) => {
                    const value = row[c.key];
                    const cell = cn('px-3 py-2.5 first:pl-4 last:pr-4', pin(j, false), j === 0 && 'group-hover/row:bg-muted');
                    if (c.key === 'symbol' && value) {
                      return <TableCell key={c.key} className={cell}><SymbolLink symbol={value} onOpenSymbol={onOpenSymbol} /></TableCell>;
                    }
                    const long = typeof value === 'string' && value.length > 28;
                    return (
                      <TableCell key={c.key} numeric={Boolean(c.unit)} title={long ? value : undefined}
                        className={cn(cell, 'whitespace-nowrap', long && 'max-w-[16rem] truncate',
                          isSigned(c) && typeof value === 'number' && (value > 0 ? 'text-gain' : value < 0 ? 'text-loss' : ''))}>
                        {formatCell(value, c)}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {edges.right && <div className="pointer-events-none absolute inset-y-0 right-0 z-[2] w-10 bg-gradient-to-l from-card to-transparent" aria-hidden />}
      </div>
      {(edges.left || edges.right) && (
        <div className="flex items-center gap-2 border-t px-4 py-1.5 text-[11px] text-muted-foreground">
          <span className="flex-1">More columns {edges.right ? 'to the right' : 'to the left'}. Use the arrows, drag the scrollbar, or Shift + scroll.</span>
          <Button type="button" variant="outline" size="icon-xs" aria-label="Scroll table left" disabled={!edges.left} onClick={() => scroll(-1)} className="rounded-full">
            <ChevronLeft />
          </Button>
          <Button type="button" variant="outline" size="icon-xs" aria-label="Scroll table right" disabled={!edges.right} onClick={() => scroll(1)} className="rounded-full">
            <ChevronRight />
          </Button>
        </div>
      )}
      {rows.length > shown && (
        <button type="button" onClick={() => setShown(shown + PAGE)}
          className="w-full cursor-pointer border-t py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
          Show {Math.min(PAGE, rows.length - shown)} more · {rows.length - shown} left
        </button>
      )}
    </>
  );
}

function StatTiles({ facts, onOpenSymbol, symbols }) {
  if (!facts.length) return null;
  return (
    <div className="grid gap-px overflow-hidden border-b bg-border sm:grid-cols-2 lg:grid-cols-3">
      {facts.map((fact, i) => {
        const { label, value } = splitFact(fact);
        return (
          <div key={i} className="flex flex-col gap-0.5 bg-card px-4 py-3">
            {label && <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>}
            <span className={cn('text-sm leading-snug', label && 'font-semibold')}>{inline(value, symbols, onOpenSymbol)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ResultCard({ result, onOpenSymbol }) {
  const [copied, setCopied] = useState(false);
  const [hovered, setHovered] = useState(null);
  const [pinned, setPinned] = useState(null);
  const activeDrawing = hovered || pinned;
  const activate = (id, pin) => (pin ? setPinned((p) => (p === id ? null : id)) : setHovered(id));
  const levelsChart = result.chart?.candles?.length > 1 ? result.chart : null;
  const tables = result.tables || [];
  const series = result.series || [];
  const symbols = useMemo(() => new Set((result.rows || []).map(r => r.symbol).filter(Boolean)), [result.rows]);
  const rsi = (result.tool === 'indicator_values' && String(result.inputs?.indicator) === 'rsi') || result.tool === 'rsi_scan';
  const equity = result.tool === 'backtest_strategy';
  const copy = async () => {
    try { await navigator.clipboard.writeText(toCsv(result)); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };
  const main = <DataTable columns={result.columns} rows={result.rows} onOpenSymbol={onOpenSymbol} activeKey={activeDrawing} onActivate={levelsChart ? activate : undefined} />;

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs animate-in fade-in-0 slide-in-from-bottom-1 duration-300" aria-label={result.title}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><ToolGlyph name={result.tool} className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold">{result.title}</h3>
          <p className="text-xs text-muted-foreground">As of {asOf(result.as_of)}</p>
        </div>
        <Badge variant="outline">{result.rows.length} {result.rows.length === 1 ? 'row' : 'rows'}</Badge>
        <Button type="button" variant="outline" size="xs" onClick={copy} disabled={!result.rows.length}>
          <Sheet />{copied ? 'Copied' : 'Copy CSV'}
        </Button>
      </header>

      <StatTiles facts={result.facts || []} symbols={symbols} onOpenSymbol={onOpenSymbol} />

      {levelsChart && <LevelsPanel chart={levelsChart} highlightId={activeDrawing} onOpenSymbol={onOpenSymbol} />}

      {series.length > 0 && (
        <div className="border-b px-2 pt-3 pb-1">
          <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">{CHART_LABELS[result.tool] || 'Recent values'}</p>
          <SeriesChart series={series} rsi={rsi && !equity} equity={equity} />
        </div>
      )}

      {tables.length ? (
        <Tabs defaultValue="rows" aria-label={`${result.title} tables`} className="gap-0">
          <div className="border-b px-3 pt-2">
            <TabsList variant="line" className="border-0">
              <TabsTrigger value="rows">Results</TabsTrigger>
              {tables.map((t, i) => <TabsTrigger key={i} value={`t${i}`} className="max-w-64 truncate">{t.title}</TabsTrigger>)}
            </TabsList>
          </div>
          <TabsContent value="rows">{main}</TabsContent>
          {tables.map((t, i) => (
            <TabsContent key={i} value={`t${i}`}><DataTable columns={t.columns} rows={t.rows} onOpenSymbol={onOpenSymbol} /></TabsContent>
          ))}
        </Tabs>
      ) : main}

      {result.notes?.length > 0 && (
        <footer className="space-y-1 border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
          {result.notes.map((n, i) => <p key={i}>{n}</p>)}
        </footer>
      )}
    </section>
  );
}

// ---------- sources used by an answer (the Sources pattern, on Trace) ----------
export function SourcesList({ parts }) {
  const sources = [];
  for (const p of parts) {
    if (p.type === 'tool' && p.output?.source && !sources.some(s => s.source === p.output.source)) sources.push({ source: p.output.source, as_of: p.output.as_of, title: p.output.title });
  }
  if (!sources.length) return null;
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <TraceLine><TraceIcon><Database /></TraceIcon><TraceTitle>Used {sources.length} {sources.length === 1 ? 'source' : 'sources'}</TraceTitle></TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <ul className="space-y-1 text-xs">
            {sources.map(s => <li key={s.source}><span className="font-medium text-foreground">{s.source}</span> · {asOf(s.as_of)} · {s.title}</li>)}
          </ul>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}

// ---------- suggestion pills ----------
export function Suggestions({ items, onPick, disabled }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-2" aria-label="Suggested follow-ups">
      {items.map(s => (
        <Button key={s} type="button" variant="outline" size="sm" className="h-auto rounded-full py-1.5 text-left whitespace-normal" disabled={disabled} onClick={() => onPick(s)}>
          {s}
        </Button>
      ))}
    </div>
  );
}
