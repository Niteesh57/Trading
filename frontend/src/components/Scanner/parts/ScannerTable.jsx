import { memo } from 'react';
import { ArrowDown } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Hint, PriceChange } from '@/components/shared';
import StockLogo from '@/components/shared/StockLogo';
import { cn, toneClass } from '@/lib/utils';
import { formatCurrency, formatVolume } from '@/utils/formatters';
import { orbInfo, rvolPct, scoreVariant, signed, RVOL_SURGE } from './scannerUtils';

/** Header cell that sorts the table (descending) and shows a definition tooltip. */
function SortHead({ label, hint, sortKey, sortBy, onSort, numeric }) {
  const active = sortBy === sortKey;
  const content = (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      aria-label={`Sort by ${label}`}
      className={cn(
        'inline-flex cursor-pointer items-center gap-1 rounded-sm uppercase outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50',
        active && 'text-foreground'
      )}
    >
      <span className={cn(hint && 'underline decoration-muted-foreground/40 decoration-dotted underline-offset-[3px]')}>{label}</span>
      <ArrowDown className={cn('size-3', !active && 'opacity-0')} />
    </button>
  );
  return (
    <TableHead numeric={numeric} aria-sort={active ? 'descending' : 'none'}>
      {hint ? <Hint id={hint}>{content}</Hint> : content}
    </TableHead>
  );
}

const Row = memo(function Row({ stock, rank, onSelectStock }) {
  const orb = orbInfo(stock.orb_status);
  const select = () => onSelectStock?.(stock.symbol);
  return (
    <TableRow data-assistant-target={'stock_' + stock.symbol}
      tabIndex={0}
      onClick={select}
      onKeyDown={(e) => {
        if (e.key === 'Enter') select();
      }}
      className="cursor-pointer outline-none focus-visible:bg-muted"
    >
      <TableCell className="w-8 font-mono text-[12px] text-muted-foreground">{rank}</TableCell>
      <TableCell>
        <div className="flex min-w-0 items-center gap-2">
          <StockLogo symbol={stock.symbol} name={stock.name} logoUrl={stock.logo_url} size="xs" />
          <span className="font-mono text-[13px] font-semibold">{stock.symbol}</span>
          <span className="max-w-40 truncate text-[12px] text-muted-foreground" title={stock.name}>
            {stock.name}
          </span>
        </div>
      </TableCell>
      <TableCell className="hidden max-w-36 truncate text-[12px] text-muted-foreground lg:table-cell" title={stock.sector}>
        {stock.sector}
      </TableCell>
      <TableCell numeric>
        <Badge variant={scoreVariant(stock.momentum_score)} className="font-mono">
          {stock.momentum_score}
        </Badge>
      </TableCell>
      <TableCell numeric>{formatCurrency(stock.current_price)}</TableCell>
      <TableCell numeric>
        <PriceChange value={stock.price_change_pct} size="sm" />
      </TableCell>
      <TableCell numeric className={toneClass(stock.gap_pct)}>
        {signed(stock.gap_pct)}
      </TableCell>
      <TableCell numeric>
        <div className="flex items-center justify-end gap-2">
          <span className="relative hidden h-1 w-12 overflow-hidden rounded-full bg-muted sm:block" aria-hidden="true">
            <span
              className={cn('absolute inset-y-0 left-0 w-(--w) rounded-full', stock.rvol >= RVOL_SURGE ? 'bg-info' : 'bg-muted-foreground/50')}
              style={{ '--w': `${rvolPct(stock.rvol)}%` }}
            />
          </span>
          <span className={cn(stock.rvol >= RVOL_SURGE && 'text-info')}>{stock.rvol}x</span>
        </div>
      </TableCell>
      <TableCell numeric>
        <div className="flex items-center justify-end gap-2">
          <span className={cn('hidden xl:inline', toneClass(stock.vwap_position_pct))}>{signed(stock.vwap_position_pct)}</span>
          <Badge variant={stock.is_above_vwap ? 'gain' : 'loss'}>{stock.is_above_vwap ? 'Above' : 'Below'}</Badge>
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Badge variant={orb.variant}>{orb.label}</Badge>
      </TableCell>
      <TableCell numeric className="text-muted-foreground">
        {formatVolume(stock.volume)}
      </TableCell>
    </TableRow>
  );
});

function ScannerTable({ stocks, sortBy, onSort, onSelectStock }) {
  return (
    <Table containerClassName="max-h-[70vh]">
      <TableHeader sticky>
        <TableRow className="hover:bg-transparent">
          <TableHead>#</TableHead>
          <TableHead>Symbol</TableHead>
          <TableHead className="hidden lg:table-cell">
            <Hint id="sector">Sector</Hint>
          </TableHead>
          <SortHead label="Score" hint="momentum_score" sortKey="score" sortBy={sortBy} onSort={onSort} numeric />
          <TableHead numeric>
            <Hint id="price">Price</Hint>
          </TableHead>
          <SortHead label="Change" hint="change_pct" sortKey="change" sortBy={sortBy} onSort={onSort} numeric />
          <SortHead label="Gap" hint="gap_pct" sortKey="gap" sortBy={sortBy} onSort={onSort} numeric />
          <SortHead label="RVOL" hint="rel_volume" sortKey="rvol" sortBy={sortBy} onSort={onSort} numeric />
          <TableHead numeric>
            <Hint id="vwap">VWAP</Hint>
          </TableHead>
          <TableHead numeric>
            <Hint id="orb_15m">ORB 15m</Hint>
          </TableHead>
          <TableHead numeric>
            <Hint id="volume">Volume</Hint>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {stocks.map((stock, idx) => (
          <Row key={stock.symbol} stock={stock} rank={idx + 1} onSelectStock={onSelectStock} />
        ))}
      </TableBody>
    </Table>
  );
}

export default memo(ScannerTable);
