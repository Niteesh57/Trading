import { memo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Hint, Metric, PriceChange } from '@/components/shared';
import StockLogo from '@/components/shared/StockLogo';
import { cn } from '@/lib/utils';
import { formatCurrency, formatVolume } from '@/utils/formatters';
import { orbInfo, scoreVariant, signed } from './scannerUtils';

const StockCard = memo(function StockCard({ stock, rank, onSelectStock }) {
  const orb = orbInfo(stock.orb_status);
  return (
    <div
      role="button" data-assistant-target={'stock_' + stock.symbol}
      tabIndex={0}
      onClick={() => onSelectStock?.(stock.symbol)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectStock?.(stock.symbol);
        }
      }}
      className="flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 text-left transition-colors duration-150 outline-none hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <StockLogo symbol={stock.symbol} name={stock.name} logoUrl={stock.logo_url} size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm font-semibold">{stock.symbol}</span>
              <span className="font-mono text-[11px] text-muted-foreground">#{rank}</span>
            </div>
            <p className="truncate text-[12px] text-muted-foreground" title={stock.name}>
              {stock.name}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge variant={scoreVariant(stock.momentum_score)} className="font-mono">
            {stock.momentum_score}/10
          </Badge>
          {stock.category && <span className="text-[11px] text-muted-foreground">{stock.category}</span>}
        </div>
      </div>

      <div className="flex items-baseline justify-between">
        <span className="font-mono text-xl font-semibold tabular-nums">{formatCurrency(stock.current_price)}</span>
        <PriceChange value={stock.price_change_pct} />
      </div>

      <div className="grid grid-cols-2 gap-3 border-t pt-3">
        <Metric label="Gap" hint="gap_pct" value={signed(stock.gap_pct)} tone={stock.gap_pct} />
        <Metric label="RVOL" hint="rel_volume" value={`${stock.rvol}x`} valueClassName={cn(stock.rvol >= 1.4 && 'text-info')} />
        <Metric
          label="VWAP"
          hint="vwap_spread"
          value={`${signed(stock.vwap_position_pct)} ${stock.is_above_vwap ? 'above' : 'below'}`}
          valueClassName={stock.is_above_vwap ? 'text-gain' : 'text-loss'}
        />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            <Hint id="orb_15m">ORB 15m</Hint>
          </span>
          <Badge variant={orb.variant}>{orb.label}</Badge>
        </div>
      </div>

      <div className="text-[11px] text-muted-foreground">
        Vol <span className="font-mono tabular-nums">{formatVolume(stock.volume)}</span>
      </div>
    </div>
  );
});

function ScannerCards({ stocks, onSelectStock }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {stocks.map((stock, idx) => (
        <StockCard key={stock.symbol} stock={stock} rank={idx + 1} onSelectStock={onSelectStock} />
      ))}
    </div>
  );
}

export default memo(ScannerCards);
