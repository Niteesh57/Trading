import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Crown, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState, Hint, PageHeader, SkeletonCards } from '@/components/shared';
import { getDisplayLabel } from '@/lib/chartIntervals';
import { cn } from '@/lib/utils';
import { getPremiumStrategies } from '@/services/api';
import PremiumWorkspace from './PremiumWorkspace';

function StrategyCard({ s, premium, onOpen }) {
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
          From the course: {s.lessons.join(' · ')}
        </div>
      </CardContent>
      <CardFooter>
        {premium ? (
          <Button size="sm" onClick={() => onOpen(s.id)}>
            Open on chart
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
  const [openId, setOpenId] = useState(null);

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

  if (state.status === 'ok' && state.premium && openId) {
    return <PremiumWorkspace strategies={state.strategies} initialId={openId} onBack={() => setOpenId(null)} />;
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
          description="Smart money zones, volume profile levels and confluence from the Traders Helping Traders course. Each one can show its win ratio on any stock before you use it."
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {state.strategies.map((s) => (
              <StrategyCard key={s.id} s={s} premium={state.premium} onOpen={setOpenId} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
