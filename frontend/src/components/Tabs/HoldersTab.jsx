import { useMemo } from 'react';
import { useStockReport } from '../Assistant/surfaces';
import { holderTarget, holdingsReport } from '../Assistant/stockReports';
import { formatDate, formatLargeNumber, formatVolume } from '@/utils/formatters';
import { toneClass } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, Hint, SkeletonRows } from '@/components/shared';
import { isNum } from './parts/format';

function pctHeld(inst) {
  const v = inst['% Out'] !== undefined ? inst['% Out'] : inst.pctHeld;
  return isNum(v) ? Number(v) : null;
}

function holderChange(inst) {
  const v = inst.pctChange ?? inst['% Change'];
  return isNum(v) ? Number(v) : null;
}

export default function HoldersTab({ holdersData, loading }) {
  useStockReport('holders', holdersData, loading, q => holdingsReport(holdersData, q));
  const institutional = useMemo(() => holdersData?.institutional_holders || [], [holdersData]);
  const insiders = holdersData?.insider_transactions || [];

  const maxPct = useMemo(() => Math.max(0, ...institutional.map((i) => pctHeld(i) || 0)), [institutional]);
  const showChange = useMemo(() => institutional.some((i) => holderChange(i) != null), [institutional]);

  if (loading) {
    return (
      <Card role="status" aria-label="Loading ownership data" aria-busy="true" className="p-5">
        <SkeletonRows rows={6} />
      </Card>
    );
  }

  if (!holdersData) {
    return <Card data-assistant-target="holders"><EmptyState title="Ownership data unavailable" description="Holdings could not be loaded. Reopen this tab to try again." /></Card>;
  }

  return (
    <div className="flex flex-col gap-4">
      <Card data-assistant-target="holders">
        <CardHeader>
          <CardTitle>
            <Hint id="institutional">Institutional holders</Hint>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-2">
          {institutional.length === 0 ? (
            <EmptyState title="No institutional holdings data" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Holder</TableHead>
                  <TableHead numeric>Shares</TableHead>
                  <TableHead numeric>Value</TableHead>
                  <TableHead className="w-44">% Out</TableHead>
                  {showChange && (
                    <TableHead numeric>
                      <Hint id="holder_change">Change</Hint>
                    </TableHead>
                  )}
                  <TableHead numeric className="pr-5">Reported</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {institutional.map((inst, idx) => {
                  const pct = pctHeld(inst);
                  const chg = holderChange(inst);
                  const name = inst.Holder || inst.holder || inst.name;
                  return (
                    <TableRow key={idx} data-assistant-target={holderTarget(inst, idx)}>
                      <TableCell className="max-w-72 truncate pl-5 font-medium" title={name}>
                        {name}
                      </TableCell>
                      <TableCell numeric>{formatVolume(inst.Shares ?? inst.shares)}</TableCell>
                      <TableCell numeric>{formatLargeNumber(inst.Value ?? inst.value)}</TableCell>
                      <TableCell>
                        {pct != null ? (
                          <div className="flex items-center gap-2">
                            <Progress value={maxPct > 0 ? (pct / maxPct) * 100 : 0} className="w-20" />
                            <span className="font-mono text-[12.5px]">{(pct * 100).toFixed(2)}%</span>
                          </div>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      {showChange && (
                        <TableCell numeric className={toneClass(chg)}>
                          {chg != null ? `${chg > 0 ? '+' : ''}${(chg * 100).toFixed(2)}%` : '—'}
                        </TableCell>
                      )}
                      <TableCell numeric className="pr-5 text-muted-foreground">
                        {formatDate(inst['Date Reported'] || inst.dateReported)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {insiders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>
              <Hint id="insider">Insider transactions</Hint>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Insider</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead numeric>Shares</TableHead>
                  <TableHead numeric>Value</TableHead>
                  <TableHead className="pr-5">Type</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {insiders.slice(0, 15).map((tx, idx) => {
                  const shares = tx.Shares || tx.shares;
                  const text = (tx.Text || tx.text || tx.transactionType || '').toLowerCase();
                  const isBuy = text.includes('buy') || text.includes('purchase') || (shares && shares > 0 && !text.includes('sale'));
                  const label = tx.Text || (isBuy ? 'Purchase' : 'Sale');
                  return (
                    <TableRow key={idx} data-assistant-target={holderTarget(tx, idx, true)}>
                      <TableCell className="pl-5 font-medium">{tx.Insider || tx.insider || tx.name}</TableCell>
                      <TableCell className="text-muted-foreground">{tx.Position || tx.position || tx.relationship || 'Officer / Director'}</TableCell>
                      <TableCell className="text-muted-foreground">{formatDate(tx['Start Date'] || tx.startDate || tx.date)}</TableCell>
                      <TableCell numeric>{formatVolume(shares)}</TableCell>
                      <TableCell numeric>{formatLargeNumber(tx.Value || tx.value)}</TableCell>
                      <TableCell className="max-w-64 pr-5">
                        <Badge variant={isBuy ? 'gain' : 'loss'} className="max-w-full truncate" title={label}>
                          {label}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
