import { Dialog as P } from 'radix-ui';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = P.Root;
export const DialogTrigger = P.Trigger;
export const DialogClose = P.Close;
export const DialogPortal = P.Portal;

export function DialogOverlay({ className, ...props }) {
  return (
    <P.Overlay
      className={cn(
        'fixed inset-0 z-[800] bg-black/30 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        className
      )}
      {...props}
    />
  );
}

export function DialogContent({ className, children, showClose = true, ...props }) {
  return (
    <P.Portal>
      <DialogOverlay />
      <P.Content
        className={cn(
          'fixed top-1/2 left-1/2 z-[801] grid max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] sm:w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-2xl border bg-popover/90 p-6 text-popover-foreground shadow-float outline-none backdrop-blur-2xl backdrop-saturate-150',
          'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          className
        )}
        {...props}
      >
        {children}
        {showClose && (
          <P.Close
            aria-label="Close"
            className="absolute top-4 right-4 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none"
          >
            <X className="size-4" />
          </P.Close>
        )}
      </P.Content>
    </P.Portal>
  );
}

export function DialogHeader({ className, ...props }) {
  return <div className={cn('flex flex-col gap-1.5 pr-8', className)} {...props} />;
}

export function DialogFooter({ className, ...props }) {
  return <div className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)} {...props} />;
}

export function DialogTitle({ className, ...props }) {
  return <P.Title className={cn('text-base font-semibold leading-none', className)} {...props} />;
}

export function DialogDescription({ className, ...props }) {
  return <P.Description className={cn('text-sm text-muted-foreground', className)} {...props} />;
}
