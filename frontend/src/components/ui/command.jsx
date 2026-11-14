import { Command as P } from 'cmdk';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './dialog';

export function Command({ className, ...props }) {
  return <P className={cn('flex size-full flex-col overflow-hidden rounded-2xl bg-transparent text-popover-foreground', className)} {...props} />;
}

export function CommandDialog({ title = 'Command palette', description = 'Search for a command to run', children, open, onOpenChange, shouldFilter = true }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="top-[18%] max-w-xl translate-y-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description}</DialogDescription>
        <Command shouldFilter={shouldFilter} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function CommandInput({ className, ...props }) {
  return (
    <div className="flex h-12 items-center gap-2 border-b px-4">
      <Search className="size-4 shrink-0 text-muted-foreground" />
      <P.Input
        className={cn('flex h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50', className)}
        {...props}
      />
    </div>
  );
}

export function CommandList({ className, ...props }) {
  return <P.List className={cn('max-h-[min(420px,60vh)] scroll-py-1 overflow-x-hidden overflow-y-auto p-1', className)} {...props} />;
}

export function CommandEmpty(props) {
  return <P.Empty className="py-8 text-center text-sm text-muted-foreground" {...props} />;
}

export function CommandLoading({ children }) {
  return (
    <P.Loading>
      <div className="py-8 text-center text-sm text-muted-foreground">{children}</div>
    </P.Loading>
  );
}

export function CommandGroup({ className, ...props }) {
  return <P.Group className={cn('overflow-hidden p-1 text-foreground', className)} {...props} />;
}

export function CommandSeparator({ className, ...props }) {
  return <P.Separator className={cn('-mx-1 h-px bg-border', className)} {...props} />;
}

export function CommandItem({ className, ...props }) {
  return (
    <P.Item
      className={cn(
        "relative flex cursor-default items-center gap-3 rounded-md px-2.5 py-2 text-[13px] outline-none select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-[selected=true]:bg-ring data-[selected=true]:text-white data-[selected=true]:[&_svg]:text-white [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className
      )}
      {...props}
    />
  );
}

export function CommandShortcut({ className, ...props }) {
  return <span className={cn('ml-auto text-[11px] tracking-widest text-muted-foreground', className)} {...props} />;
}
