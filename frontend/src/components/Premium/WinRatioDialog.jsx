import { useCallback, useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ErrorState, Hint, MetricGrid } from '@/components/shared';
import { cn, toneClass } from '@/lib/utils';
import { comparePremium, getPremiumWinRatio } from '@/services/api';
import { fmtNum, fmtPct, fmtR } from './premiumFormat';

const VERDICT = {
  favourable: { label: 'Favourable', variant: 'gain' },
  mixed: { label: 'Mixed', variant: 'info' },
  weakening: { label: 'Weakening', variant: 'warn' },
  unfavourable: { label: 'Unfavourable', variant: 'loss' },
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
    return <p className="py-6 text-center text-sm text-muted-foreground">This strategy produced no trades on {data.symbol} with these settings and timeframe.</p>;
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
        Winning {fmtPct(o.win_rate)} of trades looks low, but with winners averaging {fmtNum(o.avg_win_r, 1)} R and losers {fmtNum(o.avg_loss_r, 1)} R the strategy only needs{' '}
        {fmtPct(o.breakeven_win_rate)} to break even.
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
          <Metric label="Account return" hint="premium_return" value={fmtPct(account.return_pct, 1)} tone={account.return_pct} sub="2% risk per trade, no leverage" />
          <Metric label="Max drawdown" hint="premium_drawdown" value={fmtPct(account.max_drawdown_pct, 1)} tone={-1} />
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
        {r.notes.map((n) => (
          <li key={n} className="pl-[18px]">
            {n}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CompareTable({ data, current, onPick }) {
  const best = data.rows
    .filter((x) => x.available && x.trades >= 10 && x.expectancy_r > 0)
    .sort((a, b) => b.expectancy_r - a.expectancy_r)[0]?.strategy;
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
                        {x.strategy === best && <Badge variant="gain">Best fit</Badge>}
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
        &ldquo;Best fit&rdquo; needs at least 10 trades and a positive average. Click a name to switch to that strategy.
      </p>
    </div>
  );
}
/** "Know the win ratio": what the strategy would have done on this symbol, and how it compares with the other strategies. */
export default function WinRatioDialog({ open, onOpenChange, strategyId, strategyName, symbol, interval, settings, onPickStrategy }) {
  const [tab, setTab] = useState('this');
  const [report, setReport] = useState({ state: 'idle' });
  const [compare, setCompare] = useState({ state: 'idle' });
  const compareCtl = useRef(null);

  // This strategy's report loads whenever the dialog opens or the inputs change.
  useEffect(() => {
    if (!open) return undefined;
    const ctl = new AbortController();
    setTab('this');
    compareCtl.current?.abort();
    setCompare({ state: 'idle' });
    setReport({ state: 'loading' });
    getPremiumWinRatio({ strategy: strategyId, symbol, interval, settings }, ctl.signal)
      .then((data) => setReport({ state: 'ok', data }))
      .catch((err) => err.name !== 'AbortError' && setReport({ state: 'error', message: err.message }));
    return () => ctl.abort();
  }, [open, strategyId, symbol, interval, settings]);

  // The comparison starts when its tab is opened. It is started from the event, not from an effect that watches its own
  // state, because such an effect cancels the request it just started.
  const loadCompare = useCallback(() => {
    compareCtl.current?.abort();
    const ctl = new AbortController();
    compareCtl.current = ctl;
    setCompare({ state: 'loading' });
    comparePremium({ symbol, interval }, ctl.signal)
      .then((data) => setCompare({ state: 'ok', data }))
      .catch((err) => err.name !== 'AbortError' && setCompare({ state: 'error', message: err.message }));
  }, [symbol, interval]);

  const changeTab = (value) => {
    setTab(value);
    if (value === 'compare' && compare.state === 'idle') loadCompare();
  };

  useEffect(() => () => compareCtl.current?.abort(), []);

  const loading = (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
      <Spinner className="size-4" /> Running {strategyName} on {symbol}…
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Win ratio · {symbol} · {strategyName}
          </DialogTitle>
          <DialogDescription>What these rules would have done on past data, after fees and slippage. Not a forecast.</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={changeTab}>
          <TabsList variant="line">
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
