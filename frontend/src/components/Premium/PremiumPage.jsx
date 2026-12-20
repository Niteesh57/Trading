import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Crown, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, Hint, PageHeader, SkeletonCards } from '@/components/shared';
import { getDisplayLabel } from '@/lib/chartIntervals';
import { cn } from '@/lib/utils';
import { getPremiumRankings, getPremiumStrategies } from '@/services/api';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import PremiumWorkspace from './PremiumWorkspace';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import RankedStocks, { formatRankingPercent } from './RankedStocks';

function StrategyCard({ s, premium, onOpen, onPreview, result }) {
  return (
    <Card className={cn('flex flex-col', !premium && 'border-dashed')}>
      <CardHeader>
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="flex items-center gap-2">
            {s.name}
            {!premium && <Lock className="size-3.5 text-muted-foreground" />}
          </CardTitle>
          <CardDescription>{s.summary}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Hint id="premium_plan" asChild>
            <Badge variant="info">
              <Crown /> Premium
            </Badge>
          </Hint>
          {s.needs_volume && (
            <Hint id="premium_needs_volume" asChild>
              <Badge variant="outline">Needs volume data</Badge>
            </Hint>
          )}
          {s.timeframes
            .filter((t) => t.supported)
            .map((t) => (
              <Hint key={t.id} label={t.note || `${getDisplayLabel(t.id)} candles`} asChild>
                <Badge variant="outline" className="font-mono">
                  {getDisplayLabel(t.id)}
                </Badge>
              </Hint>
            ))}
        </div>
        <div className="text-[11px] text-muted-foreground">
          {s.origin === 'research' ? 'Based on' : 'From the course'}: {s.lessons.join(' · ')}
        </div>
      </CardContent>
      <CardFooter>
        {premium ? (
          <Tooltip onOpenChange={(open) => { if (open) onPreview(s.id); }}>
            <TooltipTrigger asChild>
              <Button size="sm" onClick={() => onOpen(s.id)}>Stock rankings</Button>
            </TooltipTrigger>
            <TooltipContent>
              <p className="font-semibold">Daily backtest · Top matches</p>
              {result?.data?.rows.length ? (
                <ul>
                  {result.data.rows.slice(0, 5).map((row) => (
                    <li key={row.symbol}>{row.symbol} · {row.score != null ? `momentum score ${row.score.toFixed(2)}` : `${formatRankingPercent(row.net_return_pct)} net return · ${row.trade_count} trades`}</li>
                  ))}
                </ul>
              ) : <p>{result?.error ? 'Rankings unavailable' : result?.data ? 'No qualifying results published' : 'Loading rankings…'}</p>}
            </TooltipContent>
          </Tooltip>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" disabled>
              <Lock /> Locked
            </Button>
            <span className="text-[11px] text-muted-foreground">Premium plan required</span>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}

/** Premium strategies: the catalogue (locked for free users) and, for premium users, the analysis workspace. */
export default function PremiumPage({ onBack, initialSelection }) {
  const [state, setState] = useState({ status: 'loading' });
  const [openId, setOpenId] = useState(initialSelection?.id || null);
  const [openedStock, setOpenedStock] = useState(initialSelection || null);
  const [rankings, setRankings] = useState({});
  const requestedRankings = useRef(new Set());

  const loadRankings = useCallback((id, retry = false) => {
    if (!retry && requestedRankings.current.has(id)) return;
    requestedRankings.current.add(id);
    setRankings((current) => ({ ...current, [id]: {} }));
    getPremiumRankings(id)
      .then((data) => setRankings((current) => ({ ...current, [id]: { data } })))
      .catch((err) => setRankings((current) => ({ ...current, [id]: { error: err.message || 'Could not load rankings.' } })));
  }, []);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const data = await getPremiumStrategies();
      setState({ status: 'ok', premium: Boolean(data.premium), strategies: data.strategies || [] });
    } catch (err) {
      setState({ status: 'error', message: err?.message || 'Could not load premium strategies.' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const catalog = state.strategies || [];
  useAssistantSurface('premium.catalog', openId ? {} : {
    controls: state.premium ? { rankings: field('', catalog.map(s => s.name), name => {
      const strategy = catalog.find(s => s.name === name);
      loadRankings(strategy.id);
      setOpenId(strategy.id);
    }) } : {},
    read: () => state.status === 'ok' ? 'Premium strategy catalog: ' + catalog.map(s => s.name).join(', ') +
      (state.premium ? '.' : '. A premium plan is required to run these strategies.') : 'The premium catalog is currently unavailable.',
  });

  if (state.status === 'ok' && state.premium && openId) {
    const strategy = state.strategies.find((item) => item.id === openId);
    if (openedStock) {
      return <PremiumWorkspace strategies={state.strategies} initialId={openId}
        initialSymbol={openedStock.symbol} initialInterval={openedStock.interval} initialPeriod={openedStock.period}
        onBack={() => { setOpenedStock(null); loadRankings(openId); }} />;
    }
    return <RankedStocks key={openId} strategy={strategy} result={rankings[openId]}
      onBack={() => setOpenId(null)} onRetry={() => loadRankings(openId, true)}
      onOpenSymbol={(symbol, interval) => setOpenedStock({ symbol, interval })} />;
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-3">
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 w-fit">
            <ArrowLeft /> Back
          </Button>
        )}
        <PageHeader
          title="Premium strategies"
          description="Open Smart Money Zone or Volume Profile rankings, then choose a stock to view its chart."
          actions={
            state.status === 'ok' ? (
              <Hint id="premium_plan" asChild>
                <Badge variant={state.premium ? 'gain' : 'secondary'}>
                  <Crown /> {state.premium ? 'Premium plan' : 'Free plan'}
                </Badge>
              </Hint>
            ) : null
          }
        />
      </div>

      {state.status === 'loading' && <SkeletonCards count={3} className="md:grid-cols-2 xl:grid-cols-3" />}
      {state.status === 'error' && (
        <Card>
          <ErrorState description={state.message} onRetry={load} />
        </Card>
      )}
      {state.status === 'ok' && (
        <>
          {!state.premium && (
            <Card>
              <CardContent className="flex flex-col gap-1 py-4">
                <span className="text-[13px] font-semibold">These strategies are part of the premium plan</span>
                <span className="text-xs text-muted-foreground">Ask an administrator to upgrade your account. The change applies the next time you open this page.</span>
              </CardContent>
            </Card>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.strategies.map((s) => (
              <StrategyCard key={s.id} s={s} premium={state.premium} result={rankings[s.id]} onPreview={loadRankings}
                onOpen={(id) => { loadRankings(id); setOpenId(id); }} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
