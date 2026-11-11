import { memo, useCallback } from 'react';
import { cn } from '@/lib/utils';
import { formatCurrency, formatLargeNumber } from '@/utils/formatters';
import { StockLogo } from '@/components/shared/StockLogo';
import { Hint, PriceChange } from '@/components/shared';
import { Badge } from '@/components/ui/badge';

function sectorLabel(sector) {
  return sector && sector !== 'N/A' ? sector : 'US Equity';
}

/**
 * Stock tile used by UniverseGrid.
 * variant="card" (default) is a compact tile; variant="row" is a single list row.
 * Rendered as a role="button" div so the market-cap tooltip trigger can sit inside it.
 */
function StockSquareCard({ stock, isSelected = false, onClick, variant = 'card', className }) {
  const symbol = stock.symbol || '';
  const companyName = stock.company_name || stock.name || symbol;
  const sector = sectorLabel(stock.sector);
  const tier = stock.market_cap_tier;
  const price = stock.current_price;
  const changePct = stock.price_change_pct;
  const marketCap = stock.market_capitalization;
  const hasPrice = price !== undefined && price !== null && price !== 0;
  const hasChange = changePct !== undefined && changePct !== null;

  const activate = useCallback(() => onClick && onClick(symbol), [onClick, symbol]);
  const onKeyDown = useCallback(
    (e) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activate();
      }
    },
    [activate]
  );

  const base = cn(
    'cursor-pointer border bg-card text-left transition-colors outline-none hover:border-foreground/25 focus-visible:ring-[3px] focus-visible:ring-ring/50',
    isSelected && 'border-foreground/60 hover:border-foreground/60'
  );

  if (variant === 'row') {
    return (
      <div
        role="button"
        tabIndex={0}
        aria-pressed={isSelected}
        onClick={activate}
        onKeyDown={onKeyDown}
        className={cn(base, 'flex h-12 items-center gap-3 rounded-lg px-3', className)}
      >
        <StockLogo symbol={symbol} name={companyName} src={stock.logo_url} size="xs" />
        <span className="w-16 shrink-0 font-mono text-[13px] font-semibold">{symbol}</span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground" title={companyName}>
          {companyName}
        </span>
        <span className="hidden w-44 shrink-0 truncate text-xs text-muted-foreground lg:block" title={sector}>
          {sector}
        </span>
        <span className="hidden w-20 shrink-0 text-right font-mono text-[12.5px] tabular-nums sm:block">
          {marketCap ? formatLargeNumber(marketCap) : '—'}
        </span>
        <span className="w-20 shrink-0 text-right font-mono text-[12.5px] tabular-nums">
          {hasPrice ? formatCurrency(price) : '—'}
        </span>
        <span className="w-20 shrink-0 text-right">
          {hasChange ? <PriceChange value={changePct} size="sm" showArrow={false} /> : <span className="text-xs text-muted-foreground">—</span>}
        </span>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={activate}
      onKeyDown={onKeyDown}
      className={cn(base, 'flex h-full flex-col gap-3 rounded-xl p-3.5', className)}
    >
      <div className="flex items-start gap-2.5">
        <StockLogo symbol={symbol} name={companyName} src={stock.logo_url} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[13px] leading-5 font-semibold">{symbol}</div>
          <div className="truncate text-xs text-muted-foreground" title={companyName}>
            {companyName}
          </div>
        </div>
        {tier && (
          <Badge variant="outline" className="shrink-0">
            {tier}
          </Badge>
        )}
      </div>

      <div className="mt-auto flex items-end justify-between gap-2">
        <div className="flex min-w-0 flex-col">
          <span className="font-mono text-[13px] font-medium tabular-nums">{hasPrice ? formatCurrency(price) : '—'}</span>
          {hasChange && <PriceChange value={changePct} size="sm" className="-ml-0.5" />}
        </div>
        {marketCap ? (
          <div className="flex min-w-0 flex-col items-end">
            <span className="text-[10.5px] tracking-wide text-muted-foreground uppercase">
              <Hint id="market_cap">Mkt cap</Hint>
            </span>
            <span className="font-mono text-xs tabular-nums">{formatLargeNumber(marketCap)}</span>
          </div>
        ) : null}
      </div>

      <div className="truncate border-t pt-2 text-[11px] text-muted-foreground" title={sector}>
        {sector}
      </div>
    </div>
  );
}

export default memo(StockSquareCard);
