import { memo } from 'react';
import { cn, toneClass } from '@/lib/utils';
import { formatCurrency, formatPercent, formatVolume } from '@/utils/formatters';
import { EmptyState, Hint } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

import { strikeTarget } from '../../Assistant/stockReports';

const dash = '—';
const ivText = (c) => (c?.impliedVolatility ? `${(c.impliedVolatility * 100).toFixed(1)}%` : dash);
const num = (v, digits = 3) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(digits) : dash);

/** Header label with a definition tooltip. */
function H({ id, children, ...props }) {
  return (
    <TableHead {...props}>
      <Hint id={id}>{children}</Hint>
    </TableHead>
  );
}

const CHAIN_COLUMNS = [
  { key: 'last', label: 'Last', hint: 'price' },
  { key: 'bidask', label: 'Bid / Ask', hint: 'bid_ask' },
  { key: 'chg', label: 'Chg %', hint: 'change_pct' },
  { key: 'vol', label: 'Vol', hint: 'option_volume' },
  { key: 'oi', label: 'OI', hint: 'open_interest' },
  { key: 'iv', label: 'IV', hint: 'iv' },
];

function chainCells(c, itmClass) {
  const tint = c?.inTheMoney ? itmClass : undefined;
  return [
    <TableCell key="last" numeric className={cn('font-medium', tint)}>
      {c ? formatCurrency(c.lastPrice) : dash}
    </TableCell>,
    <TableCell key="bidask" numeric className={cn('text-muted-foreground', tint)}>
      {c ? `${c.bid ?? dash} / ${c.ask ?? dash}` : dash}
    </TableCell>,
    <TableCell key="chg" numeric className={cn(c?.percentChange !== undefined && toneClass(c?.percentChange || 0), tint)}>
      {c?.percentChange !== undefined ? formatPercent(c.percentChange) : dash}
    </TableCell>,
    <TableCell key="vol" numeric className={tint}>
      {c?.volume ? formatVolume(c.volume) : dash}
    </TableCell>,
    <TableCell key="oi" numeric className={tint}>
      {c?.openInterest ? formatVolume(c.openInterest) : dash}
    </TableCell>,
    <TableCell key="iv" numeric className={tint}>
      {ivText(c)}
    </TableCell>,
  ];
}

/** Calls | strike | puts, one row per strike. */
export const SideBySideChain = memo(function SideBySideChain({ rows, spot }) {
  if (!rows.length) {
    return <EmptyState title="No contracts in this range" description="Switch the strike range to All to see the full chain." />;
  }
  return (
    <Table containerClassName="max-h-[640px]">
      <TableHeader sticky>
        <TableRow className="hover:bg-transparent">
          <TableHead colSpan={6} className="border-r text-center text-gain">
            <Hint id="call">Calls</Hint>
          </TableHead>
          <TableHead className="bg-muted text-center text-foreground">
            <Hint id="strike">Strike</Hint>
          </TableHead>
          <TableHead colSpan={6} className="border-l text-center text-loss">
            <Hint id="put">Puts</Hint>
          </TableHead>
        </TableRow>
        <TableRow className="hover:bg-transparent">
          {CHAIN_COLUMNS.map((col, i) => (
            <H key={`c-${col.key}`} id={col.hint} numeric className={cn(i === CHAIN_COLUMNS.length - 1 && 'border-r')}>
              {col.label}
            </H>
          ))}
          <TableHead className="bg-muted text-center">Price</TableHead>
          {CHAIN_COLUMNS.map((col, i) => (
            <H key={`p-${col.key}`} id={col.hint} numeric className={cn(i === 0 && 'border-l')}>
              {col.label}
            </H>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const isATM = spot && Math.abs(row.strike - spot) <= spot * 0.015;
          const callCells = chainCells(row.call, 'bg-gain-soft');
          const putCells = chainCells(row.put, 'bg-loss-soft');
          return (
            <TableRow key={row.strike} className={cn(isATM && 'bg-muted')}>
              {callCells.slice(0, -1)}
              <TableCell numeric className={cn('border-r', row.call?.inTheMoney && 'bg-gain-soft')}>
                {ivText(row.call)}
              </TableCell>
              <TableCell data-assistant-target={strikeTarget(row.strike)} className={cn('bg-muted/60 text-center font-mono text-[13px] font-semibold tabular-nums', isATM && 'bg-accent')}>
                {formatCurrency(row.strike)}
                {isATM && (
                  <Badge variant="outline" className="ml-1.5 align-middle">
                    ATM
                  </Badge>
                )}
              </TableCell>
              <TableCell numeric className={cn('border-l font-medium', row.put?.inTheMoney && 'bg-loss-soft')}>
                {row.put ? formatCurrency(row.put.lastPrice) : dash}
              </TableCell>
              {putCells.slice(1)}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
});

/** Single list of calls or puts with full contract detail. */
export const SingleTypeChain = memo(function SingleTypeChain({ contracts, type }) {
  const hasGreeks = contracts.some((c) => typeof c.delta === 'number');
  const itm = type === 'calls' ? 'bg-gain-soft' : 'bg-loss-soft';

  if (!contracts.length) {
    return <EmptyState title="No contracts in this range" description="Switch the strike range to All to see the full chain." />;
  }

  return (
    <Table containerClassName="max-h-[640px]">
      <TableHeader sticky>
        <TableRow className="hover:bg-transparent">
          <TableHead>Contract</TableHead>
          <H id="strike" numeric>
            Strike
          </H>
          <H id="price" numeric>
            Last
          </H>
          <H id="bid_ask" numeric>
            Bid
          </H>
          <H id="bid_ask" numeric>
            Ask
          </H>
          <H id="change" numeric>
            Chg
          </H>
          <H id="change_pct" numeric>
            Chg %
          </H>
          <H id="option_volume" numeric>
            Volume
          </H>
          <H id="open_interest" numeric>
            Open int.
          </H>
          <H id="iv" numeric>
            IV
          </H>
          {hasGreeks && (
            <>
              <H id="delta" numeric>
                Delta
              </H>
              <H id="gamma" numeric>
                Gamma
              </H>
              <H id="theta" numeric>
                Theta
              </H>
              <H id="vega" numeric>
                Vega
              </H>
            </>
          )}
          <H id="itm">Moneyness</H>
        </TableRow>
      </TableHeader>
      <TableBody>
        {contracts.map((c) => (
          <TableRow key={c.contractSymbol} className={cn(c.inTheMoney && itm)}>
            <TableCell className="font-mono text-xs text-muted-foreground">{c.contractSymbol}</TableCell>
            <TableCell data-assistant-target={strikeTarget(c.strike)} numeric className="font-semibold">
              {formatCurrency(c.strike)}
            </TableCell>
            <TableCell numeric className="font-medium">
              {formatCurrency(c.lastPrice)}
            </TableCell>
            <TableCell numeric>{c.bid !== null ? formatCurrency(c.bid) : dash}</TableCell>
            <TableCell numeric>{c.ask !== null ? formatCurrency(c.ask) : dash}</TableCell>
            <TableCell numeric className={toneClass(c.change || 0)}>
              {c.change !== null && c.change !== undefined ? `${c.change > 0 ? '+' : ''}${c.change.toFixed(2)}` : dash}
            </TableCell>
            <TableCell numeric className={toneClass(c.percentChange || 0)}>
              {c.percentChange !== null ? formatPercent(c.percentChange) : dash}
            </TableCell>
            <TableCell numeric>{c.volume ? formatVolume(c.volume) : dash}</TableCell>
            <TableCell numeric>{c.openInterest ? formatVolume(c.openInterest) : dash}</TableCell>
            <TableCell numeric>{ivText(c)}</TableCell>
            {hasGreeks && (
              <>
                <TableCell numeric>{num(c.delta)}</TableCell>
                <TableCell numeric>{num(c.gamma, 4)}</TableCell>
                <TableCell numeric>{num(c.theta)}</TableCell>
                <TableCell numeric>{num(c.vega)}</TableCell>
              </>
            )}
            <TableCell>
              <Badge variant={c.inTheMoney ? (type === 'calls' ? 'gain' : 'loss') : 'outline'}>{c.inTheMoney ? 'ITM' : 'OTM'}</Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
});
