import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Label, Spinner } from '@/components/ui/misc';
import { Hint } from '@/components/shared';
import StrategyReport from '@/components/chart/StrategyReport';
import { getTickerHistory } from '@/services/api';
import { runStrategy, validateStrategy } from '@/lib/strategies';
import { backtestRequestFor, intervalLabel, periodLabel } from './builderModel';

/**
 * Backtest preview: loads candles for a symbol, runs the strategy on them and shows the report.
 * The data range comes from backtestRequestFor(): the strategy's own timeframe, or a daily range
 * (an intraday range for intraday-only strategies).
 */
export default function BacktestDialog({ open, onOpenChange, strategy, defaultSymbol = 'AAPL', autoRun = false }) {
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [status, setStatus] = useState('idle'); // idle | loading | done | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const abortRef = useRef(null);

  const request = useMemo(() => (strategy ? backtestRequestFor(strategy) : null), [strategy]);

  const run = useCallback(
    async (sym) => {
      const ticker = String(sym || '').trim().toUpperCase();
      if (!strategy || !request) return;
      if (!/^[A-Z0-9.^=-]{1,12}$/.test(ticker)) {
        setStatus('error');
        setError('Enter a ticker symbol, for example AAPL.');
        return;
      }
      const check = validateStrategy(strategy);
      if (!check.ok) {
        setStatus('error');
        setError(`The strategy is not valid: ${check.errors[0]}`);
        return;
      }
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus('loading');
      setError('');
      try {
        const data = await getTickerHistory(ticker, request.period, request.interval, controller.signal, true);
        if (controller.signal.aborted) return;
        const candles = data?.candles || [];
        if (!candles.length) throw new Error(`No ${intervalLabel(request.interval)} candles were returned for ${ticker}.`);
        const interval = data?.interval || request.interval;
        const res = runStrategy(strategy, candles, {}, { interval });
        setResult(res);
        setInfo(`${ticker} · ${candles.length} × ${intervalLabel(interval)} candles over ${periodLabel(request.period)} (split/dividend adjusted)`);
        setStatus('done');
      } catch (err) {
        if (controller.signal.aborted || err?.name === 'AbortError') return;
        setStatus('error');
        setResult(null);
        setError(err?.message || 'Could not load candles.');
      }
    },
    [strategy, request]
  );

  // Reset and optionally start when the dialog opens for a (new) strategy.
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    setResult(null);
    setError('');
    setInfo('');
    setStatus('idle');
    setSymbol(defaultSymbol);
    if (autoRun) run(defaultSymbol);
    return () => abortRef.current?.abort();
    // run when the dialog opens or the strategy object changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, strategy]);

  const onSubmit = (e) => {
    e.preventDefault();
    run(symbol);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Backtest preview{strategy?.name ? `: ${strategy.name}` : ''}</DialogTitle>
          <DialogDescription>
            {request ? `Runs the rules on ${intervalLabel(request.interval)} candles over ${periodLabel(request.period)}.` : 'Runs the rules on historical candles.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="backtest-symbol">
              <Hint id="sb_backtest_symbol">Symbol</Hint>
            </Label>
            <Input
              id="backtest-symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              className="h-8 w-32 font-mono uppercase"
              maxLength={12}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <Button type="submit" size="sm" disabled={status === 'loading'}>
            {status === 'loading' ? <Spinner /> : <Play />} Run backtest
          </Button>
          {info && <span className="pb-1.5 text-[12px] text-muted-foreground">{info}</span>}
        </form>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {status === 'error' && <p className="text-[13px] text-loss">{error}</p>}
          {status === 'idle' && <p className="text-[13px] text-muted-foreground">Choose a symbol and run the backtest.</p>}
          {status === 'loading' && <p className="text-[13px] text-muted-foreground">Loading candles…</p>}
          {status === 'done' && result && <StrategyReport strategyDef={strategy} result={result} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
