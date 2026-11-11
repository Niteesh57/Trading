import { memo } from 'react';
import { Clock } from 'lucide-react';
import { useEasternClock } from './easternClock';
import { formatUSTimeLabel } from './eventUtils';

/** Red "now" line inside the hour row it belongs to. Renders nothing for other hours. */
export const NowLine = memo(function NowLine({ hour }) {
  const { hour: h, minute } = useEasternClock();
  if (h !== hour) return null;
  const pct = Math.round((minute / 60) * 100);
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-(--now) z-10 flex -translate-y-1/2 items-center"
      style={{ '--now': `${pct}%` }}
    >
      <span className="-ml-1 size-2 shrink-0 rounded-full bg-loss" />
      <span className="h-px flex-1 bg-loss" />
      <span className="ml-1.5 rounded-sm bg-card px-1 font-mono text-[10px] text-loss tabular-nums">
        {formatUSTimeLabel(h, minute)}
      </span>
    </div>
  );
});

/** "10:42 AM ET" label for the toolbar. */
export const EasternClockLabel = memo(function EasternClockLabel() {
  const { hour, minute } = useEasternClock();
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Clock className="size-3.5" />
      <span className="font-mono text-foreground tabular-nums">{formatUSTimeLabel(hour, minute)} ET</span>
      <span className="hidden sm:inline">· Market 9:30 AM–4:00 PM</span>
    </span>
  );
});
