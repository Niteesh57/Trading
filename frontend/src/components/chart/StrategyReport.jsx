import { useMemo } from 'react';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, Hint, Metric, MetricGrid } from '@/components/shared';
import { cn } from '@/lib/utils';
import { describeStrategy } from '@/lib/strategies';
import { formatCurrency } from '@/utils/formatters';

export const BACKTEST_DISCLAIMER = 'Hypothetical backtest on the loaded candles. Past performance does not guarantee future results.';

const pct = (v, digits = 1, sign = false) => (typeof v === 'number' && Number.isFinite(v) ? `${sign && v > 0 ? '+' : ''}${v.toFixed(digits)}%` : '-');

function fmtTime(t) {
  if (typeof t === 'number') {
    return new Date(t * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  }
  return String(t ?? '-');
}

/** Small equity curve drawn with SVG tokens (stroke follows the theme). */
export function EquityCurve({ equity, initialCapital }) {
  const path = useMemo(() => {
    if (!equity || equity.length < 2) return null;
    const values = equity.map((e) => e.value);
    let min = Math.min(...values, initialCapital ?? Infinity);
    let max = Math.max(...values, initialCapital ?? -Infinity);
    if (max === min) {
      max += 1;
      min -= 1;
    }
    const W = 300;
    const H = 80;
    const x = (i) => (i / (values.length - 1)) * W;
    const y = (v) => H - ((v - min) / (max - min)) * (H - 6) - 3;
    const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    return { d, base: typeof initialCapital === 'number' ? y(initialCapital) : null, W, H, up: values[values.length - 1] >= values[0] };
  }, [equity, initialCapital]);

  if (!path) return <p className="text-[12px] text-muted-foreground">Not enough data for an equity curve.</p>;
  return (
    <svg viewBox={`0 0 ${path.W} ${path.H}`} preserveAspectRatio="none" className="h-20 w-full rounded-md border bg-card" role="img" aria-label="Equity curve">
      {path.base !== null && <line x1="0" x2={path.W} y1={path.base} y2={path.base} stroke="var(--border)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      <path d={path.d} fill="none" stroke={path.up ? 'var(--gain)' : 'var(--loss)'} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * Strategy report: exact rules, backtest assumptions, statistics, equity curve, trades (click to zoom the
 * chart to a trade), warnings and a disclaimer. Everything comes from the backtest of the loaded candles.
 */
export default function StrategyReport({ strategyDef, result, selectedTradeId, onSelectTrade, onRemove, className }) {
  const description = useMemo(() => {
    if (!strategyDef) return null;
    try {
      return describeStrategy(strategyDef);
    } catch {
      return null;
    }
  }, [strategyDef]);

  if (!strategyDef) {
    return <EmptyState title="No strategy applied" description="Pick one from Strategies to see its signals and a backtest." className={className} />;
  }

  const stats = result?.stats;
  const a = result?.assumptions;
  const trades = result?.trades || [];

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[13px] font-semibold">{strategyDef.name}</h3>
            {strategyDef.category && <Badge variant="outline">{strategyDef.category}</Badge>}
          </div>
          {strategyDef.description && <p className="text-[12px] text-muted-foreground">{strategyDef.description}</p>}
        </div>
        {onRemove && (
          <Hint id="strategy_badge_remove" asChild>
            <Button variant="ghost" size="icon-sm" onClick={onRemove} aria-label="Remove strategy">
              <Trash2 />
            </Button>
          </Hint>
        )}
      </div>

      {description && (
        <div className="flex flex-col gap-1.5 rounded-lg border bg-muted/40 p-3 text-[12px]">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Rules</span>
          <p>
            <span className="font-semibold">Buy when </span>
            {description.entryText}
          </p>
          <p>
            <span className="font-semibold">Sell when </span>
            {description.exitText}
          </p>
          {description.indicatorLines?.length > 0 && (
            <ul className="mt-0.5 flex flex-col gap-0.5 font-mono text-[11px] text-muted-foreground">
              {description.indicatorLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {result?.noRules && <p className="text-[12px] text-muted-foreground">This preset has no entry and exit rules, so it only adds its indicators to the chart.</p>}
      {result?.error && <p className="text-[12px] text-warn">Backtest failed: {result.error}</p>}
      {!result && <p className="text-[12px] text-muted-foreground">Waiting for candles…</p>}

      {stats && a && (
        <>
          <p className="text-[11px] text-muted-foreground">
            Fills at the next bar&apos;s open · fee {a.feePct}% · slippage {a.slippagePct}% · starting capital {formatCurrency(a.initialCapital, 0)} · {a.positionPct}% of
            equity per trade · {stats.bars} bars
          </p>
          <MetricGrid cols={3}>
            <Metric label="Trades" hint="strategy_trades" value={stats.trades} />
            <Metric label="Win rate" hint="strategy_win_rate" value={stats.trades ? pct(stats.winRate, 1) : '-'} />
            <Metric label="Profit factor" hint="strategy_profit_factor" value={Number.isFinite(stats.profitFactor) ? stats.profitFactor.toFixed(2) : stats.trades ? 'No losses' : '-'} />
            <Metric label="Net profit" hint="strategy_net_profit" value={pct(stats.netProfitPct, 1, true)} tone={stats.netProfitPct} sub={formatCurrency(stats.netProfit, 0)} />
            <Metric label="Max drawdown" hint="strategy_max_drawdown" value={pct(stats.maxDrawdownPct == null ? null : -Math.abs(stats.maxDrawdownPct), 1)} tone={-1} />
            <Metric label="Buy & hold" hint="strategy_buy_hold" value={pct(stats.buyHoldPct, 1, true)} tone={stats.buyHoldPct} />
            <Metric label="Exposure" hint="strategy_exposure" value={pct(stats.exposurePct, 0)} />
          </MetricGrid>
          <EquityCurve equity={result.equity} initialCapital={a.initialCapital} />
        </>
      )}

      {result?.warnings?.length > 0 && (
        <ul className="flex flex-col gap-1">
          {result.warnings.map((w) => (
            <li key={w} className="flex items-start gap-1.5 text-[12px] text-warn">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}

      {trades.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <Hint id="strategy_trade_row">
            <span className="text-[11px] font-medium tracking-wide uppercase">Trades</span>
          </Hint>
          <div className="max-h-64 overflow-auto rounded-lg border">
            <Table>
              <TableHeader sticky>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Entry</TableHead>
                  <TableHead>Exit</TableHead>
                  <TableHead numeric>P&amp;L</TableHead>
                  <TableHead numeric>Bars</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trades.map((t) => (
                  <TableRow
                    key={t.id}
                    onClick={() => onSelectTrade?.(t)}
                    data-state={selectedTradeId === t.id ? 'selected' : undefined}
                    className="cursor-pointer data-[state=selected]:bg-muted"
                  >
                    <TableCell className="font-mono tabular-nums">{t.id}</TableCell>
                    <TableCell className="text-[12px]">
                      {fmtTime(t.entryTime)}
                      <span className="ml-1 font-mono text-muted-foreground">{formatCurrency(t.entryPrice)}</span>
                    </TableCell>
                    <TableCell className="text-[12px]">
                      {t.open ? <Badge variant="info">Open</Badge> : fmtTime(t.exitTime)}
                      {!t.open && <span className="ml-1 font-mono text-muted-foreground">{formatCurrency(t.exitPrice)}</span>}
                    </TableCell>
                    <TableCell numeric className={cn('font-mono tabular-nums', t.pnlPct >= 0 ? 'text-gain' : 'text-loss')}>
                      {pct(t.pnlPct, 2, true)}
                    </TableCell>
                    <TableCell numeric className="font-mono tabular-nums">
                      {t.bars}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      <p className="rounded-md border border-dashed p-2 text-[11px] text-muted-foreground">{BACKTEST_DISCLAIMER}</p>
    </div>
  );
}
