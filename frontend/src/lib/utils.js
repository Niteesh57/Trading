import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge Tailwind class names, letting later classes override earlier ones. */
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/** Tailwind text color class for a signed number. */
export function toneClass(value) {
  if (value == null || Number.isNaN(Number(value))) return 'text-muted-foreground';
  if (Number(value) > 0) return 'text-gain';
  if (Number(value) < 0) return 'text-loss';
  return 'text-muted-foreground';
}
