import { ChartNoAxesCombined } from 'lucide-react';
import { Spinner } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

/** A reserved chart surface while data loads. The illustration is a placeholder, never market data. */
export function ChartLoading({ title = 'Loading chart', description = 'Preparing the latest market data…', className, compact = false, overlay = false }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn('relative isolate flex min-w-0 items-center justify-center overflow-hidden bg-card', compact ? 'min-h-52' : 'h-(--loading-height) [--loading-height:420px] sm:[--loading-height:520px] lg:[--loading-height:620px]', overlay && 'absolute inset-0 h-full', className)}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-5 flex flex-col justify-between opacity-60 sm:inset-8">
        {Array.from({ length: 5 }, (_, i) => <div key={i} className="h-px w-full bg-border/60" />)}
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-8 bottom-8 flex h-1/3 items-end justify-between gap-2 opacity-40 motion-safe:animate-pulse sm:inset-x-12">
        {['h-1/4', 'h-2/5', 'h-1/3', 'h-3/5', 'h-1/2', 'h-2/5', 'h-3/4', 'h-3/5', 'h-4/5', 'h-2/3', 'h-full', 'h-4/5'].map((height, i) => (
          <div key={i} className={cn('w-full max-w-8 rounded-t-sm bg-muted-foreground/15', height)} />
        ))}
      </div>
      <div className="relative mx-5 flex max-w-sm flex-col items-center gap-3 rounded-2xl border bg-card/95 px-6 py-5 text-center shadow-xs">
        <div aria-hidden="true" className="flex size-10 items-center justify-center rounded-xl border bg-muted/50 text-muted-foreground">
          <ChartNoAxesCombined className="size-5" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium">
          <span aria-hidden="true"><Spinner className="size-3.5 motion-reduce:animate-none" /></span>
          <span>{title}</span>
        </div>
        {description && <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}
