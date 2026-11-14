import { memo, useCallback } from 'react';
import { formatLargeNumber } from '@/utils/formatters';
import { Metric } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import InvestorAvatar from '../InvestorAvatar';
import { onKeyActivate } from './categories';

/** Directory card. role="button" (not <button>) so the metric tooltips inside stay valid focus targets. */
function InvestorCard({ investor, onSelect }) {
  const inv = investor;
  const open = useCallback(() => onSelect(inv.investor_id), [onSelect, inv.investor_id]);
  const subtitle = inv.role || inv.organization || 'Corporate leader';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={onKeyActivate(open)}
      aria-label={`Open ${inv.name}`}
      className="flex cursor-pointer flex-col gap-4 rounded-xl border bg-card p-4 text-left transition-colors outline-none hover:border-foreground/25 focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <div className="flex items-start gap-3">
        <InvestorAvatar photoUrl={inv.photo_url} name={inv.name} companySymbol={inv.company_symbol} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold" title={inv.name}>
            {inv.name}
          </h3>
          <p className="truncate text-xs text-muted-foreground" title={subtitle}>
            {subtitle}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{inv.category || 'Executive'}</Badge>
            {inv.company_symbol && (
              <Badge variant="secondary" className="font-mono">
                {inv.company_symbol}
              </Badge>
            )}
          </div>
        </div>
      </div>

      <div className="mt-auto grid grid-cols-3 gap-3 border-t pt-3">
        <Metric
          label="Portfolio"
          hint="investor_portfolio_value"
          value={inv.total_portfolio_value ? formatLargeNumber(inv.total_portfolio_value) : '—'}
        />
        <Metric label="Holdings" hint="holdings_count" value={inv.holdings_count || 0} />
        <Metric label="Top" hint="top_holding" value={inv.top_holding || '—'} />
      </div>
    </div>
  );
}

export default memo(InvestorCard);
