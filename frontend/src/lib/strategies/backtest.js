/**
 * Long-only backtester. A rule evaluated on the close of bar i fills at the OPEN of bar i+1.
 * Everything is derived from the candles passed in.
 */
import { combineSupports, isIntervalAllowed } from '../timeframes.js';
import { describeRule, evaluate, resolveLib, signalConditions, validateStrategy } from './rules.js';

export const FALLBACK_DEFAULTS = { initialCapital: 10000, positionPct: 100, feePct: 0.05, slippagePct: 0.05 };
const MIN_TRADES_WARNING = 10;

/** Merges the strategy's own `supports` with those of its indicators. Returns the combined restriction or null. */
export function strategySupports(strategy, ctx = {}) {
  const lib = resolveLib(ctx);
  const items = [{ id: strategy?.id || 'strategy', name: strategy?.name, supports: strategy?.supports || null }];
  for (const inst of strategy?.indicators || []) {
    const def = lib.getIndicatorDef(inst.id);
    if (def) items.push({ id: def.id, name: def.shortName || def.name, supports: def.supports || null });
  }
  return combineSupports(items);
}

/** Computes every indicator instance of the strategy: { series: { alias: { outputKey: (number|null)[] } } }. */
export function resolveStrategySeries(strategy, candles, ctx = {}) {
  const lib = resolveLib(ctx);
  const series = {};
  for (const inst of strategy.indicators || []) {
    const params = { ...(lib.defaultParams(inst.id) || {}), ...(inst.params || {}) };
    const result = lib.compute(inst.id, candles, params, ctx);
    const outputs = result?.outputs || {};
    for (const [key, arr] of Object.entries(outputs)) {
      if (arr.length !== candles.length) throw new Error(`${inst.id}.${key} has ${arr.length} values for ${candles.length} candles`);
    }
    series[inst.alias] = outputs;
  }
  return { series };
}

function emptyStats(candles) {
  const n = candles.length;
  return {
    trades: 0, winRate: null, profitFactor: null, netProfit: 0, netProfitPct: 0, maxDrawdownPct: 0,
    avgTradePct: null, bestTradePct: null, worstTradePct: null, exposurePct: 0,
    buyHoldPct: n >= 2 && candles[0].close > 0 ? (candles[n - 1].close / candles[0].close - 1) * 100 : null,
    startTime: n ? candles[0].time : null, endTime: n ? candles[n - 1].time : null, bars: n,
  };
}

function emptyResult(strategy, candles, assumptions, warnings) {
  return {
    signals: [], trades: [],
    equity: candles.map((c) => ({ time: c.time, value: assumptions.initialCapital })),
    stats: emptyStats(candles), assumptions, warnings,
  };
}

function computeStats(candles, trades, equity, barsInMarket, initialCapital) {
  const n = candles.length;
  const final = equity[n - 1].value;
  let peak = initialCapital;
  let maxDd = 0;
  for (const e of equity) {
    if (e.value > peak) peak = e.value;
    const dd = peak > 0 ? ((peak - e.value) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }
  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl < 0);
  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = -losses.reduce((s, t) => s + t.pnl, 0);
  const pcts = trades.map((t) => t.pnlPct);
  return {
    trades: trades.length,
    winRate: trades.length ? (wins.length / trades.length) * 100 : null,
    profitFactor: trades.length && grossLoss > 0 ? grossProfit / grossLoss : null,
    netProfit: final - initialCapital,
    netProfitPct: ((final - initialCapital) / initialCapital) * 100,
    maxDrawdownPct: maxDd,
    avgTradePct: pcts.length ? pcts.reduce((s, v) => s + v, 0) / pcts.length : null,
    bestTradePct: pcts.length ? Math.max(...pcts) : null,
    worstTradePct: pcts.length ? Math.min(...pcts) : null,
    exposurePct: (barsInMarket / n) * 100,
    buyHoldPct: candles[0].close > 0 ? (candles[n - 1].close / candles[0].close - 1) * 100 : null,
    startTime: candles[0].time,
    endTime: candles[n - 1].time,
    bars: n,
  };
}

/**
 * @param {object} strategy StrategyDef
 * @param {Array} candles
 * @param {object} options { initialCapital, positionPct, feePct, slippagePct, stop } overrides of strategy.defaults
 * @param {object} ctx { interval, compute?, getIndicatorDef?, ... }
 */
export function runStrategy(strategy, candles, options = {}, ctx = {}) {
  const defaults = { ...FALLBACK_DEFAULTS, ...(strategy?.defaults || {}) };
  const cfg = { ...defaults };
  for (const key of Object.keys(FALLBACK_DEFAULTS)) if (options[key] !== undefined) cfg[key] = options[key];
  const assumptions = {
    fillModel: 'next-bar-open',
    feePct: cfg.feePct, slippagePct: cfg.slippagePct,
    initialCapital: cfg.initialCapital, positionPct: cfg.positionPct,
    longOnly: true, openTradeValuation: 'last close, no exit costs',
  };
  const warnings = [];
  const n = Array.isArray(candles) ? candles.length : 0;

  if (!strategy || strategy.signalsAvailable === false || !strategy.entry || !strategy.exit) {
    warnings.push('This preset has no entry/exit rules');
    return emptyResult(strategy, candles || [], assumptions, warnings);
  }
  if (n < 2) {
    warnings.push(`Only ${n} candle${n === 1 ? '' : 's'}: at least 2 are needed to run a backtest`);
    return emptyResult(strategy, candles || [], assumptions, warnings);
  }
  const check = validateStrategy(strategy, ctx);
  if (!check.ok) return emptyResult(strategy, candles, assumptions, check.errors.map((e) => `Invalid strategy: ${e}`));

  const lib = resolveLib(ctx);
  const stop = options.stop === undefined ? strategy.stop : options.stop;
  if (stop) assumptions.stop = { ...stop };

  const { series } = resolveStrategySeries(strategy, candles, ctx);
  const env = { candles, series };

  /* ---- data-quality warnings */
  for (const inst of strategy.indicators || []) {
    const need = lib.warmupBars(inst.id, { ...(lib.defaultParams(inst.id) || {}), ...(inst.params || {}) });
    if (need >= n) warnings.push(`Not enough bars for ${inst.alias} (${inst.id}): needs more than ${need}, have ${n}`);
    const def = lib.getIndicatorDef(inst.id);
    if (def?.requiresVolume && !candles.some((c) => c.volume > 0)) warnings.push(`${inst.id} needs volume but the candles have none`);
  }
  const sup = strategySupports(strategy, ctx);
  if (sup?.minBars && n < sup.minBars) warnings.push(`This strategy needs at least ${sup.minBars} bars, have ${n}`);
  if (sup?.intervals && ctx.interval && !isIntervalAllowed(sup, ctx.interval)) {
    warnings.push(`Interval ${ctx.interval} is not supported by this strategy`);
  }

  /* ---- rule texts and ATR stop source */
  const entryText = describeRule(strategy.entry, strategy, ctx);
  const exitText = describeRule(strategy.exit, strategy, ctx);
  const atrInst = stop?.type === 'atr' ? strategy.indicators.find((i) => i.id === 'atr') : null;
  const atrSeries = atrInst ? series[atrInst.alias]?.value || Object.values(series[atrInst.alias] || {})[0] : null;
  let atrStopMissing = false;

  const fee = cfg.feePct / 100;
  const slip = cfg.slippagePct / 100;
  let cash = cfg.initialCapital;
  let pos = null; // { qty, entryIndex, entryPrice, cost, stopPrice }
  let pending = null; // { type, signalIndex, signal }
  let barsInMarket = 0;
  const signals = [];
  const trades = [];
  const equity = new Array(n);

  const closeTrade = (i, rawPrice, reason, isStop) => {
    const price = rawPrice * (1 - slip);
    const proceeds = pos.qty * price * (1 - fee);
    cash += proceeds;
    const pnl = proceeds - pos.cost;
    trades.push({
      id: trades.length + 1,
      entryIndex: pos.entryIndex, entryTime: candles[pos.entryIndex].time, entryPrice: pos.entryPrice,
      exitIndex: i, exitTime: candles[i].time, exitPrice: price,
      pnl, pnlPct: (pnl / pos.cost) * 100, bars: i - pos.entryIndex, open: false, exitReason: reason,
    });
    if (isStop) signals.push({ index: i, time: candles[i].time, type: 'exit', price, reason, fillIndex: i, fillPrice: price });
    pos = null;
  };

  for (let i = 0; i < n; i++) {
    const bar = candles[i];

    /* 1. fill the order created at the previous close */
    if (pending) {
      const { type, signal } = pending;
      pending = null;
      signal.fillIndex = i;
      if (type === 'entry' && !pos) {
        const fillPrice = bar.open * (1 + slip);
        const alloc = cash * (cfg.positionPct / 100);
        const qty = alloc / (fillPrice * (1 + fee));
        const cost = qty * fillPrice * (1 + fee);
        cash -= cost;
        pos = { qty, entryIndex: i, entryPrice: fillPrice, cost, stopPrice: null };
        signal.fillPrice = fillPrice;
        if (stop?.type === 'pct') pos.stopPrice = fillPrice * (1 - stop.value / 100);
        else if (stop?.type === 'atr') {
          const a = atrSeries?.[signal.index];
          if (Number.isFinite(a)) pos.stopPrice = fillPrice - stop.value * a;
          else atrStopMissing = true;
        }
      } else if (type === 'exit' && pos) {
        const fillPrice = bar.open * (1 - slip);
        signal.fillPrice = fillPrice;
        closeTrade(i, bar.open, signal.reason, false);
      }
    }

    /* 2. protective stop, checked against this bar's range (gap-down fills at the open) */
    if (pos && pos.stopPrice !== null && bar.low <= pos.stopPrice) {
      const label = stop.type === 'pct' ? `Stop loss (${stop.value}%)` : `Stop loss (${stop.value} × ATR)`;
      closeTrade(i, Math.min(pos.stopPrice, bar.open), label, true);
    }

    /* 3. mark to market at the close */
    if (pos) barsInMarket++;
    equity[i] = { time: bar.time, value: cash + (pos ? pos.qty * bar.close : 0) };

    /* 4. evaluate rules on this close; the order fills on the next open */
    if (!pos && evaluate(strategy.entry, env, i)) {
      const signal = { index: i, time: bar.time, type: 'entry', price: bar.close, reason: entryText, fillIndex: null, fillPrice: null };
      signals.push(signal);
      pending = { type: 'entry', signal };
    } else if (pos && evaluate(strategy.exit, env, i)) {
      const signal = { index: i, time: bar.time, type: 'exit', price: bar.close, reason: exitText, fillIndex: null, fillPrice: null };
      signals.push(signal);
      pending = { type: 'exit', signal };
    }
  }

  if (pos) {
    const last = candles[n - 1];
    const value = pos.qty * last.close;
    const pnl = value - pos.cost;
    trades.push({
      id: trades.length + 1,
      entryIndex: pos.entryIndex, entryTime: candles[pos.entryIndex].time, entryPrice: pos.entryPrice,
      exitIndex: n - 1, exitTime: last.time, exitPrice: last.close,
      pnl, pnlPct: (pnl / pos.cost) * 100, bars: n - 1 - pos.entryIndex, open: true,
      exitReason: 'Still open: valued at the last close',
    });
  }

  const stats = computeStats(candles, trades, equity, barsInMarket, cfg.initialCapital);
  if (atrStopMissing) warnings.push('ATR stop skipped on some trades: ATR was not available yet');
  if (signals.length && signals[signals.length - 1].fillIndex === null) {
    warnings.push('The latest signal fires on the last bar and has not been filled yet');
  }
  if (stats.trades === 0) warnings.push('No trades were generated on this data');
  else if (stats.trades < MIN_TRADES_WARNING) warnings.push(`Only ${stats.trades} trade${stats.trades === 1 ? '' : 's'}: not statistically meaningful`);

  const result = { signals, trades, equity, stats, assumptions, warnings };
  if (ctx.inspectSignals) {
    result.readSignalConditions = signal => signal.fillIndex === signal.index ? [] :
      signalConditions(signal.type === 'entry' ? strategy.entry : strategy.exit, strategy, env, signal.index, ctx);
  }
  return result;
}
