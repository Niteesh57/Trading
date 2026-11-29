import { memo, useMemo, useState } from 'react';
import { ListPlus, MoreHorizontal, Plus, Star, Trash2, X } from 'lucide-react';
import { cn, toneClass } from '@/lib/utils';
import { formatCurrency, formatVolume } from '@/utils/formatters';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState, Hint, SkeletonRows } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import { ConfirmDialog } from './ConfirmDialog';
import { useWatchlists } from './useWatchlists';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';

function toRows(wl) {
  if (!wl) return [];
  const source =
    wl.quotes && wl.quotes.length > 0
      ? wl.quotes
      : (wl.symbols || []).map((s) => ({ symbol: s, current_price: 0, change: 0, change_percent: 0, volume: 0 }));
  return source.map((q) => ({
    symbol: q.symbol,
    name: q.name || q.company_name || '',
    price: q.current_price || q.price || 0,
    change: q.change !== undefined ? q.change : 0,
    changePct: q.change_percent !== undefined ? q.change_percent : q.percent_change !== undefined ? q.percent_change : 0,
    volume: q.volume || 0,
  }));
}

function CreateWatchlistDialog({ open, onOpenChange, onCreate, isSubmitting }) {
  const [name, setName] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const ok = await onCreate(name);
    if (ok) {
      setName('');
      onOpenChange(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>New watchlist</DialogTitle>
          <DialogDescription className="text-[13px]">Group symbols you want to follow.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wl-new-name">Name</Label>
            <Input id="wl-new-name" placeholder="e.g. Semiconductors" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting || !name.trim()}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const SymbolRow = memo(function SymbolRow({ row, compact, onSelect, onRemove }) {
  const hasPrice = row.price > 0;
  const sign = row.change >= 0 ? '+' : '';
  return (
    <TableRow>
      <TableCell>
        <button
          type="button"
          onClick={() => onSelect?.(row.symbol)}
          className="flex items-center gap-2.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <StockLogo symbol={row.symbol} name={row.name} size="xs" />
          <span className="flex min-w-0 flex-col">
            <span className="font-mono text-[13px] font-semibold hover:underline">{row.symbol}</span>
            {row.name && (
              <span className="max-w-40 truncate text-[11px] text-muted-foreground" title={row.name}>
                {row.name}
              </span>
            )}
          </span>
        </button>
      </TableCell>
      <TableCell numeric>{hasPrice ? formatCurrency(row.price) : '—'}</TableCell>
      <TableCell numeric className={hasPrice ? toneClass(row.change) : 'text-muted-foreground'}>
        {hasPrice ? `${sign}${row.change.toFixed(2)} (${sign}${row.changePct.toFixed(2)}%)` : '—'}
      </TableCell>
      {!compact && (
        <TableCell numeric className="text-muted-foreground">
          {row.volume > 0 ? formatVolume(row.volume) : '—'}
        </TableCell>
      )}
      <TableCell className="w-10 text-right">
        <Hint label={`Remove ${row.symbol}`}>
          <Button variant="ghost" size="icon-xs" aria-label={`Remove ${row.symbol}`} onClick={() => onRemove(row.symbol)}>
            <X />
          </Button>
        </Hint>
      </TableCell>
    </TableRow>
  );
});

/**
 * Watchlists list + active watchlist detail. Owns its data via useWatchlists.
 * `compact` hides the volume column (used inside UserPlatformModal).
 */
export function WatchlistsSection({ onSelectStock, compact = false, className }) {
  const { watchlists, loading, active, setActiveId, isSubmitting, create, addSymbol, removeSymbol, remove } = useWatchlists();
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [symbolInput, setSymbolInput] = useState('');

  const rows = useMemo(() => toRows(active), [active]);
  useAssistantSurface('account.watchlists', {
    controls: { list: field(active?.name, watchlists.map(w => w.name), name => setActiveId(watchlists.find(w => w.name === name).id)) },
    read: () => active ? `Watchlist ${active.name}. Symbols: ${rows.map(r => r.symbol).join(', ') || 'none'}.` : 'No watchlist is selected.',
  });

  const handleAddSymbol = async (e) => {
    e.preventDefault();
    if (!symbolInput.trim()) return;
    const ok = await addSymbol(symbolInput);
    if (ok) setSymbolInput('');
  };

  return (
    <div className={cn('grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]', className)}>
      <Card className="flex flex-col">
        <CardHeader className="items-center pb-2">
          <CardTitle className="text-[13px]">
            Watchlists <span className="font-normal text-muted-foreground">{watchlists.length}</span>
          </CardTitle>
          <CardAction>
            <Hint label="New watchlist">
              <Button variant="ghost" size="icon-xs" aria-label="New watchlist" onClick={() => setCreateOpen(true)}>
                <Plus />
              </Button>
            </Hint>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-0.5 px-2 pb-2">
          {loading && watchlists.length === 0 ? (
            <SkeletonRows rows={3} className="px-1" />
          ) : watchlists.length === 0 ? (
            <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">No watchlists yet.</p>
          ) : (
            watchlists.map((w) => {
              const selected = active?.id === w.id;
              return (
                <div
                  key={w.id}
                  className={cn(
                    'group flex items-center gap-1 rounded-md pr-1 transition-colors',
                    selected ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setActiveId(w.id)}
                    aria-current={selected ? 'true' : undefined}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span className="truncate text-[13px] font-medium" title={w.name}>
                      {w.name}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground tabular-nums">{(w.symbols || []).length}</span>
                  </button>
                  <DropdownMenu>
                    <Hint label="Watchlist actions">
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Actions for ${w.name}`}
                          className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                    </Hint>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem variant="destructive" onSelect={() => setPendingDelete(w)}>
                        <Trash2 />
                        Delete watchlist
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0">
        {active ? (
          <>
            <CardHeader className="flex-wrap items-center">
              <div className="min-w-0">
                <CardTitle className="truncate">{active.name}</CardTitle>
                <CardDescription>
                  {(active.symbols || []).length} symbols · select a symbol to open its chart
                </CardDescription>
              </div>
              <form onSubmit={handleAddSymbol} className="flex w-full gap-2 sm:w-auto">
                <Input
                  aria-label="Ticker symbol"
                  placeholder="Add ticker, e.g. NVDA"
                  value={symbolInput}
                  onChange={(e) => setSymbolInput(e.target.value.toUpperCase())}
                  className="h-8 font-mono uppercase sm:w-44"
                />
                <Button type="submit" size="sm" variant="outline" disabled={isSubmitting || !symbolInput.trim()}>
                  <Plus />
                  Add
                </Button>
              </form>
            </CardHeader>
            <CardContent className="px-2">
              {rows.length === 0 ? (
                <EmptyState
                  icon={Star}
                  title="No symbols yet"
                  description="Add a ticker above or use the star on any stock page."
                  className="py-10"
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Symbol</TableHead>
                      <TableHead numeric>
                        <Hint id="price">Last</Hint>
                      </TableHead>
                      <TableHead numeric>
                        <Hint id="change">Change</Hint>
                      </TableHead>
                      {!compact && (
                        <TableHead numeric>
                          <Hint id="volume">Volume</Hint>
                        </TableHead>
                      )}
                      <TableHead>
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row) => (
                      <SymbolRow key={row.symbol} row={row} compact={compact} onSelect={onSelectStock} onRemove={removeSymbol} />
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </>
        ) : (
          <EmptyState
            icon={ListPlus}
            title={loading ? 'Loading watchlists…' : 'No watchlist selected'}
            description="Create a watchlist to start tracking symbols."
            action={
              !loading && (
                <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
                  <Plus />
                  New watchlist
                </Button>
              )
            }
          />
        )}
      </Card>

      <CreateWatchlistDialog open={createOpen} onOpenChange={setCreateOpen} onCreate={create} isSubmitting={isSubmitting} />
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(o) => !o && setPendingDelete(null)}
        title="Delete watchlist?"
        description={pendingDelete ? `“${pendingDelete.name}” and its symbols will be removed.` : undefined}
        onConfirm={() => pendingDelete && remove(pendingDelete.id)}
      />
    </div>
  );
}

export default WatchlistsSection;
