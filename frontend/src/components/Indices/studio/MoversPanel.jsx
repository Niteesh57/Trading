import { memo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Hint } from '@/components/shared/Hint';
import { PriceChange, SkeletonRows } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import { cn, toneClass } from '@/lib/utils';
import { formatCurrency } from '@/utils/formatters';
import { useAssistantSurface } from '@/components/Assistant/surfaces';

// eslint-disable-next-line react/only-export-components
export const MOVER_SECTORS_NAV = [
  { id: 'All', label: 'All US market' },
  { id: 'Technology', label: 'Technology' },
  { id: 'Semiconductors', label: 'Semiconductors' },
  { id: 'Artificial Intelligence', label: 'AI & tech' },
  { id: 'Biotech & Pharma', label: 'Biotech & pharma' },
  { id: 'Healthcare', label: 'Healthcare' },
  { id: 'Financial Services', label: 'Financials' },
  { id: 'Energy', label: 'Energy' },
  { id: 'Cybersecurity', label: 'Cybersecurity' },
  { id: 'Industrials', label: 'Industrials' },
  { id: 'Consumer Cyclical', label: 'Consumer cyclical' },
  { id: 'Communication Services', label: 'Communication' },
];

function fmtPts(v) {
  const n = Number(v);
  if (v == null || Number.isNaN(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(3)}`;
}

const MoversTable = memo(function MoversTable({ title, hint, rows, loading, emptyText, onSelectStock }) {
  return (
    <Card className="min-w-0">
      <CardHeader className="pb-2">
        <CardTitle>
          <Hint id={hint}>{title}</Hint>
        </CardTitle>
      </CardHeader>
      <CardContent className="px-2 pb-2">
        {loading ? (
          <SkeletonRows rows={5} className="px-3 pb-3" />
        ) : rows.length === 0 ? (
          <p className="px-3 py-8 text-center text-[13px] text-muted-foreground">{emptyText}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Symbol</TableHead>
                <TableHead numeric>Price</TableHead>
                <TableHead numeric>
                  <Hint id="change_pct">Chg</Hint>
                </TableHead>
                <TableHead numeric>
                  <Hint id="weight">Wt</Hint>
                </TableHead>
                <TableHead numeric>
                  <Hint id="contribution_pts">Pts</Hint>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((stock) => (
                <TableRow
                  key={stock.symbol} data-assistant-target={'stock_' + stock.symbol}
                  tabIndex={0}
                  className="cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none"
                  onClick={() => onSelectStock?.(stock.symbol)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSelectStock?.(stock.symbol);
                  }}
                >
                  <TableCell>
                    <div className="flex min-w-0 items-center gap-2">
                      <StockLogo symbol={stock.symbol} name={stock.name} logoUrl={stock.logo_url} size="xs" />
                      <div className="min-w-0">
                        <div className="font-mono text-[12.5px] font-semibold">{stock.symbol}</div>
                        <div className="max-w-40 truncate text-[11px] text-muted-foreground" title={[stock.name, stock.sector].filter(Boolean).join(' · ')}>
                          {[stock.name, stock.sector].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell numeric>{formatCurrency(stock.current_price)}</TableCell>
                  <TableCell numeric>
                    <PriceChange value={stock.price_change_pct} size="sm" showArrow={false} className="px-0" />
                  </TableCell>
                  <TableCell numeric className="text-muted-foreground">
                    {stock.weight_pct ? `${stock.weight_pct.toFixed(2)}%` : '—'}
                  </TableCell>
                  <TableCell numeric className={cn(toneClass(stock.contribution_pts))}>
                    {fmtPts(stock.contribution_pts)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
});

/** Sector filter + top drag (losers) and top boost (gainers) tables. */
function MoversPanel({ analysisData, sectorMoversData, selectedSector, loadingSector, onSelectSector, onSelectStock }) {
  const isAll = selectedSector === 'All' || !sectorMoversData;
  const drags = (selectedSector !== 'All' && sectorMoversData ? sectorMoversData.losers : analysisData?.top_drags) || [];
  const boosts = (selectedSector !== 'All' && sectorMoversData ? sectorMoversData.gainers : analysisData?.top_boosts) || [];
  const sectorLabel = MOVER_SECTORS_NAV.find((s) => s.id === selectedSector)?.label || selectedSector;
  useAssistantSurface('indices.movers', { stocks: () => loadingSector ? null : boosts });

  return (
    <section data-assistant-target="stocks" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold">
          <Hint id="top_movers">Top movers</Hint>
        </h2>
        <Select value={selectedSector} onValueChange={onSelectSector}>
          <SelectTrigger size="sm" className="w-48" aria-label="Filter movers by sector">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MOVER_SECTORS_NAV.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.label}
              </SelectItem>
            ))}
            {!MOVER_SECTORS_NAV.some((s) => s.id === selectedSector) && <SelectItem value={selectedSector}>{selectedSector}</SelectItem>}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <MoversTable
          title={isAll ? 'Top drag' : `${sectorLabel} losers`}
          hint="index_drag"
          rows={drags}
          loading={loadingSector}
          emptyText="No notable decliners today"
          onSelectStock={onSelectStock}
        />
        <MoversTable
          title={isAll ? 'Top boost' : `${sectorLabel} gainers`}
          hint="index_boost"
          rows={boosts}
          loading={loadingSector}
          emptyText="No notable gainers today"
          onSelectStock={onSelectStock}
        />
      </div>
    </section>
  );
}

export default memo(MoversPanel);
