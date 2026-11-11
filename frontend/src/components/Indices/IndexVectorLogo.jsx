import { cn } from '@/lib/utils';

const LABELS = {
  SP500: ['S&P', '500'],
  GSPC: ['S&P', '500'],
  SPX: ['S&P', '500'],
  SPY: ['S&P', '500'],
  NASDAQ100: ['NDX', '100'],
  NDX: ['NDX', '100'],
  QQQ: ['NDX', '100'],
  NASDAQ: ['NDX', '100'],
  DJIA: ['DOW', '30'],
  DJI: ['DOW', '30'],
  DIA: ['DOW', '30'],
  SP400: ['MID', '400'],
  MID: ['MID', '400'],
  IJH: ['MID', '400'],
  SP600: ['SML', '600'],
  IJR: ['SML', '600'],
  VIX: ['VIX', ''],
};

const SIZES = {
  xs: 'size-6 text-[7px]',
  sm: 'size-8 text-[8px]',
  md: 'size-10 text-[9px]',
  lg: 'size-12 text-[10px]',
};

function sizeKey(size) {
  if (typeof size === 'string') return size;
  if (size <= 24) return 'xs';
  if (size <= 32) return 'sm';
  if (size <= 42) return 'md';
  return 'lg';
}

/** Compact monochrome index badge (works in light and dark). */
export default function IndexVectorLogo({ indexId = 'SP500', size = 'md', className }) {
  const id = (indexId || 'SP500').toUpperCase().replace('^', '');
  const [top, bottom] = LABELS[id] || [id.slice(0, 4), ''];
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex shrink-0 flex-col items-center justify-center rounded-lg bg-foreground font-mono leading-none font-bold text-background select-none',
        SIZES[sizeKey(size)],
        className
      )}
    >
      <span>{top}</span>
      {bottom && <span className="mt-0.5 opacity-70">{bottom}</span>}
    </div>
  );
}
