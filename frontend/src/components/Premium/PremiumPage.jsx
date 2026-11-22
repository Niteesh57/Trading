import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Crown, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState, Hint, PageHeader, SkeletonCards, ViewFallback } from '@/components/shared';
import { getDisplayLabel } from '@/lib/chartIntervals';
import { cn } from '@/lib/utils';
import { getPremiumStrategies } from '@/services/api';
import { Tooltip, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { fmtPct, fmtR } from './premiumFormat';
const PremiumWorkspace = lazy(() => import('./PremiumWorkspace'));
const RelativeStrengthWorkspace = lazy(() => import('./RelativeStrengthWorkspace'));

function StrategyCard({ s, premium, onOpen }) {
  return (
    <Card className={cn('flex min-w-0 flex-col transition-colors hover:border-foreground/20', !premium && 'border-dashed')}>
      <CardHeader>
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="flex items-center gap-2 leading-snug">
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
        {s.lessons.length > 0 && <div className="text-[11px] text-muted-foreground">
          From the course: {s.lessons.join(' · ')}
        </div>}
        {premium && (
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium">Positive historical matches</span>
            <div className="flex flex-wrap gap-1.5">
              {s.fits?.map((fit) => (
                <Tooltip key={`${fit.symbol}-${fit.interval}`}>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="sm" className="font-mono" onClick={() => onOpen({ id: s.id, fit })}>
                      {fit.symbol} · {getDisplayLabel(fit.interval)}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{fit.start} to {fit.end} · {fit.trades} completed {fit.unit === 'r' ? 'trades' : 'selections'}</p>
                    <p>Average after costs {fit.unit === 'r' ? fmtR(fit.mean) : fmtPct(fit.mean * 100, 2)}</p>
                    {fit.excess != null && <p>{(fit.excess * 100).toFixed(2)} points above the matched basket</p>}
                    <p>{s.research_chart ? 'Monthly ranking · Six-month hold' : 'Daily study using strategy defaults'}</p>
                  </TooltipContent>
                </Tooltip>
              ))}
              {!s.fits?.length && <span className="text-xs text-muted-foreground">No symbol met the study criteria.</span>}
            </div>
          </div>
        )}
      </CardContent>
      <CardFooter>
        {premium ? (
          <Button size="sm" onClick={() => onOpen({ id: s.id, fit: s.fits?.[0] })}>
            {s.research_chart ? 'Open research chart' : 'Open on chart'}
          </Button>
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
export default function PremiumPage({ onBack }) {
  const [state, setState] = useState({ status: 'loading' });
  const [selection, setSelection] = useState(null);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const data = await getPremiumStrategies();
      setState({ status: 'ok', premium: Boolean(data.premium), strategies: data.strategies || [], study: data.fit_study });
    } catch (err) {
      setState({ status: 'error', message: err?.message || 'Could not load premium strategies.' });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (state.status === 'ok' && state.premium && selection) {
    const strategy = state.strategies.find((s) => s.id === selection.id);
    const onClose = () => setSelection(null);
    return (
      <Suspense fallback={<ViewFallback />}>
        {strategy.research_chart
          ? <RelativeStrengthWorkspace strategy={strategy} symbol={selection.fit.symbol} onBack={onClose} />
          : <PremiumWorkspace strategies={state.strategies.filter((s) => !s.research_chart)} initialId={selection.id} initialFit={selection.fit} onBack={onClose} />}
      </Suspense>
    );
  }

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1800px] flex-col gap-6 p-3 sm:p-4 md:p-6">
      <div className="flex flex-col gap-3">
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 w-fit">
            <ArrowLeft /> Back
          </Button>
        )}
        <PageHeader
          title="Premium strategies"
          description="Explore rule-based smart money zones, estimated volume profiles and confluence. Review each symbol’s indicators, entry rules and simulated results before evaluating a strategy."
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

      {state.status === 'loading' && <div role="status" aria-label="Loading premium strategies" aria-busy="true"><SkeletonCards count={3} className="grid-cols-1 md:grid-cols-2 xl:grid-cols-3 [&>div]:h-64" /></div>}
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
          {state.study && (
            <p className="text-xs text-muted-foreground">
              Daily study from {state.study.start} · At least {state.study.minimum_trades} completed observations and positive results in both chronological halves.
              Relative strength also had to beat the matched basket in both halves.
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {state.strategies.map((s) => (
              <StrategyCard key={s.id} s={s} premium={state.premium} onOpen={setSelection} />
            ))}
          </div>
          {state.strategies.length === 0 && <Card><EmptyState title="No strategies available" description="The strategy catalogue is temporarily empty. Please try again." action={<Button variant="outline" size="sm" onClick={load}>Try again</Button>} /></Card>}
        </>
      )}
    </div>
  );
}
