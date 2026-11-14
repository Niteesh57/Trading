import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

// Logo URLs that failed to load, remembered briefly so a genuinely missing logo is not requested once per card /
// re-render. Entries expire: a network hiccup must not turn a logo into a text monogram for the whole session.
const FAILED_KEY = 'quantpulse_failed_logos_v2';
const FAILED_TTL_MS = 5 * 60 * 1000;
const RETRY_DELAY_MS = 800;
const failedLogos = new Map(); // url -> time of failure

try {
  sessionStorage.removeItem('quantpulse_failed_logos'); // old format: never expired
  const saved = JSON.parse(sessionStorage.getItem(FAILED_KEY) || '{}');
  for (const [u, t] of Object.entries(saved)) if (Date.now() - t < FAILED_TTL_MS) failedLogos.set(u, t);
} catch {
  /* storage unavailable */
}

function hasFailed(url) {
  const t = failedLogos.get(url);
  if (t === undefined) return false;
  if (Date.now() - t < FAILED_TTL_MS) return true;
  failedLogos.delete(url);
  return false;
}

function rememberFailure(url) {
  failedLogos.set(url, Date.now());
  try {
    sessionStorage.setItem(FAILED_KEY, JSON.stringify(Object.fromEntries([...failedLogos].slice(-2000))));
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
 * A failed load is retried once (cache-busted) before the monogram is shown.
 */
export function StockLogo({ symbol = '', name = '', src, logoUrl, size = 'md', className }) {
  const url = src || logoUrl || null;
  const [failed, setFailed] = useState(() => (url ? hasFailed(url) : false));
  const [retry, setRetry] = useState(0);
  const timer = useRef(null);

  useEffect(() => {
    setFailed(url ? hasFailed(url) : false);
    setRetry(0);
    return () => clearTimeout(timer.current);
  }, [url]);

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

  const handleError = () => {
    if (retry === 0) {
      timer.current = setTimeout(() => setRetry(1), RETRY_DELAY_MS);
      return;
    }
    rememberFailure(url);
    setFailed(true);
  };

  return (
    <div className={cn('flex shrink-0 items-center justify-center overflow-hidden border bg-white', sizeClass, className)}>
      <img
        key={retry}
        src={retry ? `${url}${url.includes('?') ? '&' : '?'}retry=${retry}` : url}
        alt={symbol || name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={handleError}
        className="size-3/4 object-contain"
      />
    </div>
  );
}

export default StockLogo;
