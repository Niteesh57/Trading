import { cn } from '@/lib/utils';
import { clampPct } from './format';

/**
 * Thin low–high track with a marker for the current value.
 * `low`, `high`, `value` are numbers; optional `mid` draws a second (hollow) marker.
 */
export function RangeBar({ low, high, value, mid, className, lowLabel, highLabel }) {
  const span = Number(high) - Number(low);
  const ok = Number.isFinite(span) && span > 0;
  const pos = ok && value != null ? clampPct(((value - low) / span) * 100) : null;
  const midPos = ok && mid != null ? clampPct(((mid - low) / span) * 100) : null;

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="relative h-1.5 w-full rounded-full bg-muted">
        {pos != null && (
          <>
            <div className="absolute inset-y-0 left-0 w-(--pos) rounded-full bg-foreground/25" style={{ '--pos': `${pos}%` }} />
            <div
              className="absolute top-1/2 left-(--pos) size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-foreground"
              style={{ '--pos': `${pos}%` }}
            />
          </>
        )}
        {midPos != null && (
          <div
            className="absolute top-1/2 left-(--mid) size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-card"
            style={{ '--mid': `${midPos}%` }}
          />
        )}
      </div>
      {(lowLabel || highLabel) && (
        <div className="flex justify-between font-mono text-[11px] text-muted-foreground tabular-nums">
          <span>{lowLabel}</span>
          <span>{highLabel}</span>
        </div>
      )}
    </div>
  );
}

export default RangeBar;
