import { ToggleGroup as P } from 'radix-ui';
import { cn } from '@/lib/utils';
import { useAssistantChoice } from '@/components/Assistant/surfaces';

/**
 * Segmented control. Use type="single" with value/onValueChange.
 * Radix allows deselecting in single mode; we ignore empty values so one option always stays selected.
 */
export function ToggleGroup({ className, size = 'sm', onValueChange, type = 'single', ...props }) {
  const handle = type === 'single' && onValueChange ? (v) => v && onValueChange(v) : onValueChange;
  useAssistantChoice(props['aria-label'] || 'mode', props.value, !props.disabled && type === 'single' && handle, props.children, ToggleGroupItem);
  return (
    <P.Root
      type={type}
      data-size={size}
      onValueChange={handle}
      className={cn('group/toggle inline-flex w-fit items-center gap-0.5 rounded-lg bg-muted p-[3px]', className)}
      {...props}
    />
  );
}

export function ToggleGroupItem({ className, ...props }) {
  return (
    <P.Item
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2.5 font-medium text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm [&_svg:not([class*='size-'])]:size-3.5",
        'group-data-[size=xs]/toggle:h-6 group-data-[size=xs]/toggle:px-2 group-data-[size=xs]/toggle:text-[11px] group-data-[size=xs]/toggle:pointer-coarse:h-8',
        'group-data-[size=sm]/toggle:h-7 group-data-[size=sm]/toggle:text-xs group-data-[size=sm]/toggle:pointer-coarse:h-9',
        'group-data-[size=md]/toggle:h-8 group-data-[size=md]/toggle:text-[13px] group-data-[size=md]/toggle:pointer-coarse:h-10',
        className
      )}
      {...props}
    />
  );
}
