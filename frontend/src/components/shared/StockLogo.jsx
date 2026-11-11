import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

// Logo URLs that returned an error. Remembered for the session so each missing logo is requested once,
// not once per card / re-render.
const FAILED_KEY = 'quantpulse_failed_logos';
const failedLogos = new Set();
try {
  JSON.parse(sessionStorage.getItem(FAILED_KEY) || '[]').forEach((u) => failedLogos.add(u));
} catch {
  /* storage unavailable */
}
function rememberFailure(url) {
  failedLogos.add(url);
  try {
    sessionStorage.setItem(FAILED_KEY, JSON.stringify([...failedLogos].slice(-2000)));
  } catch {
    /* storage unavailable */
  }
}

const SIZES = {
  xs: 'size-6 rounded-md text-[8px]',
  sm: 'size-8 rounded-lg text-[9px]',
  md: 'size-10 rounded-lg text-[10px]',
  lg: 'size-12 rounded-xl text-xs',
  xl: 'size-14 rounded-xl text-sm',
};

/**
 * Company logo with a neutral monogram fallback that works in both themes.
 * Accepts `src` or `logoUrl` for compatibility with existing callers.
 */
export function StockLogo({ symbol = '', name = '', src, logoUrl, size = 'md', className }) {
  const url = src || logoUrl || null;
  const [failed, setFailed] = useState(() => (url ? failedLogos.has(url) : false));
  useEffect(() => setFailed(url ? failedLogos.has(url) : false), [url]);

  const label = (symbol || name || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase();
  const sizeClass = SIZES[size] || SIZES.md;

  if (!url || failed) {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'flex shrink-0 items-center justify-center border bg-muted font-mono font-semibold tracking-wide text-foreground/80 select-none',
          sizeClass,
          className
        )}
      >
        {label}
      </div>
    );
  }

  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden border bg-white', sizeClass, className)}>
      <img src={url} alt={symbol || name} loading="lazy" onError={() => {
          rememberFailure(url);
          setFailed(true);
        }} className="size-3/4 object-contain" />
    </div>
  );
}

export default StockLogo;
