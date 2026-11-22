import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Hint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { PERIODS } from '@/lib/chartIntervals';

const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

function formatGrowth(pct) {
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
  const abs = Math.abs(pct);
  // Very old, split-adjusted starts (e.g. "Max") can be thousands of percent: keep the chip short.
  return `${sign}${abs >= 10000 ? COMPACT.format(abs) : abs.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/**
 * Growth over the selected range: from the close of the first bar in the range to the latest price (same base as Compare).
 * Yahoo only publishes a fixed 52-week change, so this is computed from the same candles the chart draws:
 * it follows the range buttons (1M, 6M, 1Y, 5Y, Max) and the adjusted / raw price setting.
 */
export default function RangeReturn({ candles, period, className }) {
  const stats = useMemo(() => {
    if (!candles || candles.length < 2) return null;
    const first = candles[0];
    const last = candles[candles.length - 1];
    const start = Number(first.close);
    const end = Number(last.close);
    if (!(start > 0) || !Number.isFinite(end)) return null;
    return { start, end, pct: (end / start - 1) * 100 };
  }, [candles]);

  if (!stats) return null;
  const label = PERIODS.find((p) => p.id === period)?.label || String(period || '').toUpperCase();
  const up = stats.pct >= 0;
  const Arrow = up ? ArrowUpRight : ArrowDownRight;

  return (
    <Hint id="range_return" asChild>
      <span
        className={cn(
          'pointer-events-auto inline-flex cursor-help items-center gap-1.5 rounded-md border bg-card/85 px-2 py-1 text-[11px] backdrop-blur-sm',
          className
        )}
      >
        <span className="font-medium text-muted-foreground">{label}</span>
        <span className={cn('inline-flex items-center font-mono text-xs font-semibold tabular-nums', up ? 'text-gain' : 'text-loss')}>
          <Arrow className="size-3.5" />
          {formatGrowth(stats.pct)}
        </span>
        <span className="hidden font-mono text-muted-foreground tabular-nums md:inline">
          {formatCurrency(stats.start)} → {formatCurrency(stats.end)}
        </span>
      </span>
    </Hint>
  );
}
