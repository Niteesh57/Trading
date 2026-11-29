import { useEffect, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Inbox } from 'lucide-react';
import { cn, toneClass } from '@/lib/utils';
import { formatPercent } from '@/utils/formatters';
import { Skeleton } from '@/components/ui/misc';
import { Hint } from './Hint';

export { Hint, InfoHint } from './Hint';
export { ChartLoading } from './ChartLoading';

/** Label + value stat tile. `hint` is a tooltips.js id. */
export function Metric({ label, value, hint, sub, tone, className, valueClassName, size = 'default', ...props }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)} {...props}>
      <span className="truncate text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {hint ? <Hint id={hint}>{label}</Hint> : label}
      </span>
      <span
        className={cn(
          'truncate font-mono font-medium tabular-nums',
          size === 'lg' ? 'text-lg' : 'text-[13.5px]',
          tone && toneClass(tone),
          valueClassName
        )}
      >
        {value ?? '—'}
      </span>
      {sub != null && <span className="truncate text-[11px] text-muted-foreground">{sub}</span>}
    </div>
  );
}

/** Grid of metrics with hairline dividers. */
export function MetricGrid({ children, className, cols = 4 }) {
  const colClass = {
    2: 'grid-cols-2',
    3: 'grid-cols-2 sm:grid-cols-3',
    4: 'grid-cols-2 sm:grid-cols-4',
    5: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5',
    6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
  }[cols];
  return <div className={cn('grid gap-x-6 gap-y-4', colClass, className)}>{children}</div>;
}

/**
 * Signed percent / value with arrow. Flashes green/red when `value` changes (for live prices).
 */
export function PriceChange({ value, children, className, showArrow = true, flash = false, size = 'default' }) {
  const prev = useRef(value);
  const [flashKey, setFlashKey] = useState(0);
  const [dir, setDir] = useState(null);

  useEffect(() => {
    if (!flash) return;
    if (prev.current != null && value != null && value !== prev.current) {
      setDir(value > prev.current ? 'up' : 'down');
      setFlashKey((k) => k + 1);
    }
    prev.current = value;
  }, [value, flash]);

  const n = Number(value);
  const Arrow = n >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      key={flashKey}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-sm px-0.5 font-mono font-medium tabular-nums',
        size === 'sm' ? 'text-xs' : 'text-[13px]',
        toneClass(value),
        dir === 'up' && flashKey > 0 && 'animate-flash-up',
        dir === 'down' && flashKey > 0 && 'animate-flash-down',
        className
      )}
    >
      {showArrow && value != null && !Number.isNaN(n) && <Arrow className="size-3.5" />}
      {children ?? formatPercent(value)}
    </span>
  );
}

/** Animated live price – flashes on tick. */
export function LivePrice({ value, format, className }) {
  const prev = useRef(value);
  const [state, setState] = useState({ key: 0, dir: null });
  useEffect(() => {
    if (prev.current != null && value != null && value !== prev.current) {
      setState((s) => ({ key: s.key + 1, dir: value > prev.current ? 'up' : 'down' }));
    }
    prev.current = value;
  }, [value]);
  return (
    <span
      key={state.key}
      className={cn(
        'rounded-md font-mono tabular-nums',
        state.dir === 'up' && 'animate-flash-up',
        state.dir === 'down' && 'animate-flash-down',
        className
      )}
    >
      {format ? format(value) : value}
    </span>
  );
}

export function PageHeader({ title, description, actions, icon: Icon, className, children }) {
  return (
    <div className={cn('flex min-w-0 flex-wrap items-end justify-between gap-4', className)}>
      <div className="flex min-w-0 max-w-full flex-1 basis-64 items-center gap-3">
        {Icon && (
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card">
            <Icon className="size-4.5" />
          </div>
        )}
        <div className="min-w-0">
          <h1 className="text-xl leading-snug font-semibold tracking-tight wrap-break-word">{title}</h1>
          {description && <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{actions}</div>}
      {children}
    </div>
  );
}

export function SectionTitle({ children, hint, actions, className }) {
  return (
    <div className={cn('mb-3 flex items-center justify-between gap-2', className)}>
      <h2 className="text-[13px] font-semibold">{hint ? <Hint id={hint}>{children}</Hint> : children}</h2>
      {actions}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 px-6 py-14 text-center', className)}>
      <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </div>
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-sm text-[13px] text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', description, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <p className="text-sm font-medium text-loss">{title}</p>
      {description && <p className="max-w-md text-[13px] text-muted-foreground">{description}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-1 text-[13px] font-medium underline underline-offset-4">
          Try again
        </button>
      )}
    </div>
  );
}

/* ── Skeleton presets ─────────────────────────────────────────────────── */
export function SkeletonRows({ rows = 6, className }) {
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-8 w-full" />
      ))}
    </div>
  );
}

export function SkeletonCards({ count = 8, className }) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4', className)}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-28 rounded-xl" />
      ))}
    </div>
  );
}

export function SkeletonChart({ className }) {
  return <Skeleton className={cn('h-[450px] w-full rounded-xl', className)} />;
}

export function SkeletonPanel({ className }) {
  return (
    <div className={cn('flex flex-col gap-4 rounded-xl border bg-card p-5', className)}>
      <Skeleton className="h-4 w-40" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Full-width loading fallback for Suspense boundaries. */
export function ViewFallback() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-7 w-56" />
      <SkeletonPanel />
      <SkeletonRows rows={5} />
    </div>
  );
}
