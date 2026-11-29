import { useEffect, useMemo, useRef, useState } from 'react';
import { computeIndicator, getIndicatorDef } from '@/lib/indicators';
import { runStrategy } from '@/lib/strategies';
import { INDICATORS_REGISTRY } from '@/indicators/registry';
import { getIndicatorChartSeries } from '@/utils/indicatorsEngine';
import { sanitizeSeriesData } from '@/utils/candleTransformers';
import { CandleAggregator, liveModeFor } from '@/utils/candleAggregator';
import { describeDataSource, hasVolumeData, mergeLiveBar, mergeLiveBars, normalizeCandles } from '@/lib/chartData';
import { ticksSince } from '@/services/liveQuotes';
import { getRestrictions, paramsKey, resolveStrategy } from '@/lib/chartState';
import { isSecondsInterval } from '@/lib/timeframes';
import { colorIndexFor } from '@/components/chart/chartSeries';

const TAIL_FLUSH_MS = 1000;
const STRATEGY_FLUSH_MS = 3000;
const EMPTY = [];

const REGISTRY_BY_ID = new Map(INDICATORS_REGISTRY.map((ind) => [ind.id, ind]));
export const legacyMeta = (id) => REGISTRY_BY_ID.get(id) || null;

function computeLegacy(inst, candles) {
  const meta = legacyMeta(inst.id);
  if (!meta) throw new Error(`Indicator "${inst.id}" is not available`);
  const info = getIndicatorChartSeries(inst.id, candles);
  const plots = (info?.plots || [])
    .map((plot, i) => ({
      data: sanitizeSeriesData(plot.data),
      title: plot.title || meta.shortName,
      colorIdx: colorIndexFor(inst.id, i),
      lineWidth: plot.lineWidth,
      lineStyle: plot.lineStyle,
    }))
    .filter((plot) => plot.data.length > 0);
  return { legacy: { kind: meta.type === 'overlay' ? 'overlay' : 'pane', plots, name: meta.name, shortName: meta.shortName, description: meta.description } };
}

/**
 * Everything a chart needs to know about its data, derived from the loaded history plus live ticks:
 *  - candles: history + live bars (live bars flushed once a second so indicators are not recomputed per tick)
 *  - results: one record per indicator instance (library output arrays, or legacy plots), memoised per (instance, candles)
 *  - strategyResult: backtest on the candles (live bars flushed every 3 s)
 *  - restrictions: combined `supports` of what is applied
 * Per-tick candle updates go straight to the series through `onLiveBar` (no React render per tick).
 */
export function useChartSession({
  historyData,
  interval,
  latestTick,
  instances,
  strategy,
  adjustedSetting = true,
  liveEnabled = true,
  onLiveBar,
}) {
  const liveOnly = Boolean(historyData?.live_only_interval) || isSecondsInterval(interval);
  const effectiveInterval = liveOnly ? interval : historyData?.interval || interval;

  const historyCandles = useMemo(() => (liveOnly ? [] : normalizeCandles(historyData?.candles)), [historyData?.candles, liveOnly]);

  /* ── live bars ───────────────────────────────────────────────────── */
  // One token per (history, interval). Live bars are stored with the token they were built for, so bars from a
  // previous symbol/range/interval can never be merged into the current candles, even for one render.
  const ctxRef = useRef(null);
  const liveRef = useRef({ history: null, interval: null, agg: null, tail: [] });
  const processedTickRef = useRef(null);
  const seqRef = useRef({ symbol: null, seq: 0 });
  const timersRef = useRef({ tail: null, strategy: null });
  const onLiveBarRef = useRef(onLiveBar);
  const [tailState, setTailState] = useState({ history: null, interval: null, bars: EMPTY });
  const [strategyTailState, setStrategyTailState] = useState({ history: null, interval: null, bars: EMPTY });

  useEffect(() => {
    onLiveBarRef.current = onLiveBar;
    ctxRef.current = { historyCandles, effectiveInterval, liveOnly };
  });

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      clearTimeout(timers.tail);
      clearTimeout(timers.strategy);
      timers.tail = null;
      timers.strategy = null;
    };
  }, []);

  useEffect(() => {
    if (!latestTick || !liveEnabled) return;
    if (latestTick.type && latestTick.type !== 'tick') return;
    // Each tick object is applied once: a history/interval change must not replay the previous tick.
    if (processedTickRef.current === latestTick) return;
    processedTickRef.current = latestTick;
    const ctx = ctxRef.current;
    if (!ctx) return;

    let live = liveRef.current;
    if (live.history !== ctx.historyCandles || live.interval !== ctx.effectiveInterval) {
      const last = ctx.historyCandles[ctx.historyCandles.length - 1];
      const agg = new CandleAggregator(ctx.effectiveInterval);
      if (!ctx.liveOnly) {
        if (!last) return; // history not loaded yet
        // Intraday intervals need numeric times; date strings only exist for daily and longer bars.
        if (liveModeFor(ctx.effectiveInterval) === 'bucket' && typeof last.time !== 'number') return;
        agg.seed(last);
      }
      live = liveRef.current = { history: ctx.historyCandles, interval: ctx.effectiveInterval, agg, tail: [] };
    }

    // React may have skipped ticks that arrived within one frame: replay them in order (see liveQuotes.ticksSince).
    let batch = [latestTick];
    if (Number.isFinite(latestTick.seq) && latestTick.symbol) {
      const sameSymbol = seqRef.current.symbol === latestTick.symbol;
      const after = sameSymbol ? seqRef.current.seq : latestTick.seq - 1;
      const missed = ticksSince(latestTick.symbol, after);
      if (missed.length > 1 && missed[missed.length - 1] === latestTick) batch = missed;
      seqRef.current = { symbol: latestTick.symbol, seq: latestTick.seq };
    }

    let changed = false;
    for (const tick of batch) {
      const res = live.agg.addTick(tick);
      if (!res) continue;
      const merged = mergeLiveBar(ctx.historyCandles, live.tail, res.bar);
      if (!merged.accepted) continue;
      live.tail = merged.tail;
      changed = true;
      onLiveBarRef.current?.(res.bar);
    }
    if (!changed) return;

    const timers = timersRef.current;
    if (!timers.tail) {
      timers.tail = setTimeout(() => {
        timers.tail = null;
        const { history, interval: iv, tail: bars } = liveRef.current;
        setTailState({ history, interval: iv, bars });
      }, TAIL_FLUSH_MS);
    }
    if (!timers.strategy) {
      timers.strategy = setTimeout(() => {
        timers.strategy = null;
        const { history, interval: iv, tail: bars } = liveRef.current;
        setStrategyTailState({ history, interval: iv, bars });
      }, STRATEGY_FLUSH_MS);
    }
  }, [latestTick, liveEnabled]);

  const tail = tailState.history === historyCandles && tailState.interval === effectiveInterval ? tailState.bars : EMPTY;
  const strategyTail =
    strategyTailState.history === historyCandles && strategyTailState.interval === effectiveInterval ? strategyTailState.bars : EMPTY;
  const candles = useMemo(() => mergeLiveBars(historyCandles, tail), [historyCandles, tail]);
  const strategyCandles = useMemo(() => mergeLiveBars(historyCandles, strategyTail), [historyCandles, strategyTail]);

  // Volume toggle availability: history volume, or (seconds mode) volume seen on live ticks.
  const volumeAvailable = hasVolumeData(liveOnly ? candles : historyCandles);
  const volumeReason = volumeAvailable ? null : liveOnly ? 'Waiting for live ticks with volume' : 'No volume data for this symbol / interval';

  /* ── indicators ──────────────────────────────────────────────────── */
  const cacheRef = useRef(new Map());
  const results = useMemo(() => {
    const cache = cacheRef.current;
    const live = new Set(instances.map((i) => i.uid));
    for (const uid of cache.keys()) if (!live.has(uid)) cache.delete(uid);
    const variants = new Map();
    return instances.map((inst) => {
      const variant = variants.get(inst.id) || 0;
      variants.set(inst.id, variant + 1);
      const def = getIndicatorDef(inst.id);
      const base = { inst, def, variant, error: null, outputs: null, legacy: null, source: null };
      if (inst.visible === false) return { ...base, visible: false };
      const key = `${paramsKey(inst.id, inst.params)}|${effectiveInterval}`;
      const hit = cache.get(inst.uid);
      if (hit && hit.candles === candles && hit.key === key) return { ...base, ...hit.value };
      let value;
      try {
        if (!candles.length) value = { source: {}, outputs: {} };
        else if (def) value = { source: {}, outputs: computeIndicator(inst.id, candles, inst.params, { interval: effectiveInterval }).outputs };
        else value = { source: {}, ...computeLegacy(inst, candles) };
      } catch (e) {
        value = { source: {}, error: e?.message || 'Could not compute' };
      }
      cache.set(inst.uid, { candles, key, value });
      return { ...base, ...value };
    });
  }, [instances, candles, effectiveInterval]);

  /* ── strategy ────────────────────────────────────────────────────── */
  const strategyDef = useMemo(() => resolveStrategy(strategy), [strategy]);
  const strategyResult = useMemo(() => {
    if (!strategyDef) return null;
    if (!strategyDef.entry || !strategyDef.exit) return { noRules: true };
    if (!strategyCandles.length) return null;
    try {
      return runStrategy(strategyDef, strategyCandles, {}, { interval: effectiveInterval, inspectSignals: true });
    } catch (e) {
      return { error: e?.message || 'Backtest failed' };
    }
  }, [strategyDef, strategyCandles, effectiveInterval]);

  const restrictions = useMemo(() => getRestrictions(instances, strategy), [instances, strategy]);

  const dataSource = useMemo(
    () =>
      describeDataSource({
        adjusted: historyData?.adjusted ?? adjustedSetting,
        requestedInterval: liveOnly ? interval : historyData?.requested_interval || interval,
        interval: liveOnly ? interval : historyData?.interval,
        liveOnly,
        isStale: historyData?.is_stale,
      }),
    [historyData, adjustedSetting, interval, liveOnly]
  );

  return {
    liveOnly,
    volumeAvailable,
    volumeReason,
    effectiveInterval,
    historyCandles,
    candles,
    results,
    strategyDef,
    strategyResult,
    restrictions,
    dataSource,
  };
}
