import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Briefcase, Building, ExternalLink, RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCurrency, formatLargeNumber } from '@/utils/formatters';
import { EmptyState, Hint, Metric, MetricGrid, PriceChange, SkeletonPanel, SkeletonRows } from '@/components/shared';
import { StockLogo } from '@/components/shared/StockLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Progress, Skeleton } from '@/components/ui/misc';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import InvestorAvatar from '../InvestorAvatar';

function holdingWeight(h, total) {
  if (h.portfolio_pct != null) return Number(h.portfolio_pct) || 0;
  return total > 0 && h.market_value ? (h.market_value / total) * 100 : 0;
}

function SymbolLink({ symbol, onSelectStock, className }) {
  if (!symbol) return <span className="text-muted-foreground">—</span>;
  return (
    <Hint label={`Open ${symbol} chart`}>
      <button
        type="button"
        onClick={() => onSelectStock && onSelectStock(symbol)}
        className={cn(
          'cursor-pointer rounded-sm font-mono font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50',
          className
        )}
      >
        {symbol}
      </button>
    </Hint>
  );
}

function DetailSkeleton() {
  return (
    <>
      <div className="flex items-center gap-4 rounded-xl border bg-card p-5">
        <Skeleton className="size-16 rounded-lg" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-3 w-80 max-w-full" />
        </div>
      </div>
      <SkeletonPanel />
      <SkeletonRows rows={7} />
    </>
  );
}

function HoldingsTable({ holdings, total, onSelectStock }) {
  if (holdings.length === 0) {
    return <EmptyState icon={Search} title="No holdings match" description="No reported holdings match this filter." />;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Company</TableHead>
          <TableHead numeric>
            <Hint id="price">Price</Hint>
          </TableHead>
          <TableHead numeric>
            <Hint id="reported_shares">Shares</Hint>
          </TableHead>
          <TableHead numeric>Value</TableHead>
          <TableHead>
            <Hint id="portfolio_weight">Weight</Hint>
          </TableHead>
          <TableHead numeric>
            <Hint id="shares_change">Change</Hint>
          </TableHead>
          <TableHead>
            <Hint id="filing_source">Filing</Hint>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {holdings.map((h, i) => {
          const weight = holdingWeight(h, total);
          const name = h.company_name || h.symbol;
          return (
            <TableRow key={h.holding_id || `${h.symbol}-${i}`}>
              <TableCell>
                <div className="flex min-w-0 items-center gap-2.5">
                  <StockLogo symbol={h.symbol} name={name} src={h.logo_url} size="xs" />
                  <div className="flex min-w-0 flex-col">
                    <SymbolLink symbol={h.symbol} onSelectStock={onSelectStock} className="w-fit text-[13px]" />
                    <span className="max-w-56 truncate text-xs text-muted-foreground" title={name}>
                      {name}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell numeric>{h.current_stock_price ? formatCurrency(h.current_stock_price) : '—'}</TableCell>
              <TableCell numeric>{h.shares ? formatLargeNumber(h.shares) : '—'}</TableCell>
              <TableCell numeric className="font-medium">
                {h.market_value ? formatLargeNumber(h.market_value) : '—'}
              </TableCell>
              <TableCell>
                <div className="flex w-36 items-center gap-2">
                  <Progress value={Math.min(weight, 100)} className="flex-1" />
                  <span className="w-11 text-right font-mono text-xs tabular-nums">{weight.toFixed(1)}%</span>
                </div>
              </TableCell>
              <TableCell numeric>
                {h.shares_change_pct != null ? (
                  <PriceChange value={Number(h.shares_change_pct)} size="sm" showArrow={false} />
                ) : (
                  '—'
                )}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{h.filing_date || h.source || 'SEC 13F / Form 4'}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function activityTone(type = '') {
  const t = type.toLowerCase();
  if (t.includes('purchase') || type.includes('P-')) return 'buy';
  if (t.includes('sale') || type.includes('S-')) return 'sell';
  return null;
}

function ActivityTable({ activities, onSelectStock }) {
  if (activities.length === 0) {
    return <EmptyState title="No recent activity" description="No insider transactions or 13F changes on record." />;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Date</TableHead>
          <TableHead>Transaction</TableHead>
          <TableHead>Symbol</TableHead>
          <TableHead numeric>Shares</TableHead>
          <TableHead numeric>Price</TableHead>
          <TableHead numeric>Value</TableHead>
          <TableHead>Filing</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {activities.map((a, i) => {
          const tone = activityTone(a.transaction_type || '');
          return (
            <TableRow key={a.activity_id || i}>
              <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">{a.transaction_date || '—'}</TableCell>
              <TableCell>
                <Badge variant={tone === 'buy' ? 'gain' : tone === 'sell' ? 'loss' : 'secondary'} className="capitalize">
                  {a.transaction_type || 'Activity'}
                </Badge>
              </TableCell>
              <TableCell>
                <SymbolLink symbol={a.symbol} onSelectStock={onSelectStock} className="text-[13px]" />
              </TableCell>
              <TableCell numeric>{a.shares ? formatLargeNumber(a.shares) : '—'}</TableCell>
              <TableCell numeric>{a.price ? formatCurrency(a.price) : '—'}</TableCell>
              <TableCell
                numeric
                className={cn('font-medium', tone === 'buy' && 'text-gain', tone === 'sell' && 'text-loss')}
              >
                {a.value ? formatLargeNumber(a.value) : '—'}
              </TableCell>
              <TableCell className="text-xs text-muted-foreground">{a.filing_type || 'Form 4'}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** Investor profile + holdings / activity. Pure view: all data and actions come from InvestorsHub. */
export default function InvestorDetail({ detailData, loading, totalCount, onBack, onSelectStock, onSync, isSyncing }) {
  const [tab, setTab] = useState('holdings');
  const [holdingsSearch, setHoldingsSearch] = useState('');

  const profile = useMemo(() => detailData?.profile || {}, [detailData]);
  const holdings = useMemo(() => detailData?.holdings || [], [detailData]);
  const activities = detailData?.recent_activity || [];

  const filteredHoldings = useMemo(() => {
    const q = holdingsSearch.toLowerCase().trim();
    if (!q) return holdings;
    return holdings.filter(
      (h) => (h.symbol || '').toLowerCase().includes(q) || (h.company_name || '').toLowerCase().includes(q)
    );
  }, [holdings, holdingsSearch]);

  // Weight denominator: reported total, else sum of the visible rows (same as before the redesign).
  const weightTotal = useMemo(
    () => profile.total_portfolio_value || filteredHoldings.reduce((sum, h) => sum + (h.market_value || 0), 0),
    [profile.total_portfolio_value, filteredHoldings]
  );

  const topHolding = useMemo(() => {
    const total = profile.total_portfolio_value || holdings.reduce((sum, h) => sum + (h.market_value || 0), 0);
    let best = null;
    for (const h of holdings) {
      const w = holdingWeight(h, total);
      if (!best || w > best.weight) best = { symbol: h.symbol, weight: w };
    }
    return best;
  }, [holdings, profile.total_portfolio_value]);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
          <ArrowLeft />
          Profiles
          {totalCount > 0 && <span className="font-mono text-xs text-muted-foreground tabular-nums">{totalCount}</span>}
        </Button>
        <Hint label="Refresh holdings from SEC EDGAR and Wikipedia">
          <Button variant="outline" size="sm" onClick={onSync} disabled={isSyncing}>
            <RefreshCw className={cn(isSyncing && 'animate-spin')} />
            {isSyncing ? 'Syncing…' : 'Sync filings'}
          </Button>
        </Hint>
      </div>

      {loading && !detailData ? (
        <DetailSkeleton />
      ) : (
        <>
          {/* Profile header */}
          <Card>
            <CardContent className="flex flex-col gap-4 pt-5">
              <div className="flex flex-wrap items-start gap-4">
                <InvestorAvatar photoUrl={profile.photo_url} name={profile.name} companySymbol={profile.company_symbol} size="xl" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">{profile.category || 'Executive'}</Badge>
                    {profile.investor_type && <Badge variant="secondary">{profile.investor_type}</Badge>}
                    {profile.cik && (
                      <Badge variant="secondary" className="font-mono">
                        <Hint id="cik">CIK</Hint> {profile.cik}
                      </Badge>
                    )}
                  </div>
                  <h1 className="text-xl font-semibold tracking-tight">{profile.name}</h1>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                    {profile.role && (
                      <span className="inline-flex items-center gap-1.5">
                        <Briefcase className="size-3.5" />
                        {profile.role}
                      </span>
                    )}
                    {profile.organization && (
                      <span className="inline-flex items-center gap-1.5">
                        <Building className="size-3.5" />
                        {profile.organization}
                      </span>
                    )}
                    {profile.company_symbol && (
                      <Hint label={`Open ${profile.company_symbol} chart`}>
                        <Button
                          variant="outline"
                          size="xs"
                          className="font-mono"
                          onClick={() => onSelectStock && onSelectStock(profile.company_symbol)}
                        >
                          {profile.company_symbol}
                          <ArrowUpRight />
                        </Button>
                      </Hint>
                    )}
                  </div>
                </div>
              </div>

              {profile.bio && (
                <div className="flex flex-col gap-1.5 border-t pt-4">
                  <p className="max-w-3xl text-[13px] leading-relaxed text-muted-foreground">{profile.bio}</p>
                  {profile.wikipedia_url && (
                    <Button variant="link" size="xs" asChild className="w-fit text-xs">
                      <a href={profile.wikipedia_url} target="_blank" rel="noopener noreferrer">
                        Wikipedia
                        <ExternalLink className="size-3" />
                      </a>
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Key numbers */}
          <Card>
            <CardContent className="pt-5">
              <MetricGrid cols={4}>
                <Metric
                  label="Portfolio value"
                  hint="investor_portfolio_value"
                  size="lg"
                  value={profile.total_portfolio_value ? formatLargeNumber(profile.total_portfolio_value) : '—'}
                  sub={profile.portfolio_date ? `Filed ${profile.portfolio_date}` : null}
                />
                <Metric
                  label="Net worth"
                  hint="net_worth"
                  size="lg"
                  value={profile.net_worth_estimate || '—'}
                  sub={profile.net_worth_estimate ? 'Forbes / Bloomberg' : null}
                />
                <Metric label="Holdings" hint="holdings_count" size="lg" value={holdings.length} />
                <Metric
                  label="Top holding"
                  hint="top_holding"
                  size="lg"
                  value={topHolding?.symbol || '—'}
                  sub={topHolding ? `${topHolding.weight.toFixed(1)}% of portfolio` : null}
                />
              </MetricGrid>
            </CardContent>
          </Card>

          {/* Holdings / activity */}
          <Card>
            <Tabs value={tab} onValueChange={setTab} className="gap-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <TabsList variant="pill">
                  <TabsTrigger value="holdings">
                    Holdings
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">{holdings.length}</span>
                  </TabsTrigger>
                  <TabsTrigger value="activity">
                    Activity
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">{activities.length}</span>
                  </TabsTrigger>
                </TabsList>
                {tab === 'holdings' && (
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      type="search"
                      placeholder="Filter holdings"
                      aria-label="Filter holdings"
                      value={holdingsSearch}
                      onChange={(e) => setHoldingsSearch(e.target.value)}
                      className="h-8 pl-8 text-[13px]"
                    />
                  </div>
                )}
              </div>
              <TabsContent value="holdings">
                <HoldingsTable holdings={filteredHoldings} total={weightTotal} onSelectStock={onSelectStock} />
              </TabsContent>
              <TabsContent value="activity">
                <ActivityTable activities={activities} onSelectStock={onSelectStock} />
              </TabsContent>
            </Tabs>
          </Card>
        </>
      )}
    </div>
  );
}
