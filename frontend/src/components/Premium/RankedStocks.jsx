import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { EmptyState, ErrorState, PageHeader, SkeletonCards } from '@/components/shared';
import SymbolSearch from './SymbolSearch';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';

export function formatRankingPercent(value) {
  if (value > 0 && value < 0.01) return '<0.01%';
  return `${value.toFixed(2)}%`;
}

export default function RankedStocks({ strategy, result, onBack, onRetry, onOpenSymbol }) {
  const { run, rows = [], interval = '1d' } = result?.data || {};
  const openSymbol = (symbol) => onOpenSymbol(symbol, interval);
  const byScore = rows.some((r) => r.score != null);
  useAssistantSurface('premium.rankings', {
    stocks: () => !result?.data && !result?.error ? null : rows,
    context: { active_strategy: 'premium_' + strategy.id },
    controls: { stock: field('', rows.map(r => r.symbol), openSymbol) },
    read: () => run ? `${strategy.name}, ${run.window_start} to ${run.as_of}. ` +
      rows.slice(0, 5).map(r => byScore ? `${r.symbol}: momentum score ${r.score.toFixed(2)}.` :
        `${r.symbol}: simulated return ${formatRankingPercent(r.net_return_pct)}, ${r.trade_count} closed trades.`).join(' ') :
      'A published ranking is unavailable.',
  });
  return (
    <div data-assistant-target="stocks" className="flex flex-col gap-4 p-4 md:p-6">
      <Button variant="ghost" size="sm" className="w-fit" onClick={onBack}><ArrowLeft /> All Premium strategies</Button>
      <PageHeader title={strategy.name} description={byScore ?
        'Today\'s momentum leaders, strongest first: volatility-adjusted 6- and 12-month momentum, as in the NSE Nifty200 Momentum 30 index. Choose a ticker to open its chart.' :
        'Top 50 stocks by simulated daily net return after costs. Choose a ticker to open its chart.'} />
      {!result?.data && !result?.error && <SkeletonCards count={1} />}
      {result?.error && <ErrorState description={result.error} onRetry={onRetry} />}
      {result?.data && !run && (
        <EmptyState title="Rankings haven’t been published yet" description="The first completed worker run will populate this list." />
      )}
      {run && (
        <>
          <p className="text-sm text-muted-foreground">
            {run.universe} · {run.window_start} to {run.as_of} · {run.evaluated_count.toLocaleString()} of {run.universe_count.toLocaleString()} stocks evaluated.
            {run.no_history_count > 0 && ` ${run.no_history_count} had no usable daily history.`}
            {' '}Results use the default strategy settings and include the number of closed trades behind each return.
          </p>
          {rows.length === 0 ? (
            <EmptyState title="No profitable stocks in this run" description="You can still search for a ticker below." />
          ) : (
            <Card>
              <CardContent className="space-y-3">
                <h2 className="font-semibold">{rows.length} ranked stocks</h2>
                <Table containerClassName="max-h-96">
                  <TableHeader sticky>
                    <TableRow>
                      <TableHead>Stock</TableHead>
                      {byScore && <TableHead numeric aria-sort="descending">Momentum score</TableHead>}
                      <TableHead numeric aria-sort={byScore ? undefined : 'descending'}>{byScore ? 'Past simulated return' : 'Net return'}</TableHead>
                      <TableHead numeric>Closed trades</TableHead>
                      <TableHead numeric>Win rate</TableHead>
                      <TableHead numeric>Data through</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <TableRow key={row.symbol} data-assistant-target={'stock_' + row.symbol}>
                        <TableCell>
                          <Button variant="link" size="sm" className="h-auto p-0 font-mono font-semibold" onClick={() => openSymbol(row.symbol)}>
                            {row.rank}. {row.symbol}
                          </Button>
                        </TableCell>
                        {byScore && <TableCell numeric>{row.score.toFixed(2)}</TableCell>}
                        <TableCell numeric>{formatRankingPercent(row.net_return_pct)}</TableCell>
                        <TableCell numeric>{row.trade_count}</TableCell>
                        <TableCell numeric>{formatRankingPercent(row.win_rate)}</TableCell>
                        <TableCell numeric>{row.data_through}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}
      <Card>
        <CardContent className="space-y-2">
          <h2 className="font-semibold">Search any ticker</h2>
          <SymbolSearch value="" onSelect={openSymbol} />
        </CardContent>
      </Card>
    </div>
  );
}
