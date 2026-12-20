import { useEffect, useMemo, useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { ArrowDown, ArrowUp, ArrowLeft, Circle, Gauge, Info, Settings2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Spinner, Switch } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { EmptyState, ErrorState, Hint, Metric, MetricGrid, PageHeader, SectionTitle } from '@/components/shared';
import { getDisplayLabel } from '@/lib/chartIntervals';
import { cn, toneClass } from '@/lib/utils';
import { analyzePremium } from '@/services/api';
import PremiumChart from './PremiumChart';
import { ruleLineStyle } from './premiumTheme';
import SettingsSheet from './SettingsSheet';
import SymbolSearch from './SymbolSearch';
import WinRatioDialog from './WinRatioDialog';
import { fmtMoney, fmtNum, fmtPct, fmtR, fmtTime } from './premiumFormat';

const INTERVAL_ROW = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1wk', '1mo'];
const PERIODS = [
  ['3mo', '3M'],
  ['6mo', '6M'],
  ['1y', '1Y'],
  ['2y', '2Y'],
  ['5y', '5Y'],
  ['max', 'Max'],
];
// A readable amount of history for each interval, applied when the interval changes (you can still pick any range).
const DEFAULT_PERIOD = { '1h': '3mo', '4h': '6mo', '1d': '1y', '1wk': '5y' };
const INTRADAY = new Set(['1h', '4h']);

function Notes({ items }) {
  if (!items.length) return null;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/40 px-3 py-2">
      {items.map((n) => (
        <div key={n} className="flex items-start gap-2 text-xs leading-snug text-muted-foreground">
          <Info className="mt-px size-3.5 shrink-0" />
          <span>{n}</span>
        </div>
      ))}
    </div>
  );
}

function KeyItem({ id, children }) {
  return (
    <Hint id={id} asChild>
      <span className="inline-flex cursor-help items-center gap-1.5 text-[11px] text-muted-foreground">{children}</span>
    </Hint>
  );
}

/** Names what the chart shows, so no marker or colour needs guessing. */
const RULE_STRATEGIES = new Set(['p4', 'p5', 'p6', 'p7']);

function ChartKey({ strategyId, data }) {
  const volume = strategyId === 'p2';
  if (RULE_STRATEGIES.has(strategyId)) {
    const swatchFor = (name, i) => ruleLineStyle(name, i, { series: [], up: '', down: '' }).swatch;
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-3 py-2">
        <KeyItem id="premium_key_long">
          <ArrowUp className="size-3.5 text-gain" /> Simulated buy
        </KeyItem>
        <KeyItem id="premium_key_exit">
          <Circle className="size-2.5 fill-gain text-gain" />
          <Circle className="-ml-1 size-2.5 fill-loss text-loss" /> Exit
        </KeyItem>
        {(data?.lines || []).map((ln, i) => (
          <span key={ln.name} className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            {ln.up ? <span className="inline-flex"><span className="h-0.5 w-2 bg-gain" /><span className="h-0.5 w-2 bg-loss" /></span>
              : <span className={cn('h-0.5 w-4', swatchFor(ln.name, i))} />} {ln.name}{ln.up ? ' (green up, red down)' : ''}
          </span>
        ))}
        {data?.pane && <span className="text-[11px] text-muted-foreground">Lower pane: {data.pane.title}</span>}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-3 py-2">
      <KeyItem id="premium_key_long">
        <ArrowUp className="size-3.5 text-gain" /> Simulated buy
      </KeyItem>
      {!volume && (
        <KeyItem id="premium_key_short">
          <ArrowDown className="size-3.5 text-loss" /> Simulated short
        </KeyItem>
      )}
      <KeyItem id="premium_key_exit">
        <Circle className="size-2.5 fill-gain text-gain" />
        <Circle className="-ml-1 size-2.5 fill-loss text-loss" /> Exit: T1, T2, Stop, Flip
      </KeyItem>
      {volume ? (
        <>
          <KeyItem id="premium_poc">
            <span className="h-0.5 w-4 bg-loss" /> Point of control
          </KeyItem>
          <KeyItem id="premium_profile">
            <span className="h-3 w-4 rounded-sm bg-muted-foreground/40" /> Volume profile
          </KeyItem>
        </>
      ) : (
        <>
          <KeyItem id="premium_zone_sell">
            <span className="h-3 w-4 rounded-sm border border-loss/70 bg-loss-soft" /> Potential sell zone
          </KeyItem>
          <KeyItem id="premium_zone_buy">
            <span className="h-3 w-4 rounded-sm border border-info/70 bg-info-soft" /> Potential buy zone
          </KeyItem>
          <KeyItem id="premium_zone_smz">Darker band = smart money zone</KeyItem>
          <KeyItem id="premium_levels">Labelled lines = course levels</KeyItem>
          <KeyItem id="premium_bx">Lower pane: B-Xtrender</KeyItem>
        </>
      )}
    </div>
  );
}

function notices(data, strategy, interval) {
  const out = [];
  if (data?.status) out.push(data.status);
  const s = data?.settings;
  if (s?.bos_mode === 'close') out.push('Break of structure needs a candle close beyond the level, as in the course ("push and hold over"). A wick alone does not count. Change this in Settings.');
  if (s?.bos_mode === 'wick') out.push('Break of structure counts any wick through the level. The course uses candle closes, so expect more early signals.');
  if (s?.fill_mode === 'touch') out.push('Arrows show simulated fills at the configured Smart Money entry. A gap beyond the deep edge skips the setup on that candle.');
  if (s?.fill_mode === 'close_next_open') out.push('A close in the entry band queues an entry. The next open must still be in the zone and meet the minimum reward to risk.');
  if (data?.available && Array.isArray(data.zones)) {
    const active = data.zones.filter((z) => z.state === 'armed' && z.entry == null &&
      (z.end?.i ?? data.window.last) >= data.window.last);
    for (const z of active) {
      const [low, high] = [z.levels.gp_786, z.levels.ote].sort((a, b) => a - b);
      out.push(`Waiting for a pullback · potential ${z.side} zone ${low.toFixed(2)}–${high.toFixed(2)} · available from ${z.start.d}.`);
    }
    if (!active.length) out.push('No unfilled Smart Money Zone is active on the latest candle.');
  }
  if (strategy?.id === 'p2') out.push('Stops trigger on a candle close below the volume block and fill at the next open, so a gap can lose more than planned.');
  const tf = strategy?.timeframes?.find((t) => t.id === interval);
  if (tf?.supported && tf.note) out.push(tf.note);
  return out;
}

const TH = ({ id, children, ...props }) => (
  <TableHead {...props}>
    <Hint id={id}>{children}</Hint>
  </TableHead>
);

export default function PremiumWorkspace({ strategies, initialId, initialSymbol, initialInterval, initialPeriod, onBack }) {
  const [strategyId, setStrategyId] = useState(initialId);
  const [symbol, setSymbol] = useState(initialSymbol);
  const [interval, setIntervalValue] = useState(initialInterval);
  const [period, setPeriod] = useState(initialPeriod || '1y');
  const [overrides, setOverrides] = useState({});
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [winOpen, setWinOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [showAllZones, setShowAllZones] = useState(false);

  const strategy = useMemo(() => strategies.find((s) => s.id === strategyId), [strategies, strategyId]);
  const settings = overrides[strategyId];
  const settingsKey = JSON.stringify(settings || {});
  const intraday = INTRADAY.has(interval);

  useEffect(() => {
    const ctl = new AbortController();
    setStatus('loading');
    setError('');
    analyzePremium({ strategy: strategyId, symbol, interval, period, settings: settings && Object.keys(settings).length ? settings : undefined }, ctl.signal)
      .then((d) => {
        setData(d);
        setSelectedTrade(null);
        setStatus('ok');
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message || 'Analysis failed.');
        setStatus('error');
      });
    return () => ctl.abort();
  }, [strategyId, symbol, interval, period, settingsKey, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeInterval = (id) => {
    setIntervalValue(id);
    if (DEFAULT_PERIOD[id]) setPeriod(DEFAULT_PERIOD[id]);
  };

  const trades = useMemo(() => [...(data?.trades || [])].reverse().slice(0, 60), [data]);
  const stats = data?.stats;
  const notes = notices(data, strategy, interval);
  const changedCount = Object.keys(settings || {}).length;
  const hasZones = strategyId === 'p1';
  useAssistantSurface('premium.chart', {
    context: { symbol, period, interval, active_strategy: 'premium_' + strategyId },
    controls: {
      strategy: field(strategyId, strategies.map(s => s.id), setStrategyId),
      interval: field(interval, strategy?.timeframes.filter(t => t.supported).map(t => t.id) || [], changeInterval),
      period: field(period, PERIODS.map(([id]) => id), setPeriod),
    },
    read: () => status === 'ok' && stats ? `${strategy.name} on ${symbol} · ${data.bars} bars. Simulated return ${fmtPct(stats.return_pct, 2)}, maximum drawdown ${fmtPct(stats.max_drawdown_pct, 2)}, ${stats.trades} trades.` :
      'Premium strategy statistics are currently unavailable.',
  });

  if (!strategy) return null;

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-col gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 w-fit">
          <ArrowLeft /> All premium strategies
        </Button>
        <PageHeader
          title={strategy.name}
          description={strategy.summary}
          actions={
            <Hint id="premium_strategy" asChild>
              <span>
                <Select value={strategyId} onValueChange={setStrategyId}>
                  <SelectTrigger size="sm" className="w-64" aria-label="Strategy">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {strategies.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </span>
            </Hint>
          }
        />
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 py-3">
          <Hint id="premium_symbol" asChild>
            <span>
              <SymbolSearch value={symbol} onSelect={setSymbol} />
            </span>
          </Hint>

          <Hint id="premium_interval" asChild>
            <span>
              <ToggleGroup type="single" size="sm" value={interval} onValueChange={changeInterval} aria-label="Candle interval" className="max-w-full overflow-x-auto">
                {INTERVAL_ROW.map((id) => {
                  const tf = strategy.timeframes.find((t) => t.id === id);
                  if (!tf) return null;
                  const item = (
                    <ToggleGroupItem value={id} disabled={!tf.supported}>
                      {getDisplayLabel(id)}
                    </ToggleGroupItem>
                  );
                  return tf.note ? (
                    <Hint key={id} label={tf.supported ? tf.note : `Not supported: ${tf.note}`} asChild>
                      <span className="inline-flex">{item}</span>
                    </Hint>
                  ) : (
                    <span key={id} className="inline-flex">
                      {item}
                    </span>
                  );
                })}
              </ToggleGroup>
            </span>
          </Hint>

          <Hint id="premium_period" asChild>
            <span>
              <ToggleGroup type="single" size="sm" value={period} onValueChange={setPeriod} aria-label="Visible range" className="max-w-full overflow-x-auto">
                {PERIODS.map(([id, label]) => (
                  <ToggleGroupItem key={id} value={id}>
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </span>
          </Hint>

          <div className="ml-auto flex flex-wrap items-center gap-3">
            {hasZones && (
              <Hint id="premium_show_unused" asChild>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                  <Switch checked={showAllZones} onCheckedChange={setShowAllZones} aria-label="Show unused zones" />
                  Unused zones
                </label>
              </Hint>
            )}
            <Hint id="premium_settings" asChild>
              <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
                <Settings2 /> Settings{changedCount ? ` (${changedCount})` : ''}
              </Button>
            </Hint>
            <Hint id="premium_win_ratio" asChild>
              <Button size="sm" onClick={() => setWinOpen(true)} disabled={status === 'error'}>
                <Gauge /> Know the win ratio
              </Button>
            </Hint>
          </div>
        </CardContent>
      </Card>

      <Notes items={notes} />

      <Card className="overflow-hidden p-0">
        <ChartKey strategyId={strategyId} data={data} />
        <div className="relative">
          {status === 'error' ? (
            <ErrorState title="Could not analyse this symbol" description={error} onRetry={() => setReloadKey((k) => k + 1)} />
          ) : data && !data.available ? (
            <EmptyState title={`${strategy.name} is not available here`} description={data.reason} className="py-20" />
          ) : data ? (
            <PremiumChart key={`${interval}-${strategyId}`} data={data} intraday={intraday} highlightTrade={selectedTrade} showAllZones={showAllZones} />
          ) : (
            <div className="h-[620px]" />
          )}
          {status === 'loading' && (
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/60 text-sm text-muted-foreground backdrop-blur-[1px]">
              <Spinner className="size-4" /> Analysing {symbol}…
            </div>
          )}
        </div>
      </Card>

      {data?.available && (
        <>
          <section className="flex flex-col gap-2">
            <SectionTitle>
              {symbol} · {data.window.from} to {data.window.to} · {data.trades.length} trades in view{data.zones ? ` · ${data.zones.length} zones` : ''}
            </SectionTitle>
            <Card>
              <CardContent className="py-4">
                <MetricGrid cols={5}>
                  <Metric label="Trades (all history)" hint="premium_trades_all" value={stats?.trades ?? 0} sub={`${data.bars.toLocaleString()} bars`} />
                  <Metric label="Win rate" hint="premium_win_rate" value={fmtPct(stats?.win_rate)} sub="Details in Know the win ratio" />
                  <Metric label="Avg per trade" hint="premium_expectancy" value={fmtR(stats?.avg_r)} tone={stats?.avg_r} sub={stats?.avg_planned_rr == null ? 'no fixed target' : `planned ${fmtNum(stats.avg_planned_rr, 1)} : 1`} />
                  <Metric label="Account return" hint="premium_return" value={fmtPct(stats?.return_pct, 1)} tone={stats?.return_pct} sub={`max drawdown ${fmtPct(stats?.max_drawdown_pct, 1)}`} />
                  <Metric label="Buy & hold" hint="premium_buy_hold" value={fmtPct(stats?.buy_hold_pct, 0)} sub="same history" />
                </MetricGrid>
              </CardContent>
            </Card>
          </section>

          <section className="flex flex-col gap-2">
            <SectionTitle>Trades in view</SectionTitle>
            <Card>
              <CardContent className="px-2">
                {trades.length === 0 ? (
                  <EmptyState title="No trades in this range" description="Try a longer range. A trade only starts when the strategy's setup appears." className="py-10" />
                ) : (
                  <div className="max-h-80 overflow-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="hover:bg-transparent">
                          <TH id="premium_col_side">Setup</TH>
                          <TH id="premium_col_entry">Entry</TH>
                          <TH id="premium_col_price" numeric>
                            Price
                          </TH>
                          <TH id="premium_col_exit">Exit</TH>
                          <TH id="premium_col_result" numeric>
                            Result
                          </TH>
                          <TH id="premium_col_pnl" numeric>
                            P&amp;L
                          </TH>
                          <TH id="premium_col_end">How it ended</TH>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {trades.map((t) => {
                          const last = t.exits[t.exits.length - 1];
                          return (
                            <TableRow
                              key={`${t.entry_idx}-${t.side}`}
                              onClick={() => setSelectedTrade(selectedTrade === t ? null : t)}
                              className={cn('cursor-pointer', selectedTrade === t && 'bg-muted/60')}
                            >
                              <TableCell>
                                <Badge variant={t.side === 'long' ? 'gain' : 'loss'} className="capitalize">
                                  {t.kind || t.side}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-muted-foreground">{fmtTime(t.entry, intraday)}</TableCell>
                              <TableCell numeric>{fmtNum(t.entry_px)}</TableCell>
                              <TableCell className="text-muted-foreground">{fmtTime(t.exit, intraday)}</TableCell>
                              <TableCell numeric className={toneClass(t.r_net)}>
                                {fmtR(t.r_net)}
                              </TableCell>
                              <TableCell numeric className={toneClass(t.pnl)}>
                                {fmtMoney(t.pnl)}
                              </TableCell>
                              <TableCell className="text-muted-foreground capitalize">{String(last.reason).replace(/_/g, ' ')}</TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}

      <SettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        strategy={strategy}
        interval={interval}
        overrides={settings || {}}
        onApply={(o) => setOverrides((all) => ({ ...all, [strategyId]: o }))}
      />
      <WinRatioDialog
        open={winOpen}
        onOpenChange={setWinOpen}
        strategyId={strategyId}
        strategyName={strategy.name}
        symbol={symbol}
        interval={interval}
        settings={settings && Object.keys(settings).length ? settings : undefined}
        onPickStrategy={setStrategyId}
      />
    </div>
  );
}
