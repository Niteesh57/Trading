import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowLeft, Circle, Gauge, Info, Settings2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/misc';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ChartLoading, EmptyState, ErrorState, Hint, Metric, MetricGrid, PageHeader, SectionTitle } from '@/components/shared';
import { getDisplayLabel } from '@/lib/chartIntervals';
import { cn, toneClass } from '@/lib/utils';
import { analyzePremium } from '@/services/api';
import PremiumChart from './PremiumChart';
import SettingsSheet from './SettingsSheet';
import SymbolSearch from './SymbolSearch';
import StrategyDetails from './StrategyDetails';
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
function ChartKey({ strategyId }) {
  const volume = strategyId === 'p2';
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b px-3 py-2">
      <KeyItem id="premium_key_long">
        <ArrowUp className="size-3.5 text-gain" /> Long entry
      </KeyItem>
      {!volume && (
        <KeyItem id="premium_key_short">
          <ArrowDown className="size-3.5 text-loss" /> Short entry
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
            <span className="h-3 w-4 rounded-sm border border-loss/70 bg-loss-soft" /> Sell zone
          </KeyItem>
          <KeyItem id="premium_zone_buy">
            <span className="h-3 w-4 rounded-sm border border-info/70 bg-info-soft" /> Buy zone
          </KeyItem>
          <KeyItem id="premium_zone_smz">Darker band = smart money zone</KeyItem>
          <KeyItem id="premium_levels">Labelled lines = configured levels</KeyItem>
          <KeyItem id="premium_bx">Lower pane: B-Xtrender</KeyItem>
        </>
      )}
    </div>
  );
}

function notices(data, strategy, interval) {
  const out = [];
  const s = data?.settings;
  if (s?.bos_mode === 'close') out.push('Break of structure needs a candle close beyond the level, as in the course ("push and hold over"). A wick alone does not count. Change this in Settings.');
  if (s?.bos_mode === 'wick') out.push('Break of structure counts any wick through the level. The course uses candle closes, so expect more early signals.');
  if (s?.fill_mode === 'touch') out.push('Entries fill as soon as price touches the zone. Settings can wait for a close inside the zone and enter at the next open instead.');
  if (strategy?.id === 'p2') out.push('Stops trigger on a candle close below the volume block and fill at the next open, so a gap can lose more than planned.');
  const tf = strategy?.timeframes?.find((t) => t.id === interval);
  if (tf?.supported && tf.note) out.push(tf.note);
  out.push(...(data?.data_quality?.warnings || []), ...(data?.diagnostics?.warnings || []));
  return [...new Set(out)];
}

const TH = ({ id, children, ...props }) => (
  <TableHead {...props}>
    <Hint id={id}>{children}</Hint>
  </TableHead>
);

export default function PremiumWorkspace({ strategies, initialId, initialFit, onBack }) {
  const [strategyId, setStrategyId] = useState(initialId);
  const [symbol, setSymbol] = useState(initialFit?.symbol ?? 'AAPL');
  const [interval, setIntervalValue] = useState(initialFit?.interval ?? '1d');
  const [period, setPeriod] = useState(initialFit ? '5y' : '1y');
  const [overrides, setOverrides] = useState(initialFit?.settings ? { [initialId]: initialFit.settings } : {});
  const [response, setResponse] = useState({ status: 'loading' });
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [winOpen, setWinOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [showAllZones, setShowAllZones] = useState(false);
  const showingEvidence = initialFit?.symbol === symbol && initialFit?.interval === interval &&
    strategyId === initialId && overrides[strategyId] === initialFit.settings;

  const strategy = useMemo(() => strategies.find((s) => s.id === strategyId), [strategies, strategyId]);
  const settings = overrides[strategyId];
  const settingsKey = JSON.stringify(settings || {});
  const requestKey = JSON.stringify([strategyId, symbol, interval, period, settingsKey, reloadKey]);
  // Never label an earlier symbol's results with the current controls, including the render before effect cleanup.
  const { data = null, status = 'loading', error = '' } = response.key === requestKey ? response : {};
  const intraday = INTRADAY.has(interval);

  useEffect(() => {
    const ctl = new AbortController();
    setResponse({ key: requestKey, status: 'loading' });
    setSelectedTrade(null);
    analyzePremium({ strategy: strategyId, symbol, interval, period, settings: settings && Object.keys(settings).length ? settings : undefined }, ctl.signal)
      .then((d) => {
        if (!ctl.signal.aborted) setResponse({ key: requestKey, status: 'ok', data: d });
      })
      .catch((err) => {
        if (ctl.signal.aborted || err.name === 'AbortError') return;
        setResponse({ key: requestKey, status: 'error', error: err.message || 'Analysis failed.' });
      });
    return () => ctl.abort();
  }, [requestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeInterval = (id) => {
    if (!id) return;
    if (id !== interval && showingEvidence) {
      setOverrides((current) => ({ ...current, [strategyId]: undefined }));
    }
    setIntervalValue(id);
    if (DEFAULT_PERIOD[id]) setPeriod(DEFAULT_PERIOD[id]);
  };

  const trades = useMemo(() => [...(data?.trades || [])].reverse().slice(0, 60), [data]);
  const stats = data?.stats;
  const notes = notices(data, strategy, interval);
  const changedCount = showingEvidence ? 0 : Object.keys(settings || {}).length;
  const hasZones = strategyId !== 'p2';

  if (!strategy) return null;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1800px] flex-col gap-4 p-3 sm:p-4 md:p-6">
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
                  <SelectTrigger size="sm" className="w-56 max-w-full" aria-label="Strategy">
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
      {showingEvidence && <p className="text-xs text-muted-foreground">
        Published study · {initialFit.start} to {initialFit.end} · {initialFit.trades} closed trades · {fmtR(initialFit.mean)} average after costs. The chart reruns the tested settings on available history.
      </p>}

      <Card>
        <CardContent className="flex min-w-0 flex-wrap items-center gap-3 px-3 py-3 sm:px-5">
          <Hint id="premium_symbol" asChild>
            <span className="w-full min-w-0 sm:w-auto">
              <SymbolSearch value={symbol} onSelect={setSymbol} />
            </span>
          </Hint>

          <Hint id="premium_interval" asChild>
            <span className="min-w-0 max-w-full">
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
            <span className="min-w-0 max-w-full">
              <ToggleGroup type="single" size="sm" value={period} onValueChange={(value) => value && setPeriod(value)} aria-label="Visible range" className="max-w-full overflow-x-auto">
                {PERIODS.map(([id, label]) => (
                  <ToggleGroupItem key={id} value={id}>
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </span>
          </Hint>

          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 border-t pt-3 xl:ml-auto xl:w-auto xl:border-t-0 xl:pt-0">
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
              <Button size="sm" onClick={() => setWinOpen(true)} disabled={status === 'error'} className="max-sm:flex-1">
                <Gauge /> Performance report
              </Button>
            </Hint>
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0 overflow-hidden p-0">
        <ChartKey strategyId={strategyId} />
        <div className="relative h-[420px] sm:h-[520px] lg:h-[620px]">
          {status === 'loading' ? (
            <ChartLoading title={`Analysing ${symbol}`} description="Loading candles, strategy zones and trade signals…" />
          ) : status === 'error' ? (
            <div className="flex h-full items-center justify-center"><ErrorState title="Could not analyse this symbol" description={error} onRetry={() => setReloadKey((k) => k + 1)} /></div>
          ) : data && !data.available ? (
            <EmptyState title={`${strategy.name} is not available here`} description={data.reason} className="h-full" />
          ) : data?.candles?.length ? (
            <PremiumChart key={`${interval}-${strategyId}`} data={data} intraday={intraday} highlightTrade={selectedTrade} showAllZones={showAllZones} />
          ) : (
            <EmptyState title="No chart data available" description="Try another symbol or a longer range to view this strategy." className="h-full" action={<Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>Try again</Button>} />
          )}
        </div>
      </Card>

      <Notes items={notes} />

      <StrategyDetails strategy={strategy} data={data} selectedTrade={selectedTrade} intraday={intraday} />

      {data?.available && (
        <>
          <section className="flex flex-col gap-2">
            <SectionTitle>
              {symbol} · {data.window.from} to {data.window.to} · {data.trades.length} trades in view{data.zones ? ` · ${data.zones.length} zones` : ''}
            </SectionTitle>
            <Card>
              <CardContent className="py-4">
                <MetricGrid cols={5}>
                  <Metric label="Closed trades" hint="premium_trades_all" value={stats?.trades ?? 0} sub={`${data.bars.toLocaleString()} bars · ${stats?.open_trades ?? 0} open`} />
                  <Metric label="Win rate" hint="premium_win_rate" value={fmtPct(stats?.win_rate)} sub="Details in Performance report" />
                  <Metric label="Avg per trade" hint="premium_expectancy" value={fmtR(stats?.avg_r)} tone={stats?.avg_r} sub={`planned ${fmtNum(stats?.avg_planned_rr, 1)} : 1`} />
                  <Metric label="Simulated return" hint="premium_return" value={fmtPct(stats?.return_pct, 1)} tone={stats?.return_pct} sub={`closed/terminal drawdown ${fmtPct(stats?.max_drawdown_pct, 1)}`} />
                  <Metric label="Buy & hold" hint="premium_buy_hold" value={fmtPct(stats?.buy_hold_pct, 0)} sub="same history" />
                </MetricGrid>
              </CardContent>
            </Card>
          </section>

          <section className="flex flex-col gap-2">
            <SectionTitle>Trades in view{data.trades.length > 60 ? ' · latest 60 shown' : ''} · select a row for entry details</SectionTitle>
            <Card>
              <CardContent className="px-2">
                {trades.length === 0 ? (
                  <EmptyState title="No trades in this range" description="Try a longer range. Price must reach a zone before the strategy enters." className="py-10" />
                ) : (
                  <div className="min-w-0">
                    <Table containerClassName="max-h-80 overscroll-contain">
                      <TableHeader sticky>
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
                              tabIndex={0}
                              aria-selected={selectedTrade === t}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault();
                                  setSelectedTrade(selectedTrade === t ? null : t);
                                }
                              }}
                              className={cn('cursor-pointer', selectedTrade === t && 'bg-muted/60')}
                            >
                              <TableCell>
                                <Badge variant={t.side === 'long' ? 'gain' : 'loss'} className="capitalize">
                                  {t.kind || t.side}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-muted-foreground">{fmtTime(t.entry, intraday)}</TableCell>
                              <TableCell numeric>{fmtNum(t.entry_px)}</TableCell>
                              <TableCell className="text-muted-foreground">{t.status === 'open' ? 'Open at data end' : fmtTime(t.exit, intraday)}</TableCell>
                              <TableCell numeric className={toneClass(t.r_net)}>
                                {fmtR(t.r_net)}
                                {t.status === 'open' && <span className="ml-1 text-[11px] text-muted-foreground">estimate</span>}
                              </TableCell>
                              <TableCell numeric className={toneClass(t.pnl)}>
                                {fmtMoney(t.pnl)}
                              </TableCell>
                              <TableCell className="text-muted-foreground">{last?.reason === 'open_at_end' ? 'Marked at data end' : String(last?.reason || '—').replace(/_/g, ' ')}</TableCell>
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
        onPickStrategy={(id) => {
          setOverrides((all) => ({ ...all, [id]: {} }));
          setStrategyId(id);
        }}
      />
    </div>
  );
}
