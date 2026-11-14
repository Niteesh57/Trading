import { memo, useMemo } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Hint, Metric, MetricGrid, PriceChange } from '@/components/shared';
import StockLogo from '@/components/shared/StockLogo';
import { cn, toneClass } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { GAP_LEADER, signed } from './scannerUtils';

/** Clickable leader tile: label, symbol, headline value and a secondary line. */
function LeaderCard({ label, hint, stock, value, valueClassName, detail, onSelectStock }) {
  const select = () => stock && onSelectStock?.(stock.symbol);
  return (
    <Card
      role={stock ? 'button' : undefined}
      tabIndex={stock ? 0 : undefined}
      onClick={select}
      onKeyDown={(e) => {
        if (e.key === 'Enter') select();
      }}
      className={cn(
        'flex flex-col gap-3 p-4 outline-none',
        stock && 'cursor-pointer transition-colors duration-150 hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50'
      )}
    >
      <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {hint ? <Hint id={hint}>{label}</Hint> : label}
      </span>
      {stock ? (
        <>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <StockLogo symbol={stock.symbol} name={stock.name} logoUrl={stock.logo_url} size="sm" />
              <div className="min-w-0">
                <div className="font-mono text-sm font-semibold">{stock.symbol}</div>
                <p className="truncate text-[12px] text-muted-foreground" title={stock.name}>
                  {stock.name}
                </p>
              </div>
            </div>
            <span className={cn('shrink-0 font-mono text-lg font-semibold tabular-nums', valueClassName)}>{value}</span>
          </div>
          <div className="flex items-center justify-between border-t pt-2 text-[12px] text-muted-foreground">{detail}</div>
        </>
      ) : (
        <p className="text-[13px] text-muted-foreground">No data</p>
      )}
    </Card>
  );
}

function ScannerSummary({ summary = {}, stocks = [], totalScanned = 0, onSelectStock }) {
  const stats = useMemo(() => {
    const n = stocks.length;
    const avgRvol = n ? stocks.reduce((s, x) => s + (Number(x.rvol) || 0), 0) / n : null;
    return {
      gappers: stocks.filter((s) => Math.abs(s.gap_pct || 0) >= GAP_LEADER).length,
      aboveVwap: stocks.filter((s) => s.is_above_vwap).length,
      avgRvol,
    };
  }, [stocks]);

  const breakouts = summary.active_breakouts_count || 0;
  const ratio = totalScanned ? Math.round((breakouts / totalScanned) * 100) : 0;
  const top = summary.top_breakout || stocks[0];
  const rvolLeader = summary.highest_rvol;
  const gapLeader = summary.top_gapper;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="pt-4">
          <MetricGrid cols={6}>
            <Metric label="Scanned" value={totalScanned || '—'} />
            <Metric label="ORB breakouts" hint="orb_15m" value={breakouts} sub={`${ratio}% of universe`} />
            <Metric label={`Gappers ≥${GAP_LEADER}%`} hint="gap_pct" value={stats.gappers} />
            <Metric label="Avg RVOL" hint="rel_volume" value={stats.avgRvol != null ? `${stats.avgRvol.toFixed(2)}x` : '—'} />
            <Metric label="Above VWAP" hint="vwap" value={stocks.length ? `${stats.aboveVwap} / ${stocks.length}` : '—'} />
            <Metric
              label="SPY"
              hint="spy_benchmark"
              value={summary.spy_benchmark_change_pct != null ? signed(summary.spy_benchmark_change_pct) : '—'}
              tone={summary.spy_benchmark_change_pct}
            />
          </MetricGrid>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <LeaderCard
          label="Top setup"
          hint="momentum_score"
          stock={top}
          value={top ? formatCurrency(top.current_price) : null}
          onSelectStock={onSelectStock}
          detail={
            top && (
              <>
                <span className={cn('font-mono', toneClass(top.gap_pct))}>Gap {signed(top.gap_pct)}</span>
                <PriceChange value={top.price_change_pct} size="sm" />
                <span className="font-mono">Score {top.momentum_score}/10</span>
              </>
            )
          }
        />
        <LeaderCard
          label="Highest RVOL"
          hint="rel_volume"
          stock={rvolLeader}
          value={rvolLeader ? `${rvolLeader.rvol}x` : null}
          valueClassName="text-info"
          onSelectStock={onSelectStock}
          detail={
            rvolLeader && (
              <>
                <PriceChange value={rvolLeader.price_change_pct} size="sm" />
                <span className="font-mono">{formatCurrency(rvolLeader.current_price)}</span>
              </>
            )
          }
        />
        <LeaderCard
          label="Largest gap"
          hint="gap_pct"
          stock={gapLeader}
          value={gapLeader ? signed(gapLeader.gap_pct) : null}
          valueClassName={gapLeader ? toneClass(gapLeader.gap_pct) : undefined}
          onSelectStock={onSelectStock}
          detail={
            gapLeader && (
              <>
                <span>
                  Open <span className="font-mono">{formatCurrency(gapLeader.open_price)}</span>
                </span>
                <span>
                  Prev <span className="font-mono">{formatCurrency(gapLeader.previous_close)}</span>
                </span>
              </>
            )
          }
        />
      </div>
    </div>
  );
}

export default memo(ScannerSummary);
