import { memo, useMemo } from 'react';
import { Hint } from '@/components/shared/Hint';
import { cn } from '@/lib/utils';

/** Tile background for a % change: opacity steps of the gain/loss token, neutral near zero. */
// eslint-disable-next-line react/only-export-components
export function getSectorTileClass(pct) {
  const n = Number(pct);
  if (pct == null || Number.isNaN(n) || Math.abs(n) < 0.05) return 'bg-muted';
  const a = Math.abs(n);
  if (n > 0) {
    if (a < 0.5) return 'bg-gain/15';
    if (a < 1) return 'bg-gain/30';
    if (a < 2) return 'bg-gain/50';
    return 'bg-gain/70';
  }
  if (a < 0.5) return 'bg-loss/15';
  if (a < 1) return 'bg-loss/30';
  if (a < 2) return 'bg-loss/50';
  return 'bg-loss/70';
}

/** Binary-split treemap layout in percentage units (0–100). */
// eslint-disable-next-line react/only-export-components
export function computeTreemap(items, x, y, w, h) {
  if (!items || items.length === 0) return [];
  if (items.length === 1) {
    return [{ item: items[0], x, y, w, h }];
  }

  const total = items.reduce((sum, it) => sum + (it.total_weight_pct || 1), 0);
  if (total <= 0) return [];

  const half = total / 2.0;
  let accum = 0.0;
  let splitIdx = 1;
  for (let i = 0; i < items.length; i++) {
    accum += items[i].total_weight_pct || 1;
    if (accum >= half) {
      splitIdx = Math.max(1, i);
      break;
    }
  }

  const group1 = items.slice(0, splitIdx);
  const group2 = items.slice(splitIdx);
  const weight1 = group1.reduce((sum, it) => sum + (it.total_weight_pct || 1), 0);
  const ratio = weight1 / total;

  if (w >= h) {
    const w1 = w * ratio;
    return [...computeTreemap(group1, x, y, w1, h), ...computeTreemap(group2, x + w1, y, w - w1, h)];
  }
  const h1 = h * ratio;
  return [...computeTreemap(group1, x, y, w, h1), ...computeTreemap(group2, x, y + h1, w, h - h1)];
}

function fmtPct(v) {
  const n = Number(v) || 0;
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function SectorTreemap({ sectors = [], selectedSector = 'All', onSelectSector, height = 440 }) {
  const layout = useMemo(() => {
    if (!sectors || sectors.length === 0) return [];
    const sorted = [...sectors].sort((a, b) => (b.total_weight_pct || 0) - (a.total_weight_pct || 0));
    return computeTreemap(sorted, 0, 0, 100, 100);
  }, [sectors]);

  return (
    <div className="relative h-(--map-h) w-full overflow-hidden rounded-lg" style={{ '--map-h': `${height}px` }}>
      {layout.map(({ item, x, y, w, h }) => {
        const isSelected = selectedSector === item.sector;
        const isLarge = w >= 26 && h >= 28;
        const isMedium = !isLarge && w >= 14 && h >= 16;
        const isTiny = w < 9 || h < 12;
        const weight = item.total_weight_pct || 0;

        return (
          <Hint
            key={item.sector}
            label={item.symbol ? `${item.sector} (${item.symbol})` : item.sector}
            body={`${fmtPct(item.avg_change_pct)} today · ${weight.toFixed(1)}% weight · ${item.gainers || 0} up / ${item.losers || 0} down`}
            asChild
          >
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectSector?.(isSelected ? 'All' : item.sector)}
              className={cn(
                'absolute top-(--y) left-(--x) h-(--h) w-(--w) cursor-pointer overflow-hidden border border-background p-0 text-left text-foreground outline-none transition-[filter] duration-150 hover:brightness-110 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring',
                getSectorTileClass(item.avg_change_pct),
                isSelected && 'z-10 ring-2 ring-foreground ring-inset'
              )}
              style={{ '--x': `${x}%`, '--y': `${y}%`, '--w': `${w}%`, '--h': `${h}%` }}
            >
              <span className="flex size-full flex-col items-center justify-center gap-0.5 p-1.5 text-center">
                <span
                  className={cn(
                    'max-w-full truncate font-medium',
                    isLarge ? 'text-sm' : isMedium ? 'text-xs' : isTiny ? 'text-[9px]' : 'text-[11px]'
                  )}
                >
                  {item.sector}
                </span>
                {!isTiny && (
                  <span className={cn('font-mono font-semibold tabular-nums', isLarge ? 'text-base' : 'text-[11px]')}>
                    {fmtPct(item.avg_change_pct)}
                  </span>
                )}
                {(isLarge || isMedium) && item.symbol && (
                  <span className="flex items-center gap-1.5 font-mono text-[10px] text-foreground/70 tabular-nums">
                    <span>{item.symbol}</span>
                    {weight > 0 && <span>{weight.toFixed(1)}%</span>}
                  </span>
                )}
              </span>
            </button>
          </Hint>
        );
      })}
    </div>
  );
}

export default memo(SectorTreemap);
