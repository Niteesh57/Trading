import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorState, PageHeader, ViewFallback } from '@/components/shared';
import { getPremiumRelativeStrength } from '@/services/api';
import PremiumChart from './PremiumChart';
import { fmtPct } from './premiumFormat';

export default function RelativeStrengthWorkspace({ strategy, symbol, onBack }) {
  const [response, setResponse] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    getPremiumRelativeStrength(symbol).then(
      (data) => { if (active) setResponse({ data }); },
      (error) => { if (active) setResponse({ error }); },
    );
    return () => { active = false; };
  }, [symbol, attempt]);

  const data = response?.data;
  const dates = new Map(data?.candles.map((bar) => [new Date(bar.time * 1000).toISOString().slice(0, 10), bar]));
  const markers = data?.trades.flatMap((trade) => {
    const entry = dates.get(trade.entry);
    const exit = dates.get(trade.exit);
    return entry && exit ? [{
      side: 'long', entry: { t: entry.time }, entry_px: entry.open,
      exits: [{ t: exit.time, px: exit.open, reason: '6-month exit' }],
    }] : [];
  });

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <Button variant="ghost" className="w-fit" onClick={onBack}>Back to Premium strategies</Button>
      <PageHeader title={`${symbol} · ${strategy.name}`} description="Daily candles · Monthly ranking · Six-month hold" />
      {response?.error && <ErrorState description={response.error.message} onRetry={() => { setResponse(null); setAttempt(attempt + 1); }} />}
      {!response && <ViewFallback />}
      {data && <>
        <p className="text-sm text-muted-foreground">
          {data.evidence.trades} completed selections since {data.evidence.start}. Average after costs {fmtPct(data.evidence.mean * 100, 2)}.
          Average excess over the matched basket {(data.evidence.excess * 100).toFixed(2)} points.
        </p>
        <PremiumChart data={{ candles: data.candles, trades: markers, window: { last: data.candles.length - 1 } }} />
        <ul className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {[...data.trades].reverse().map((trade) => (
            <li key={trade.signal} className="rounded-lg border p-3">
              {trade.entry} to {trade.exit} · Rank {trade.rank} · {fmtPct(trade.net * 100, 2)} after costs
            </li>
          ))}
        </ul>
      </>}
    </div>
  );
}
