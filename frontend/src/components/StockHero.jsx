import { memo, useCallback, useState } from 'react';
import { ChevronDown, Plus, Star } from 'lucide-react';
import { formatCurrency, formatLargeNumber, formatPercent, formatVolume } from '@/utils/formatters';
import { useAuth } from '@/context/AuthContext';
import { useAssistantSurface } from '@/components/Assistant/surfaces';
import { quoteReading } from '@/components/Assistant/page';
import { userPlatformService } from '@/services/userPlatformService';
import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Separator, Skeleton, Spinner } from '@/components/ui/misc';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/sonner';
import { Hint, LivePrice, Metric, MetricGrid, PriceChange } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import { RangeBar } from './Tabs/parts/RangeBar';
import { dividendYieldRatio, fmtNum, fmtRatioPct, isNum } from './Tabs/parts/format';

function HeroSkeleton() {
  return (
    <Card className="flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-12 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-3.5 w-44" />
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
      <Separator />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </Card>
  );
}

function WatchlistMenu({ symbol }) {
  const { isAuthenticated, openAuthModal } = useAuth();
  const [open, setOpen] = useState(false);
  const [watchlists, setWatchlists] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');

  const loadWatchlists = useCallback(async () => {
    try {
      setLoading(true);
      const data = await userPlatformService.getWatchlists();
      setWatchlists(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching watchlists in StockHero:', err);
      toast.error('Could not load watchlists');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleOpenChange = (next) => {
    if (next && !isAuthenticated) {
      openAuthModal('login');
      return;
    }
    setOpen(next);
    if (next) loadWatchlists();
    if (!next) {
      setCreating(false);
      setNewName('');
    }
  };

  const toggle = async (wl) => {
    const present = wl.symbols?.includes(symbol);
    try {
      if (present) {
        await userPlatformService.removeSymbol(wl.id, symbol);
        setWatchlists((prev) => prev.map((w) => (w.id === wl.id ? { ...w, symbols: w.symbols.filter((s) => s !== symbol) } : w)));
        toast.success(`Removed ${symbol} from ${wl.name}`);
      } else {
        await userPlatformService.addSymbol(wl.id, symbol);
        setWatchlists((prev) => prev.map((w) => (w.id === wl.id ? { ...w, symbols: [...(w.symbols || []), symbol] } : w)));
        toast.success(`Added ${symbol} to ${wl.name}`);
      }
    } catch (err) {
      console.error('Failed to toggle watchlist symbol:', err);
      toast.error(present ? 'Could not remove from watchlist' : 'Could not add to watchlist');
    }
  };

  const create = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      const created = await userPlatformService.createWatchlist(name, symbol ? [symbol] : []);
      setWatchlists((prev) => [...prev, created]);
      setNewName('');
      setCreating(false);
      toast.success(`Created ${name} with ${symbol}`);
    } catch (err) {
      console.error('Failed to create watchlist:', err);
      toast.error('Could not create watchlist');
    }
  };

  const saved = watchlists.some((w) => w.symbols?.includes(symbol));

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <Hint id="watchlist_add">
        <DropdownMenuTrigger asChild>
          <Button variant={saved ? 'secondary' : 'outline'} size="xs" aria-label="Add to watchlist">
            <Star className={cn('size-3.5', saved && 'fill-current')} />
            {saved ? 'Saved' : 'Watchlist'}
            <ChevronDown className="size-3" />
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Save {symbol} to</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <div className="max-h-48 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-3 text-xs text-muted-foreground">
              <Spinner className="size-3.5" /> Loading
            </div>
          ) : watchlists.length === 0 ? (
            <div className="py-3 text-center text-xs text-muted-foreground">No watchlists yet</div>
          ) : (
            watchlists.map((wl) => (
              <DropdownMenuCheckboxItem
                key={wl.id}
                checked={Boolean(wl.symbols?.includes(symbol))}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={() => toggle(wl)}
              >
                <span className="truncate">{wl.name}</span>
              </DropdownMenuCheckboxItem>
            ))
          )}
        </div>
        <DropdownMenuSeparator />
        {creating ? (
          <form onSubmit={create} className="flex gap-1.5 p-1">
            <Input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.stopPropagation()}
              placeholder="Watchlist name"
              className="h-7 text-xs"
            />
            <Button type="submit" size="xs" disabled={!newName.trim()}>
              Add
            </Button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[13px] text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:bg-accent"
          >
            <Plus className="size-4" /> Create watchlist
          </button>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function StockHero({ overview, loading }) {
  useAssistantSurface('ticker.quote', { pageData: () => ({ quote: loading ? null : quoteReading(overview) }) });
  if (loading || !overview) return <HeroSkeleton />;

  const symbol = overview.symbol || '';
  const price = overview.currentPrice;
  const change = overview.priceChange;
  const changePct = overview.priceChangePct;
  const isEquity = Boolean(symbol && !symbol.startsWith('^') && overview.quoteType !== 'INDEX');

  const ttmPe = overview.trailingPE ?? overview.peRatio;
  const yieldRatio = dividendYieldRatio(overview);
  const avgVol = overview.averageVolume ?? overview.avgVolume;
  const low52 = overview.fiftyTwoWeekLow;
  const high52 = overview.fiftyTwoWeekHigh;
  const hasDay = isNum(overview.dayLow) && isNum(overview.dayHigh);
  const has52 = isNum(low52) && isNum(high52);

  const metrics = [
    isNum(overview.marketCap) && { key: 'mc', label: 'Market cap', hint: 'market_cap', value: formatLargeNumber(overview.marketCap) },
    isNum(ttmPe) && { key: 'pe', label: 'P/E (TTM)', hint: 'pe_ratio', value: fmtNum(ttmPe) },
    isNum(overview.forwardPE) && { key: 'fpe', label: 'Forward P/E', hint: 'forward_pe', value: fmtNum(overview.forwardPE) },
    isNum(overview.beta) && { key: 'beta', label: 'Beta', hint: 'beta', value: fmtNum(overview.beta) },
    isNum(overview.volume) && { key: 'vol', label: 'Volume', hint: 'volume', value: formatVolume(overview.volume) },
    isNum(avgVol) && { key: 'avg', label: 'Avg volume', hint: 'avg_volume', value: formatVolume(avgVol) },
    yieldRatio > 0 && { key: 'dy', label: 'Div. yield', hint: 'dividend_yield', value: fmtRatioPct(yieldRatio) },
  ].filter(Boolean);

  return (
    <Card data-assistant-target="quote" data-assistant-reading="quote" className="flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 items-center gap-3">
          <StockLogo symbol={symbol} name={overview.name} src={overview.logo_url} size="lg" />
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-xl font-semibold tracking-tight">{symbol}</h1>
              <Badge variant="outline">{overview.exchange || 'US'}</Badge>
              {overview.marketCapTier && <Badge variant="outline">{overview.marketCapTier} cap</Badge>}
              {isEquity && <WatchlistMenu symbol={symbol} />}
            </div>
            <p className="truncate text-[13px] text-muted-foreground" title={overview.name}>
              {overview.name}
            </p>
            {(overview.sector || overview.industry) && (
              <div className="flex flex-wrap gap-1.5">
                {overview.sector && overview.sector !== 'N/A' && <Badge variant="outline">{overview.sector}</Badge>}
                {overview.industry && overview.industry !== 'N/A' && <Badge variant="outline">{overview.industry}</Badge>}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            {overview.isLive != null && (
              <Hint id={overview.isLive ? 'live_badge' : 'delayed_badge'}>
                <Badge variant={overview.isLive ? 'gain' : 'outline'} tabIndex={0}>
                  {overview.isLive && <span className="size-1.5 animate-pulse rounded-full bg-gain" />}
                  {overview.isLive ? 'Live' : 'Delayed'}
                </Badge>
              </Hint>
            )}
            <LivePrice value={price} format={formatCurrency} className="px-1 text-[28px] leading-none font-semibold" />
          </div>
          {isNum(change) && (
            <div className="flex items-center gap-1.5">
              <PriceChange value={change} showArrow={false}>
                {`${change > 0 ? '+' : ''}${formatCurrency(change)}`}
              </PriceChange>
              <PriceChange value={changePct}>{formatPercent(changePct)}</PriceChange>
            </div>
          )}
        </div>
      </div>

      <Separator />

      <MetricGrid cols={6}>
        {metrics.map((m) => (
          <Metric key={m.key} label={m.label} hint={m.hint} value={m.value} />
        ))}
        {hasDay && (
          <Metric
            label="Day range"
            hint="day_range"
            value={`${formatCurrency(overview.dayLow)} – ${formatCurrency(overview.dayHigh)}`}
            sub={<RangeBar low={overview.dayLow} high={overview.dayHigh} value={price} className="mt-1" />}
          />
        )}
        {has52 && (
          <Metric
            label="52W range"
            hint="week52_range"
            value={`${formatCurrency(low52)} – ${formatCurrency(high52)}`}
            sub={<RangeBar low={low52} high={high52} value={price} className="mt-1" />}
          />
        )}
      </MetricGrid>
    </Card>
  );
}

export default memo(StockHero);
