import { Select as P } from 'radix-ui';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAssistantChoice } from '@/components/Assistant/surfaces';

export function Select(props) {
  useAssistantChoice(props['aria-label'] || 'selection', props.value, !props.disabled && props.onValueChange, props.children, SelectItem);
  return <P.Root {...props} />;
}
export const SelectGroup = P.Group;
export const SelectValue = P.Value;

export function SelectTrigger({ className, size = 'default', children, ...props }) {
  return (
    <P.Trigger
      data-size={size}
      className={cn(
        "flex w-fit cursor-pointer items-center justify-between gap-2 whitespace-nowrap rounded-md border border-input bg-card px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-muted-foreground data-[size=default]:h-9 data-[size=sm]:h-8 data-[size=sm]:text-[13px] [&_svg:not([class*='size-'])]:size-4 *:data-[slot=select-value]:line-clamp-1",
        className
      )}
      {...props}
    >
      {children}
      <P.Icon asChild>
        <ChevronDown className="size-4 opacity-50" />
      </P.Icon>
    </P.Trigger>
  );
}

export function SelectContent({ className, children, position = 'popper', ...props }) {
  return (
    <P.Portal>
      <P.Content
        position={position}
        className={cn(
          'relative z-[950] max-h-(--radix-select-content-available-height) min-w-32 origin-(--radix-select-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-xl border bg-popover/85 text-popover-foreground backdrop-blur-2xl backdrop-saturate-150 shadow-float data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95',
          position === 'popper' && 'data-[side=bottom]:translate-y-1 data-[side=top]:-translate-y-1',
          className
        )}
        {...props}
      >
        <P.Viewport className={cn('p-1', position === 'popper' && 'h-(--radix-select-trigger-height) w-full min-w-(--radix-select-trigger-width) scroll-my-1')}>
          {children}
        </P.Viewport>
      </P.Content>
    </P.Portal>
  );
}

export function SelectLabel({ className, ...props }) {
  return <P.Label className={cn('px-2 py-1.5 text-xs text-muted-foreground', className)} {...props} />;
}

export function SelectItem({ className, children, ...props }) {
  return (
    <P.Item
      className={cn(
        'relative flex w-full cursor-default items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-[13px] outline-none select-none focus:bg-ring focus:text-white data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
        className
      )}
      {...props}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        <P.ItemIndicator>
          <Check className="size-4" />
        </P.ItemIndicator>
      </span>
      <P.ItemText>{children}</P.ItemText>
    </P.Item>
  );
}

export function SelectSeparator({ className, ...props }) {
  return <P.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}
