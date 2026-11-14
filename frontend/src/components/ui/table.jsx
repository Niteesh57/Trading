import { cn } from '@/lib/utils';

export function Table({ className, containerClassName, ...props }) {
  return (
    <div data-slot="table-container" className={cn('relative w-full overflow-auto', containerClassName)}>
      <table className={cn('w-full caption-bottom text-[13px] tabular-nums', className)} {...props} />
    </div>
  );
}

export function TableHeader({ className, sticky = false, ...props }) {
  return <thead className={cn('bg-muted/60 [&_tr]:border-b', sticky && 'sticky top-0 z-10 bg-muted', className)} {...props} />;
}

export function TableBody({ className, ...props }) {
  return <tbody className={cn('[&_tr:last-child]:border-0', className)} {...props} />;
}

export function TableFooter({ className, ...props }) {
  return <tfoot className={cn('border-t bg-muted/50 font-medium [&>tr]:last:border-b-0', className)} {...props} />;
}

export function TableRow({ className, ...props }) {
  return <tr className={cn('border-b transition-colors hover:bg-muted/60 data-[state=selected]:bg-muted', className)} {...props} />;
}

export function TableHead({ className, numeric = false, ...props }) {
  return (
    <th
      className={cn(
        'h-10 px-4 text-left align-middle text-xs font-semibold tracking-wide whitespace-nowrap text-foreground/70 uppercase first:pl-5 last:pr-5',
        numeric && 'text-right',
        className
      )}
      {...props}
    />
  );
}

export function TableCell({ className, numeric = false, ...props }) {
  return (
    <td
      className={cn(
        'px-4 py-3 align-middle whitespace-nowrap text-foreground first:pl-5 last:pr-5',
        numeric && 'text-right font-mono text-[13px] tabular-nums',
        className
      )}
      {...props}
    />
  );
}

export function TableCaption({ className, ...props }) {
  return <caption className={cn('mt-3 text-xs text-muted-foreground', className)} {...props} />;
}
