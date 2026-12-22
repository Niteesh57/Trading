import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, FileUp, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import { portfolioService } from '@/services/portfolioService';
import { blankTrade, money, num, pct, toPayload, validateTrade } from './portfolioFormat';

const CSV_EXAMPLE = 'symbol,side,quantity,price,date,fees,note\nAAPL,buy,10,185.20,2025-01-15,1,first buy\nAAPL,sell,4,210.00,2025-06-02,1,';

function Signed({ value, format = money }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">–</span>;
  return <span className={cn(value > 0 ? 'text-gain' : value < 0 ? 'text-loss' : '')}>{format(value)}</span>;
}

function SymbolButton({ symbol, onSelectStock }) {
  return (
    <button type="button" onClick={() => onSelectStock?.(symbol)} title={`Open ${symbol} chart`}
      className="cursor-pointer font-semibold text-primary underline decoration-primary/30 underline-offset-[3px] hover:decoration-primary">
      {symbol}
    </button>
  );
}

function TradeForm({ value, onChange, idPrefix, inDialog = false }) {
  const set = (key) => (e) => onChange({ ...value, [key]: e.target.value });
  const field = 'flex flex-col gap-1.5 text-xs font-medium text-muted-foreground';
  return (
    <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3', !inDialog && 'lg:grid-cols-7')}>
      <label className={field} htmlFor={`${idPrefix}-symbol`}>Symbol
        <Input id={`${idPrefix}-symbol`} value={value.symbol} onChange={set('symbol')} placeholder="AAPL" autoComplete="off" className="uppercase" />
      </label>
      <div className={field}>Side
        <Select value={value.side} onValueChange={(side) => onChange({ ...value, side })} aria-label="Trade side">
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="buy">Buy</SelectItem>
            <SelectItem value="sell">Sell</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <label className={field} htmlFor={`${idPrefix}-qty`}>Quantity
        <Input id={`${idPrefix}-qty`} type="number" min="0" step="any" inputMode="decimal" value={value.quantity} onChange={set('quantity')} />
      </label>
      <label className={field} htmlFor={`${idPrefix}-price`}>Price
        <Input id={`${idPrefix}-price`} type="number" min="0" step="any" inputMode="decimal" value={value.price} onChange={set('price')} />
      </label>
      <label className={field} htmlFor={`${idPrefix}-fees`}>Fees
        <Input id={`${idPrefix}-fees`} type="number" min="0" step="any" inputMode="decimal" value={value.fees} onChange={set('fees')} />
      </label>
      <label className={cn(field, 'max-sm:col-span-2')} htmlFor={`${idPrefix}-date`}>Date
        <Input id={`${idPrefix}-date`} type="date" value={value.traded_at} onChange={set('traded_at')} />
      </label>
      <label className={cn(field, 'max-sm:col-span-2')} htmlFor={`${idPrefix}-note`}>Note
        <Input id={`${idPrefix}-note`} value={value.note} onChange={set('note')} placeholder="Optional" />
      </label>
    </div>
  );
}

function Totals({ totals, missing }) {
  const tiles = [
    { label: 'Market value', value: totals?.market_value, signed: false },
    { label: 'Unrealised P&L', value: totals?.unrealized_pnl, signed: true },
    { label: 'Realised P&L', value: totals?.realized_pnl, signed: true },
    { label: 'Total P&L', value: totals?.total_pnl, signed: true },
    { label: "Today's change", value: totals?.day_change, signed: true },
  ];
  return (
    <div className="flex flex-col gap-2">
      {/* Five tiles with no empty cell: 1 + 2 + 2 on phones, 3 + 2 on tablets, one row on desktop. */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-6 lg:grid-cols-5">
        {tiles.map(({ label, value, signed }, i) => (
          <div key={label} className={cn('flex flex-col gap-0.5 bg-card px-4 py-3 lg:col-span-1', i === 0 && 'max-sm:col-span-2', i < 3 ? 'sm:col-span-2' : 'sm:col-span-3')}>
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</span>
            <span className="text-base font-semibold tabular-nums">{signed ? <Signed value={value} /> : money(value)}</span>
          </div>
        ))}
      </div>
      {missing?.length > 0 && (
        <p className="text-xs text-muted-foreground">No current price for {missing.join(', ')}: value and unrealised P&L are left blank for them.</p>
      )}
    </div>
  );
}

export default function PortfolioPage({ onSelectStock }) {
  const [trades, setTrades] = useState([]);
  const [book, setBook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(blankTrade);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [csv, setCsv] = useState('');
  const [importErrors, setImportErrors] = useState([]);
  const fileRef = useRef(null);

  const load = useCallback(() => Promise.all([portfolioService.listTrades(), portfolioService.positions()])
    .then(([t, p]) => { setTrades(t); setBook(p); })
    .catch((err) => toast.error(err.message || 'Could not load your portfolio.'))
    .finally(() => setLoading(false)), []);

  useEffect(() => {
    Promise.all([portfolioService.listTrades(), portfolioService.positions()])
      .then(([t, p]) => { setTrades(t); setBook(p); })
      .catch((err) => toast.error(err.message || 'Could not load your portfolio.'))
      .finally(() => setLoading(false));
  }, []);
  const refresh = () => { setLoading(true); load(); };

  const save = async (value, id) => {
    const problem = validateTrade(value);
    if (problem) { toast.error(problem); return false; }
    setSaving(true);
    try {
      if (id) await portfolioService.editTrade(id, toPayload(value));
      else await portfolioService.addTrade(toPayload(value));
      toast.success(id ? 'Trade updated' : 'Trade added');
      await load();
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const remove = async (trade) => {
    if (!window.confirm(`Delete the ${trade.side} of ${num(trade.quantity)} ${trade.symbol} on ${trade.traded_at}?`)) return;
    try {
      await portfolioService.deleteTrade(trade.id);
      toast.success('Trade deleted');
      await load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const runImport = async () => {
    setImportErrors([]);
    try {
      const res = await portfolioService.importCsv(csv);
      toast.success(`Imported ${res.imported} trades`);
      setCsv('');
      await load();
    } catch (err) {
      setImportErrors(err.errors?.length ? err.errors : [err.message]);
    }
  };

  const readFile = async (e) => {
    const file = e.target.files?.[0];
    if (file) setCsv(await file.text());
    e.target.value = '';
  };

  const rows = useMemo(() => book?.rows || [], [book]);
  const open = useMemo(() => rows.filter(r => r.open).sort((a, b) => (b.market_value || 0) - (a.market_value || 0)), [rows]);
  const closed = useMemo(() => rows.filter(r => !r.open), [rows]);
  const sortedTrades = useMemo(() => [...trades].sort((a, b) => (b.traded_at.localeCompare(a.traded_at)) || b.id - a.id), [trades]);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        icon={Briefcase}
        title="Portfolio"
        description="Record your trades to track positions and P&L. Average cost method; prices are the latest daily closes (delayed). Only you can see these trades, and the assistant can read them but never change them."
        actions={<Button variant="outline" size="sm" onClick={refresh} disabled={loading}><RefreshCw className={cn(loading && 'animate-spin')} />Refresh</Button>}
      />

      <Totals totals={book?.totals} missing={book?.missing_prices} />

      <Card>
        <CardHeader className="flex-col items-stretch gap-0">
          <CardTitle>Add a trade</CardTitle>
          <CardDescription>A sell cannot be more than the shares you held on that date.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <TradeForm value={draft} onChange={setDraft} idPrefix="new-trade" />
          <div>
            <Button onClick={async () => { if (await save(draft)) setDraft(blankTrade()); }} disabled={saving}><Plus />Add trade</Button>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="positions" className="gap-3">
        <TabsList>
          <TabsTrigger value="positions">Positions <Badge variant="secondary">{open.length}</Badge></TabsTrigger>
          <TabsTrigger value="trades">Trades <Badge variant="secondary">{trades.length}</Badge></TabsTrigger>
          <TabsTrigger value="closed">Closed</TabsTrigger>
          <TabsTrigger value="import">Import CSV</TabsTrigger>
        </TabsList>

        <TabsContent value="positions">
          <Card className="overflow-hidden py-0">
            {open.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead><TableHead numeric>Shares</TableHead><TableHead numeric>Avg cost</TableHead>
                    <TableHead numeric>Price</TableHead><TableHead numeric>Value</TableHead><TableHead numeric>Unrealised</TableHead>
                    <TableHead numeric>Return</TableHead><TableHead numeric>Today</TableHead><TableHead numeric>Allocation</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {open.map(r => (
                    <TableRow key={r.symbol}>
                      <TableCell><SymbolButton symbol={r.symbol} onSelectStock={onSelectStock} /></TableCell>
                      <TableCell numeric>{num(r.quantity)}</TableCell>
                      <TableCell numeric>{money(r.avg_cost)}</TableCell>
                      <TableCell numeric>{money(r.price)}</TableCell>
                      <TableCell numeric>{money(r.market_value)}</TableCell>
                      <TableCell numeric><Signed value={r.unrealized_pnl} /></TableCell>
                      <TableCell numeric><Signed value={r.unrealized_pct} format={pct} /></TableCell>
                      <TableCell numeric><Signed value={r.day_change} /></TableCell>
                      <TableCell numeric>{r.allocation_pct == null ? '–' : `${r.allocation_pct.toFixed(1)}%`}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState icon={Briefcase} title={loading ? 'Loading…' : 'No open positions'} description="Add a buy above or import a CSV of your trades." />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="trades">
          <Card className="overflow-hidden py-0">
            {sortedTrades.length ? (
              <Table containerClassName="max-h-[32rem]">
                <TableHeader sticky>
                  <TableRow>
                    <TableHead>Date</TableHead><TableHead>Symbol</TableHead><TableHead>Side</TableHead><TableHead numeric>Shares</TableHead>
                    <TableHead numeric>Price</TableHead><TableHead numeric>Fees</TableHead><TableHead>Note</TableHead><TableHead className="w-20" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedTrades.map(t => (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap">{t.traded_at}</TableCell>
                      <TableCell><SymbolButton symbol={t.symbol} onSelectStock={onSelectStock} /></TableCell>
                      <TableCell><Badge variant={t.side === 'buy' ? 'secondary' : 'outline'}>{t.side}</Badge></TableCell>
                      <TableCell numeric>{num(t.quantity)}</TableCell>
                      <TableCell numeric>{money(t.price)}</TableCell>
                      <TableCell numeric>{money(t.fees)}</TableCell>
                      <TableCell className="max-w-48 truncate text-muted-foreground">{t.note || ''}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${t.symbol} trade`} onClick={() => setEditing({ id: t.id, value: blankTrade(t) })}><Pencil /></Button>
                          <Button variant="ghost" size="icon-sm" aria-label={`Delete ${t.symbol} trade`} onClick={() => remove(t)}><Trash2 /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState icon={Briefcase} title={loading ? 'Loading…' : 'No trades yet'} description="Your recorded buys and sells appear here." />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="closed">
          <Card className="overflow-hidden py-0">
            {closed.length || book?.realized?.length ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Symbol</TableHead><TableHead numeric>Trades</TableHead><TableHead numeric>Realised P&L</TableHead><TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.filter(r => r.realized_pnl).map(r => (
                    <TableRow key={r.symbol}>
                      <TableCell><SymbolButton symbol={r.symbol} onSelectStock={onSelectStock} /></TableCell>
                      <TableCell numeric>{r.trades}</TableCell>
                      <TableCell numeric><Signed value={r.realized_pnl} /></TableCell>
                      <TableCell>{r.open ? 'partly sold' : 'closed'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <EmptyState title="No realised P&L yet" description="Realised profit and loss appears after a sell." />
            )}
          </Card>
        </TabsContent>

        <TabsContent value="import">
          <Card>
            <CardHeader className="flex-col items-stretch gap-0">
              <CardTitle>Import trades from CSV</CardTitle>
              <CardDescription>
                The first row names the columns: symbol, side, quantity, price, date (fees and note optional). Common broker names such as
                ticker, action, shares, commission and trade date also work. If any row is invalid, nothing is imported.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Textarea value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={CSV_EXAMPLE} rows={7} className="font-mono text-xs" aria-label="CSV text" />
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={readFile} />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => fileRef.current?.click()}><FileUp />Choose file</Button>
                <Button onClick={runImport} disabled={!csv.trim()}>Import</Button>
              </div>
              {importErrors.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-5 text-xs text-loss" aria-live="polite">
                  {importErrors.map((e) => <li key={e}>{e}</li>)}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Edit trade</DialogTitle>
            <DialogDescription>Positions and P&L are recalculated from all your trades.</DialogDescription>
          </DialogHeader>
          {editing && <TradeForm value={editing.value} onChange={(value) => setEditing({ ...editing, value })} idPrefix="edit-trade" inDialog />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={saving} onClick={async () => { if (await save(editing.value, editing.id)) setEditing(null); }}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
