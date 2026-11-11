import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/misc';
import { Hint } from '@/components/shared/Hint';

/** Small brand mark: inverted rounded square with a line-chart glyph. */
export function BrandMark({ className }) {
  return (
    <div className={cn('flex size-9 items-center justify-center rounded-lg bg-foreground text-background', className)}>
      <svg
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 17l5-5 4 4 8-9" />
        <path d="M15 7h5v5" />
      </svg>
    </div>
  );
}

/** Label + control stack. */
export function Field({ id, label, hint, children, className }) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-[12px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Password input with a show/hide toggle. */
export function PasswordInput({ id, visible, onToggle, className, ...props }) {
  const label = visible ? 'Hide password' : 'Show password';
  return (
    <div className="relative">
      <Input id={id} type={visible ? 'text' : 'password'} className={cn('pr-10', className)} {...props} />
      {onToggle && (
        <Hint label={label}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            aria-pressed={visible}
            onClick={onToggle}
            className="absolute top-1/2 right-1 -translate-y-1/2"
          >
            {visible ? <EyeOff /> : <Eye />}
          </Button>
        </Hint>
      )}
    </div>
  );
}

/** Inline form error. */
export function FormError({ children, className }) {
  if (!children) return null;
  return (
    <p role="alert" className={cn('flex items-start gap-1.5 text-[13px] text-destructive', className)}>
      <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
