import { memo, useEffect, useRef, useState } from 'react';
import { Clock, Pause, Play, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/misc';
import { Hint } from '@/components/shared/Hint';
import { PriceChange } from '@/components/shared';
import { cn } from '@/lib/utils';
import IndexVectorLogo from './IndexVectorLogo';

function Sparkline({ points = [], positive }) {
  if (!points || points.length < 2) return <div className="h-7 w-20" />;
  const w = 80;
  const h = 28;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const coords = points.map((v, i) => `${((i / (points.length - 1)) * (w - 2) + 1).toFixed(1)},${(h - 2 - ((v - min) / range) * (h - 4)).toFixed(1)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn('h-7 w-20', positive ? 'text-gain' : 'text-loss')} aria-hidden="true">
      <polygon points={`${coords.join(' ')} ${w - 1},${h} 1,${h}`} className="fill-current opacity-10" />
      <polyline points={coords.join(' ')} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Countdown({ enabled, onRefresh, isRefreshing }) {
  const [seconds, setSeconds] = useState(60);
  const refreshRef = useRef(onRefresh);
  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  // Restart the countdown when a refresh starts (adjusting state during render, not in an effect).
  const [wasRefreshing, setWasRefreshing] = useState(isRefreshing);
  if (isRefreshing !== wasRefreshing) {
    setWasRefreshing(isRefreshing);
    if (isRefreshing) setSeconds(60);
  }

  useEffect(() => {
    if (!enabled) return undefined;
    let timer = null;
    const start = () => {
      if (timer) return;
      timer = setInterval(() => {
        setSeconds((s) => {
          if (s <= 1) {
            refreshRef.current?.();
            return 60;
          }
          return s - 1;
        });
      }, 1000);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVis);
    if (!document.hidden) start();
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [enabled]);

  return (
    <Hint label="Indices refresh automatically every 60 seconds" asChild>
      <span className="w-10 text-right font-mono text-[11px] text-muted-foreground tabular-nums">{enabled ? `${seconds}s` : 'Paused'}</span>
    </Hint>
  );
}

function TopIndicesBar({
  indices = [],
  marketStatus = null,
  selectedIndex = 'SP500',
  onSelectIndex,
  onRefresh,
  isRefreshing = false,
  autoRefreshEnabled = true,
  onToggleAutoRefresh,
}) {
  const isOpen = marketStatus?.is_open;
  const statusLabel = marketStatus?.status_label || (isOpen ? 'Market open' : 'Market closed');
  const timeEt = marketStatus?.current_time_et || '';

  return (
    <section aria-label="Benchmark indices" className="border-b bg-background">
      <div className="flex items-center justify-between gap-3 px-4 pt-3 md:px-6">
        <Hint id={isOpen ? 'live_badge' : 'delayed_badge'} asChild>
          <span className="inline-flex items-center gap-2 text-xs font-medium">
            {isOpen ? (
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-gain opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-gain" />
              </span>
            ) : (
              <Clock className="size-3.5 text-muted-foreground" />
            )}
            <span>{statusLabel}</span>
            {timeEt && <span className="font-mono text-muted-foreground">{timeEt} ET</span>}
          </span>
        </Hint>
        <div className="flex items-center gap-1">
          <Countdown enabled={autoRefreshEnabled} onRefresh={onRefresh} isRefreshing={isRefreshing} />
          <Hint label={autoRefreshEnabled ? 'Pause auto-refresh' : 'Resume auto-refresh'} asChild>
            <Button variant="ghost" size="icon-xs" onClick={onToggleAutoRefresh} aria-label={autoRefreshEnabled ? 'Pause auto-refresh' : 'Resume auto-refresh'}>
              {autoRefreshEnabled ? <Pause /> : <Play />}
            </Button>
          </Hint>
          <Hint label="Refresh now" asChild>
            <Button variant="ghost" size="icon-xs" onClick={onRefresh} disabled={isRefreshing} aria-label="Refresh now">
              <RefreshCw className={cn(isRefreshing && 'animate-spin')} />
            </Button>
          </Hint>
        </div>
      </div>

      <div className="flex snap-x gap-2 overflow-x-auto px-4 pt-2 pb-3 md:px-6">
        {indices.length === 0
          ? Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-[62px] w-56 shrink-0 rounded-xl" />)
          : indices.map((idx) => {
              const selected = selectedIndex === idx.index_id;
              const pct = idx.price_change_pct ?? 0;
              const name = idx.index_id === 'NASDAQ100' ? 'Nasdaq 100' : idx.short_name || idx.name;
              return (
                <Hint key={idx.index_id} label={`Open ${idx.name}: chart, options and constituents`} asChild>
                  <button
                    type="button"
                    onClick={() => onSelectIndex?.(idx.index_id)}
                    aria-pressed={selected}
                    className={cn(
                      'flex w-56 shrink-0 cursor-pointer snap-start items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-[border-color,box-shadow] duration-150 outline-none hover:border-foreground/25 focus-visible:ring-[3px] focus-visible:ring-ring/50',
                      selected && 'border-foreground/60 shadow-sm'
                    )}
                  >
                    <IndexVectorLogo indexId={idx.index_id} size="sm" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-xs font-medium text-muted-foreground">{name}</span>
                      <span className="font-mono text-[13px] font-semibold tabular-nums">
                        {idx.current_price != null ? idx.current_price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
                      </span>
                      <PriceChange value={pct} size="sm" showArrow={false} className="px-0" />
                    </span>
                    <Sparkline points={idx.sparkline} positive={pct >= 0} />
                  </button>
                </Hint>
              );
            })}
      </div>
    </section>
  );
}

export default memo(TopIndicesBar);
