import { forwardRef } from 'react';
import { Separator as SeparatorP, Switch as SwitchP, ScrollArea as ScrollP, Label as LabelP } from 'radix-ui';
import { cn } from '@/lib/utils';

export function Separator({ className, orientation = 'horizontal', decorative = true, ...props }) {
  return (
    <SeparatorP.Root
      decorative={decorative}
      orientation={orientation}
      className={cn('shrink-0 bg-border', orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px', className)}
      {...props}
    />
  );
}

export function Switch({ className, ...props }) {
  return (
    <SwitchP.Root
      className={cn(
        'peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input',
        className
      )}
      {...props}
    >
      <SwitchP.Thumb className="pointer-events-none block size-4 rounded-full bg-background shadow-sm ring-0 transition-transform duration-200 data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0.5" />
    </SwitchP.Root>
  );
}

export function ScrollArea({ className, children, viewportClassName, viewportRef, ...props }) {
  return (
    <ScrollP.Root className={cn('relative overflow-hidden', className)} {...props}>
      {/* Radix wraps children in a `display: table` div that grows with its content and clips it; force block. */}
      <ScrollP.Viewport ref={viewportRef} className={cn('size-full rounded-[inherit] [&>div]:block!', viewportClassName)}>
        {children}
      </ScrollP.Viewport>
      <ScrollBar />
      <ScrollBar orientation="horizontal" />
      <ScrollP.Corner />
    </ScrollP.Root>
  );
}

export function ScrollBar({ className, orientation = 'vertical', ...props }) {
  return (
    <ScrollP.ScrollAreaScrollbar
      orientation={orientation}
      className={cn(
        'flex touch-none select-none p-px transition-colors',
        orientation === 'vertical' && 'h-full w-2 border-l border-l-transparent',
        orientation === 'horizontal' && 'h-2 flex-col border-t border-t-transparent',
        className
      )}
      {...props}
    >
      <ScrollP.ScrollAreaThumb className="relative flex-1 rounded-full bg-foreground/15 hover:bg-foreground/25" />
    </ScrollP.ScrollAreaScrollbar>
  );
}

export function Label({ className, ...props }) {
  return <LabelP.Root className={cn('text-[13px] font-medium leading-none select-none peer-disabled:opacity-50', className)} {...props} />;
}

export const Input = forwardRef(function Input({ className, type = 'text', ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex h-9 w-full min-w-0 rounded-md border border-input bg-card px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive file:border-0 file:bg-transparent file:text-sm file:font-medium',
        className
      )}
      {...props}
    />
  );
});

export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
});

export function Skeleton({ className, ...props }) {
  return <div data-slot="skeleton" className={cn('motion-safe:animate-pulse rounded-md bg-muted', className)} {...props} />;
}

export function Spinner({ className }) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={cn('inline-block size-4 motion-safe:animate-spin rounded-full border-2 border-current border-r-transparent text-muted-foreground', className)}
    />
  );
}

export function Kbd({ className, ...props }) {
  return (
    <kbd
      className={cn('pointer-events-none inline-flex h-5 min-w-5 items-center justify-center gap-0.5 rounded border bg-muted px-1 font-sans text-[10px] font-medium text-muted-foreground select-none', className)}
      {...props}
    />
  );
}

export function Progress({ value = 0, className, indicatorClassName }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}>
      <div className={cn('h-full w-(--pct) rounded-full bg-foreground transition-[width] duration-300', indicatorClassName)} style={{ '--pct': `${pct}%` }} />
    </div>
  );
}
