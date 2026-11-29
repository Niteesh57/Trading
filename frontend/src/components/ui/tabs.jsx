import { Tabs as P } from 'radix-ui';
import { cn } from '@/lib/utils';
import { useAssistantChoice } from '@/components/Assistant/surfaces';

export function Tabs({ className, ...props }) {
  useAssistantChoice(props['aria-label'] || 'tabs', props.value, props.onValueChange, props.children, TabsTrigger, TabsContent);
  return <P.Root className={cn('flex flex-col gap-3', className)} {...props} />;
}

/** variant="pill" = segmented control, variant="line" = underline tabs */
export function TabsList({ className, variant = 'pill', ...props }) {
  return (
    <P.List
      data-variant={variant}
      className={cn(
        'group/tabs inline-flex w-fit items-center text-muted-foreground',
        variant === 'pill' && 'h-9 gap-0.5 rounded-lg bg-muted p-[3px]',
        variant === 'line' && 'h-10 w-full gap-1 overflow-x-auto border-b',
        className
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }) {
  return (
    <P.Trigger
      className={cn(
        "relative inline-flex h-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap px-3 text-[13px] font-medium transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 hover:text-foreground data-[state=active]:text-foreground [&_svg:not([class*='size-'])]:size-4",
        'group-data-[variant=pill]/tabs:rounded-md group-data-[variant=pill]/tabs:data-[state=active]:bg-card group-data-[variant=pill]/tabs:data-[state=active]:shadow-sm',
        'group-data-[variant=line]/tabs:after:absolute group-data-[variant=line]/tabs:after:inset-x-2 group-data-[variant=line]/tabs:after:-bottom-px group-data-[variant=line]/tabs:after:h-0.5 group-data-[variant=line]/tabs:after:rounded-full group-data-[variant=line]/tabs:after:bg-foreground group-data-[variant=line]/tabs:after:opacity-0 group-data-[variant=line]/tabs:after:transition-opacity group-data-[variant=line]/tabs:data-[state=active]:after:opacity-100',
        className
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }) {
  return <P.Content className={cn('outline-none data-[state=active]:animate-in data-[state=active]:fade-in-0', className)} {...props} />;
}
