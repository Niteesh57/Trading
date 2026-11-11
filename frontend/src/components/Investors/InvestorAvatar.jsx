import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

const SIZES = {
  xs: 'size-6 text-[9px]',
  sm: 'size-7 text-[10px]',
  md: 'size-9 text-[11px]',
  lg: 'size-12 text-sm',
  xl: 'size-16 text-base',
  '2xl': 'size-20 text-lg',
};

function sizeKey(size) {
  if (typeof size === 'string') return size;
  if (size <= 24) return 'xs';
  if (size <= 30) return 'sm';
  if (size <= 40) return 'md';
  if (size <= 52) return 'lg';
  if (size <= 68) return 'xl';
  return '2xl';
}

/** Investor photo with a neutral initials / ticker fallback. */
export default function InvestorAvatar({ photoUrl, name = '', companySymbol = '', size = 'md', rounded = 'lg', className }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photoUrl]);

  const label = useMemo(() => {
    if (companySymbol?.trim()) return companySymbol.trim().toUpperCase().slice(0, 4);
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (parts[0] || 'P').slice(0, 2).toUpperCase();
  }, [name, companySymbol]);

  const base = cn(
    'flex shrink-0 items-center justify-center overflow-hidden border',
    SIZES[sizeKey(size)],
    rounded === 'full' ? 'rounded-full' : 'rounded-lg',
    className
  );

  if (!photoUrl || failed) {
    return (
      <div aria-hidden="true" className={cn(base, 'bg-muted font-semibold text-foreground/80 select-none', companySymbol && 'font-mono')}>
        {label}
      </div>
    );
  }

  return (
    <div className={cn(base, 'bg-muted')}>
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="size-full object-cover"
      />
    </div>
  );
}
