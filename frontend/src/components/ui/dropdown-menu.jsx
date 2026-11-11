import { DropdownMenu as P } from 'radix-ui';
import { Check, ChevronRight, Circle } from 'lucide-react';
import { cn } from '@/lib/utils';

export const DropdownMenu = P.Root;
export const DropdownMenuTrigger = P.Trigger;
export const DropdownMenuGroup = P.Group;
export const DropdownMenuPortal = P.Portal;
export const DropdownMenuSub = P.Sub;
export const DropdownMenuRadioGroup = P.RadioGroup;

const surface =
  'z-[900] min-w-44 overflow-hidden rounded-xl border bg-popover/85 p-1.5 backdrop-blur-2xl backdrop-saturate-150 text-popover-foreground shadow-float data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2';

const item =
  "relative flex cursor-default select-none items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] outline-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 focus:bg-ring focus:text-white data-[variant=destructive]:focus:text-destructive [&_svg]:focus:text-white [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground";

export function DropdownMenuContent({ className, sideOffset = 6, ...props }) {
  return (
    <P.Portal>
      <P.Content sideOffset={sideOffset} className={cn(surface, 'origin-(--radix-dropdown-menu-content-transform-origin)', className)} {...props} />
    </P.Portal>
  );
}

export function DropdownMenuItem({ className, inset, variant = 'default', ...props }) {
  return (
    <P.Item
      data-variant={variant}
      className={cn(
        item,
        inset && 'pl-8',
        'data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-loss-soft data-[variant=destructive]:[&_svg]:text-destructive',
        className
      )}
      {...props}
    />
  );
}

export function DropdownMenuCheckboxItem({ className, children, checked, ...props }) {
  return (
    <P.CheckboxItem className={cn(item, 'pl-8', className)} checked={checked} {...props}>
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        <P.ItemIndicator>
          <Check className="size-4" />
        </P.ItemIndicator>
      </span>
      {children}
    </P.CheckboxItem>
  );
}

export function DropdownMenuRadioItem({ className, children, ...props }) {
  return (
    <P.RadioItem className={cn(item, 'pl-8', className)} {...props}>
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        <P.ItemIndicator>
          <Circle className="size-2 fill-current text-foreground" />
        </P.ItemIndicator>
      </span>
      {children}
    </P.RadioItem>
  );
}

export function DropdownMenuLabel({ className, inset, ...props }) {
  return <P.Label className={cn('px-2 py-1.5 text-xs font-medium text-muted-foreground', inset && 'pl-8', className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }) {
  return <P.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}

export function DropdownMenuShortcut({ className, ...props }) {
  return <span className={cn('ml-auto text-[11px] tracking-widest text-muted-foreground', className)} {...props} />;
}

export function DropdownMenuSubTrigger({ className, inset, children, ...props }) {
  return (
    <P.SubTrigger className={cn(item, 'data-[state=open]:bg-accent', inset && 'pl-8', className)} {...props}>
      {children}
      <ChevronRight className="ml-auto size-4" />
    </P.SubTrigger>
  );
}

export function DropdownMenuSubContent({ className, ...props }) {
  return (
    <P.Portal>
      <P.SubContent className={cn(surface, 'origin-(--radix-dropdown-menu-content-transform-origin)', className)} {...props} />
    </P.Portal>
  );
}
