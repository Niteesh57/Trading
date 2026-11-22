import { useCallback, useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChartLoading, ErrorState, Hint, MetricGrid } from '@/components/shared';
import { cn, toneClass } from '@/lib/utils';
import { comparePremium, getPremiumWinRatio } from '@/services/api';
import { fmtNum, fmtPct, fmtR } from './premiumFormat';

const VERDICT = {
  favourable: { label: 'Positive historical sample', variant: 'gain' },
  mixed: { label: 'Mixed historical sample', variant: 'info' },
  weakening: { label: 'Weaker recent sample', variant: 'warn' },
  unfavourable: { label: 'Non-positive historical sample', variant: 'loss' },
  insufficient: { label: 'Not enough trades', variant: 'secondary' },
};

const RELIABILITY = { insufficient: 'very small sample', low: 'small sample', moderate: 'moderate sample', good: 'good sample' };

/** Metric tile with a plain-text tooltip (the shared Metric takes tooltip ids only). */
function Metric({ label, value, sub, hint, tone }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="truncate text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {hint ? <Hint id={hint}>{label}</Hint> : label}
      </span>
      <span className={cn('truncate font-mono text-[13.5px] font-medium tabular-nums', tone != null && toneClass(tone))}>{value ?? '—'}</span>
      {sub != null && <span className="text-[11px] leading-snug text-muted-foreground">{sub}</span>}
    </div>
  );
}
function VerdictBadge({ verdict }) {
  const v = VERDICT[verdict?.level] || VERDICT.insufficient;
  return <Badge variant={v.variant}>{v.label}</Badge>;
}

function PeriodRow({ label, b }) {
  if (!b || !b.trades) {
    return (
      <TableRow>
        <TableCell className="whitespace-normal">{label}</TableCell>
        <TableCell numeric>0</TableCell>
        <TableCell colSpan={3} className="text-muted-foreground">
          No trades
        </TableCell>
      </TableRow>
    );
  }
  return (
    <TableRow>
      <TableCell className="whitespace-normal">{label}</TableCell>
      <TableCell numeric>{b.trades}</TableCell>
      <TableCell numeric>{fmtPct(b.win_rate)}</TableCell>
      <TableCell numeric className={toneClass(b.expectancy_r)}>
        {fmtR(b.expectancy_r)}
      </TableCell>
      <TableCell numeric>{b.profit_factor == null ? '—' : fmtNum(b.profit_factor)}</TableCell>
    </TableRow>
  );
}

function Report({ data }) {
  const { report: r, account } = data;
  const o = r.overall;
  if (!o.trades) {
    return <p className="py-6 text-center text-sm text-muted-foreground">This strategy produced no closed trades on {data.symbol} with these settings and timeframe. {account?.open_trades ? `${account.open_trades} position remains open at the end of the data and is excluded from the win rate.` : 'Review the rules and available history before drawing conclusions.'}</p>;
  }
  const ci = o.win_rate_ci95;
  const edge = o.edge_pts;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <VerdictBadge verdict={r.verdict} />
        <span className="text-[13px] text-muted-foreground">{r.verdict.text}</span>
      </div>

      <MetricGrid cols={4}>
        <Metric
          label="Win rate"
          value={fmtPct(o.win_rate)}
          sub={`${o.wins} of ${o.trades} trades${ci ? ` · range ${ci[0].toFixed(0)}–${ci[1].toFixed(0)}%` : ''}`}
          hint="premium_win_rate"
        />
        <Metric
          label="Payoff ratio"
          value={o.payoff_ratio == null ? '—' : `${fmtNum(o.payoff_ratio, 1)} : 1`}
          sub={`avg win ${fmtNum(o.avg_win_r, 1)} R · avg loss ${fmtNum(o.avg_loss_r, 1)} R`}
          hint="premium_payoff"
        />
        <Metric
          label="Break-even win rate"
          value={fmtPct(o.breakeven_win_rate)}
          sub={edge == null ? undefined : `${edge >= 0 ? '+' : ''}${edge.toFixed(1)} pts vs actual`}
          tone={edge}
          hint="premium_breakeven"
        />
        <Metric
          label="Avg per trade"
          value={fmtR(o.expectancy_r)}
          sub={o.expectancy_ci95 ? `range ${fmtNum(o.expectancy_ci95[0])} to ${fmtNum(o.expectancy_ci95[1])}` : undefined}
          tone={o.expectancy_r}
          hint="premium_expectancy"
        />
      </MetricGrid>

      <p className="text-[13px] leading-relaxed text-muted-foreground">
        Historical wins averaged {fmtNum(o.avg_win_r, 1)} R and losses {fmtNum(o.avg_loss_r, 1)} R. The break-even rate calculated from these observed payoffs is {fmtPct(o.breakeven_win_rate)}. These payoffs and win rates can change in future trades.
      </p>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Period</TableHead>
              <TableHead numeric>Trades</TableHead>
              <TableHead numeric><Hint id="premium_win_rate">Win rate</Hint></TableHead>
              <TableHead numeric><Hint id="premium_expectancy">Avg per trade</Hint></TableHead>
              <TableHead numeric><Hint id="premium_profit_factor">Profit factor</Hint></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <PeriodRow label="Full history" b={o} />
            <PeriodRow label={<Hint id="premium_first70">First 70%</Hint>} b={r.in_sample} />
            <PeriodRow
              label={<Hint id="premium_recent">{`Most recent 30%${r.history.recent_from ? ` (from ${r.history.recent_from})` : ''}`}</Hint>}
              b={r.recent}
            />
            {Object.entries(r.by_side || {}).map(([side, b]) => (
              <PeriodRow key={side} label={`${side === 'long' ? 'Long' : 'Short'} trades only`} b={b} />
            ))}
          </TableBody>
        </Table>
      </div>

      {account && (
        <MetricGrid cols={4}>
          <Metric label="Simulated return" hint="premium_return" value={fmtPct(account.return_pct, 1)} tone={account.return_pct} sub={`${fmtPct(data.settings?.risk_pct, 1)} risk per trade, no leverage`} />
          <Metric label="Closed/terminal drawdown" hint="premium_drawdown" value={fmtPct(account.max_drawdown_pct, 1)} tone={-1} />
          <Metric label="Buy & hold" hint="premium_buy_hold" value={fmtPct(account.buy_hold_pct, 0)} sub="same period" />
          <Metric label="Time in market" hint="premium_exposure" value={fmtPct(account.exposure_pct, 0)} />
        </MetricGrid>
      )}

      {data.confluence && (
        <div className="flex flex-col gap-2">
          <h4 className="text-[13px] font-semibold"><Hint id="premium_confirmations">Confirmations</Hint></h4>
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Confirmation</TableHead>
                  <TableHead numeric>Trades with it</TableHead>
                  <TableHead numeric>Avg with</TableHead>
                  <TableHead numeric>Avg without</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Object.entries(data.confluence.by_flag).map(([k, v]) => (
                  <TableRow key={k}>
                    <TableCell className="capitalize">{k.replace(/_/g, ' ')}</TableCell>
                    <TableCell numeric>{v.with.trades}</TableCell>
                    <TableCell numeric className={toneClass(v.with.avg_r)}>
                      {fmtR(v.with.avg_r)}
                    </TableCell>
                    <TableCell numeric className={toneClass(v.without.avg_r)}>
                      {fmtR(v.without.avg_r)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <ul className="flex flex-col gap-1 text-[11px] leading-snug text-muted-foreground">
        <li className="flex gap-1.5">
          <Info className="mt-px size-3 shrink-0" />
          <span>
            {r.history.bars.toLocaleString()} bars from {r.history.from} to {r.history.to} · {RELIABILITY[o.reliability]} ({o.trades} trades).
          </span>
        </li>
        {[...(r.notes || []), ...(data.diagnostics?.warnings || []), ...(data.data_quality?.warnings || []), data.methodology?.split].filter(Boolean).map((n, index) => (
          <li key={`${index}-${n}`} className="pl-[18px]">
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CompareTable({ data, current, onPick }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Strategy</TableHead>
              <TableHead numeric>Trades</TableHead>
              <TableHead numeric>
                <Hint id="premium_win_rate">Win rate</Hint> / <Hint id="premium_breakeven">needs</Hint>
              </TableHead>
              <TableHead numeric>
                <Hint id="premium_expectancy">Avg per trade</Hint>
              </TableHead>
              <TableHead numeric>
                <Hint id="premium_recent">Recent</Hint>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((x) =>
              x.available ? (
                <TableRow key={x.strategy} className={cn(x.strategy === current && 'bg-muted/40')}>
                  <TableCell className="whitespace-normal">
                    <div className="flex flex-col items-start gap-1">
                      <button type="button" className="cursor-pointer text-left font-medium underline-offset-2 hover:underline" onClick={() => onPick(x.strategy)}>
                        {x.name}
                      </button>
                      <div className="flex flex-wrap items-center gap-1">
                        <VerdictBadge verdict={x.verdict} />
                      </div>
                    </div>
                  </TableCell>
                  <TableCell numeric>{x.trades}</TableCell>
                  <TableCell numeric>
                    {fmtPct(x.win_rate)}
                    <span className="text-muted-foreground"> / {fmtPct(x.breakeven_win_rate)}</span>
                  </TableCell>
                  <TableCell numeric className={toneClass(x.expectancy_r)}>
                    {fmtR(x.expectancy_r)}
                  </TableCell>
                  <TableCell numeric className={toneClass(x.recent_expectancy_r)}>
                    {x.recent_trades ? (
                      <>
                        {fmtR(x.recent_expectancy_r)}
                        <span className="text-muted-foreground"> ({x.recent_trades})</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={x.strategy}>
                  <TableCell className="font-medium whitespace-normal">{x.name}</TableCell>
                  <TableCell colSpan={4} className="text-muted-foreground whitespace-normal">
                    Unavailable: {x.reason}
                  </TableCell>
                </TableRow>
              )
            )}
          </TableBody>
        </Table>
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        Default settings on {data.symbol} ({data.interval}). Win rate / needs: the actual win rate and the win rate required to break even. Recent: average per trade in the last 30% of the history, with its trade count.
        These are descriptive results, not evidence of the best future strategy for this stock. The recent period is not an untouched validation set. Click a name to load that strategy with its default settings.
      </p>
    </div>
  );
}
/** "Know the win ratio": what the strategy would have done on this symbol, and how it compares with the other strategies. */
export default function WinRatioDialog({ open, onOpenChange, strategyId, strategyName, symbol, interval, settings, onPickStrategy }) {
  const [tab, setTab] = useState('this');
  const [reportResponse, setReport] = useState({ state: 'idle' });
  const [compareResponse, setCompare] = useState({ state: 'idle' });
  const compareCtl = useRef(null);
  const reportKey = JSON.stringify([strategyId, symbol, interval, settings || null]);
  const compareKey = JSON.stringify([symbol, interval]);
  const report = reportResponse.key === reportKey ? reportResponse : { state: 'loading' };
  const compare = compareResponse.key === compareKey ? compareResponse : { state: 'idle' };

  // This strategy's report loads whenever the dialog opens or the inputs change.
  useEffect(() => {
    compareCtl.current?.abort();
    if (!open) return undefined;
    const ctl = new AbortController();
    setTab('this');
    setCompare({ key: compareKey, state: 'idle' });
    setReport({ key: reportKey, state: 'loading' });
    getPremiumWinRatio({ strategy: strategyId, symbol, interval, settings }, ctl.signal)
      .then((data) => !ctl.signal.aborted && setReport({ key: reportKey, state: 'ok', data }))
      .catch((err) => !ctl.signal.aborted && err.name !== 'AbortError' && setReport({ key: reportKey, state: 'error', message: err.message }));
    return () => {
      ctl.abort();
      compareCtl.current?.abort();
    };
  }, [open, strategyId, symbol, interval, settings, reportKey, compareKey]);

  // The comparison starts when its tab is opened. It is started from the event, not from an effect that watches its own
  // state, because such an effect cancels the request it just started.
  const loadCompare = useCallback(() => {
    compareCtl.current?.abort();
    const ctl = new AbortController();
    compareCtl.current = ctl;
    setCompare({ key: compareKey, state: 'loading' });
    comparePremium({ symbol, interval }, ctl.signal)
      .then((data) => !ctl.signal.aborted && setCompare({ key: compareKey, state: 'ok', data }))
      .catch((err) => !ctl.signal.aborted && err.name !== 'AbortError' && setCompare({ key: compareKey, state: 'error', message: err.message }));
  }, [symbol, interval, compareKey]);

  const changeTab = (value) => {
    setTab(value);
    if (value === 'compare' && compare.state === 'idle') loadCompare();
  };

  useEffect(() => () => compareCtl.current?.abort(), []);

  const loading = (
    <ChartLoading compact title={`Preparing ${symbol} report`} description={`Evaluating ${strategyName} across the available history…`} className="rounded-xl border" />
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] min-w-0 max-w-4xl overflow-y-auto p-4 sm:p-6 [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle className="leading-snug">
            Performance report · {symbol} · {strategyName}
          </DialogTitle>
          <DialogDescription>What these rules would have done on past data, after fees and slippage. Not a forecast.</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={changeTab}>
          <TabsList variant="line" className="max-w-full overflow-x-auto">
            <TabsTrigger value="this">This strategy</TabsTrigger>
            <TabsTrigger value="compare">Compare strategies</TabsTrigger>
          </TabsList>
          <TabsContent value="this" className="pt-4">
            {report.state === 'loading' && loading}
            {report.state === 'error' && <ErrorState description={report.message} />}
            {report.state === 'ok' && (report.data.available ? <Report data={report.data} /> : <p className="py-8 text-center text-sm text-muted-foreground">Not available: {report.data.reason}</p>)}
          </TabsContent>
          <TabsContent value="compare" className="pt-4">
            {compare.state === 'loading' && loading}
            {compare.state === 'error' && <ErrorState description={compare.message} onRetry={loadCompare} />}
            {compare.state === 'ok' && (
              <CompareTable
                data={compare.data}
                current={strategyId}
                onPick={(id) => {
                  onPickStrategy?.(id);
                  onOpenChange(false);
                }}
              />
            )}
          </TabsContent>
        </Tabs>
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
