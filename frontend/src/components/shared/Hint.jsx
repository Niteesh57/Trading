import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getTooltip } from '@/content/tooltips';
import { cn } from '@/lib/utils';

/**
 * Shared tooltip.
 *  <Hint label="Add to watchlist"><Button size="icon">…</Button></Hint>    – wraps a focusable child
 *  <Hint id="pe_ratio">P/E</Hint>                                         – dotted-underline term with a definition
 *  <Hint id="iv" asChild={false} label="Custom extra text">IV</Hint>
 */
export function Hint({ id, label, body, side = 'top', align = 'center', children, className, underline, asChild }) {
  const entry = id ? getTooltip(id) : null;
  const title = entry?.title ?? null;
  const text = body ?? entry?.body ?? null;
  const simple = label ?? null;

  if (!title && !text && !simple) return children;

  const isTerm = typeof children === 'string' || typeof children === 'number';
  const useAsChild = asChild ?? !isTerm;
  const showUnderline = underline ?? isTerm;

  return (
    <Tooltip>
      <TooltipTrigger asChild={useAsChild}>
        {useAsChild ? (
          children
        ) : (
          <span
            tabIndex={0}
            className={cn(
              'cursor-help rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
              showUnderline && 'underline decoration-muted-foreground/40 decoration-dotted underline-offset-[3px]',
              className
            )}
          >
            {children}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent side={side} align={align}>
        {simple && !text ? (
          simple
        ) : (
          <div className="flex flex-col gap-0.5">
            {(simple || title) && <span className="font-semibold">{simple || title}</span>}
            {text && <span className="opacity-80">{text}</span>}
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

/** Small "i" icon trigger, for headings where underlining the text would look busy. */
export function InfoHint({ id, body, label, className }) {
  return (
    <Hint id={id} body={body} label={label} asChild>
      <button
        type="button"
        aria-label={label || getTooltip(id)?.title || 'More info'}
        className={cn(
          'inline-flex size-4 cursor-help items-center justify-center rounded-full border text-[9px] font-semibold text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          className
        )}
      >
        i
      </button>
    </Hint>
  );
}
