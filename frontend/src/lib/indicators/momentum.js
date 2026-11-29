import { sma, ema, rma, highest, lowest, nulls, trueRange } from './math.js';
import { intParam, sourceParam, getSource, col } from './util.js';

/** Wilder RSI. First value at index p. Flat window (no gains, no losses) -> 50. */
export function rsiSeries(src, p) {
  const n = src.length;
  const out = nulls(n);
  if (n <= p) return out;
  const toRsi = (g, l) => (g + l === 0 ? 50 : (100 * g) / (g + l));
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= p; i++) {
    const d = src[i] - src[i - 1];
    gain += Math.max(d, 0);
    loss += Math.max(-d, 0);
  }
  gain /= p;
  loss /= p;
  out[p] = toRsi(gain, loss);
  for (let i = p + 1; i < n; i++) {
    const d = src[i] - src[i - 1];
    gain = (gain * (p - 1) + Math.max(d, 0)) / p;
    loss = (loss * (p - 1) + Math.max(-d, 0)) / p;
    out[i] = toRsi(gain, loss);
  }
  return out;
}

/** Stochastic oscillator %K helper on a (possibly null-leading) series: 100*(x-LL)/(HH-LL), 0 when HH == LL. */
function rawStoch(x, hh, ll) {
  return x.map((v, i) => {
    if (hh[i] === null || ll[i] === null) return null;
    const range = hh[i] - ll[i];
    return range === 0 ? 0 : (100 * (v - ll[i])) / range;
  });
}

const rsiEntry = {
  def: {
    id: 'rsi',
    name: 'Relative Strength Index',
    shortName: 'RSI',
    category: 'Momentum',
    description: 'Bounded 0-100 momentum oscillator comparing average gains and losses.',
    formula:
      'avgGain/avgLoss seeded with the SMA of the first n changes (first value at bar n), then Wilder smoothing: avg = (avg*(n-1) + x) / n. RSI = 100 * avgGain / (avgGain + avgLoss) (= 100 - 100/(1+RS)). No change at all -> 50.',
    kind: 'pane',
    params: [intParam('period', 'Period', 14, 2, 200), sourceParam()],
    outputs: [{ key: 'value', label: 'RSI', plot: 'line', colorSlot: 1 }],
    levels: [
      { value: 70, label: 'Overbought' },
      { value: 50, label: 'Mid' },
      { value: 30, label: 'Oversold' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'Wilder 1978; matches the StockCharts RSI worked example to 2 decimals (see tests). Same as TA-Lib RSI.',
  },
  compute: (candles, p) => ({ value: rsiSeries(getSource(candles, p.source), p.period) }),
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `RSI(${p.period}) of ${p.source}`,
};

const macdEntry = {
  def: {
    id: 'macd',
    name: 'MACD',
    shortName: 'MACD',
    category: 'Momentum',
    description: 'Moving Average Convergence Divergence (MACD) measures the gap between a faster and a slower exponential moving average. Its signal line smooths that gap. The histogram shows the difference between MACD and its signal line.',
    formula: 'MACD = EMA(source, fast) - EMA(source, slow); signal = EMA(MACD, signalPeriod); histogram = MACD - signal. EMAs seeded with SMA.',
    kind: 'pane',
    params: [intParam('fast', 'Fast', 12, 1, 200), intParam('slow', 'Slow', 26, 2, 400), intParam('signal', 'Signal', 9, 1, 100), sourceParam()],
    outputs: [
      { key: 'macd', label: 'MACD', plot: 'line', colorSlot: 0 },
      { key: 'signal', label: 'Signal', plot: 'line', colorSlot: 1 },
      { key: 'histogram', label: 'Histogram', plot: 'histogram', colorSlot: 2 },
    ],
    levels: [{ value: 0, label: 'Zero' }],
    supports: null,
    reference: 'Gerald Appel. EMA seeding differs slightly from TradingView (SMA seed) in the first bars; converges quickly.',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const f = ema(src, p.fast);
    const s = ema(src, p.slow);
    const macd = f.map((v, i) => (v === null || s[i] === null ? null : v - s[i]));
    const signal = ema(macd, p.signal);
    const histogram = macd.map((v, i) => (v === null || signal[i] === null ? null : v - signal[i]));
    return { macd, signal, histogram };
  },
  warmup(p) {
    const m = Math.max(p.fast, p.slow) - 1;
    return { macd: m, signal: m + p.signal - 1, histogram: m + p.signal - 1 };
  },
  describe: (p) => `MACD(${p.fast}, ${p.slow}, ${p.signal}) of ${p.source}`,
};

const stochasticEntry = {
  def: {
    id: 'stochastic',
    name: 'Stochastic Oscillator',
    shortName: 'Stoch',
    category: 'Momentum',
    description: 'Position of the close within the recent high-low range.',
    formula: 'raw%K = 100*(C - LL(k))/(HH(k) - LL(k)) (0 if the range is 0); %K = SMA(raw%K, smooth); %D = SMA(%K, d). Defaults 14, 1, 3.',
    kind: 'pane',
    params: [intParam('kPeriod', '%K period', 14, 1, 200), intParam('kSmooth', '%K smoothing', 1, 1, 50), intParam('dPeriod', '%D period', 3, 1, 50)],
    outputs: [
      { key: 'k', label: '%K', plot: 'line', colorSlot: 0 },
      { key: 'd', label: '%D', plot: 'line', colorSlot: 1 },
    ],
    levels: [
      { value: 80, label: 'Overbought' },
      { value: 20, label: 'Oversold' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'George Lane; kSmooth=1 is the "fast" stochastic, kSmooth=3 the "slow". Matches TA-Lib STOCH with SMA smoothing.',
  },
  compute(candles, p) {
    const close = col(candles, 'close');
    const raw = rawStoch(close, highest(col(candles, 'high'), p.kPeriod), lowest(col(candles, 'low'), p.kPeriod));
    const k = p.kSmooth === 1 ? raw : sma(raw, p.kSmooth);
    return { k, d: sma(k, p.dPeriod) };
  },
  warmup: (p) => ({ k: p.kPeriod - 1 + p.kSmooth - 1, d: p.kPeriod - 1 + p.kSmooth - 1 + p.dPeriod - 1 }),
  describe: (p) => `Stochastic(${p.kPeriod}, ${p.kSmooth}, ${p.dPeriod})`,
};

const stochRsiEntry = {
  def: {
    id: 'stoch_rsi',
    name: 'Stochastic RSI',
    shortName: 'StochRSI',
    category: 'Momentum',
    description: 'Stochastic formula applied to RSI instead of price, scaled 0-100.',
    formula: 'raw = 100*(RSI - LL(RSI, s))/(HH(RSI, s) - LL(RSI, s)) (0 if flat); %K = SMA(raw, kSmooth); %D = SMA(%K, dSmooth). Defaults RSI 14, stoch 14, 3, 3.',
    kind: 'pane',
    params: [
      intParam('rsiPeriod', 'RSI period', 14, 2, 200),
      intParam('stochPeriod', 'Stochastic period', 14, 1, 200),
      intParam('kSmooth', '%K smoothing', 3, 1, 50),
      intParam('dSmooth', '%D smoothing', 3, 1, 50),
      sourceParam(),
    ],
    outputs: [
      { key: 'k', label: '%K', plot: 'line', colorSlot: 0 },
      { key: 'd', label: '%D', plot: 'line', colorSlot: 1 },
    ],
    levels: [
      { value: 80, label: 'Overbought' },
      { value: 20, label: 'Oversold' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'Chande & Kroll 1994; scaled 0-100 as in TradingView ta.stoch(rsi, rsi, rsi, n) + SMA smoothing.',
  },
  compute(candles, p) {
    const rsi = rsiSeries(getSource(candles, p.source), p.rsiPeriod);
    const raw = rawStoch(rsi, highest(rsi, p.stochPeriod), lowest(rsi, p.stochPeriod));
    const k = sma(raw, p.kSmooth);
    return { k, d: sma(k, p.dSmooth) };
  },
  warmup(p) {
    const k = p.rsiPeriod + p.stochPeriod - 1 + p.kSmooth - 1;
    return { k, d: k + p.dSmooth - 1 };
  },
  describe: (p) => `Stochastic RSI(${p.rsiPeriod}, ${p.stochPeriod}, ${p.kSmooth}, ${p.dSmooth}) of ${p.source}`,
};

const adxEntry = {
  def: {
    id: 'adx',
    name: 'Average Directional Index',
    shortName: 'ADX',
    category: 'Trend',
    description: 'Trend strength (ADX) with directional indicators +DI and -DI.',
    formula:
      'From bar 1: +DM = up move if up > down and up > 0, -DM = down move if down > up and down > 0; TR as usual. Each of +DM, -DM, TR is Wilder-smoothed (seed = mean of bars 1..n, first at bar n). ' +
      '+DI = 100*sm(+DM)/sm(TR), -DI likewise; DX = 100*|+DI - -DI|/(+DI + -DI); ADX = Wilder RMA of DX seeded with the SMA of the first n DX (first at bar 2n-1).',
    kind: 'pane',
    params: [intParam('period', 'Period', 14, 2, 200)],
    outputs: [
      { key: 'adx', label: 'ADX', plot: 'line', colorSlot: 0 },
      { key: 'plusDi', label: '+DI', plot: 'line', colorSlot: 1 },
      { key: 'minusDi', label: '-DI', plot: 'line', colorSlot: 2 },
    ],
    levels: [{ value: 25, label: 'Trend' }],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'Wilder 1978; same seeding as TA-Lib ADX/PLUS_DI/MINUS_DI (TR starts on bar 1 here).',
  },
  compute(candles, p) {
    const n = candles.length;
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const tr = trueRange(high, low, close);
    const trS = nulls(n);
    const pdm = nulls(n);
    const mdm = nulls(n);
    for (let i = 1; i < n; i++) {
      const up = high[i] - high[i - 1];
      const down = low[i - 1] - low[i];
      pdm[i] = up > down && up > 0 ? up : 0;
      mdm[i] = down > up && down > 0 ? down : 0;
      trS[i] = tr[i];
    }
    const sTr = rma(trS, p.period);
    const sP = rma(pdm, p.period);
    const sM = rma(mdm, p.period);
    const plusDi = sTr.map((t, i) => (t === null ? null : t === 0 ? 0 : (100 * sP[i]) / t));
    const minusDi = sTr.map((t, i) => (t === null ? null : t === 0 ? 0 : (100 * sM[i]) / t));
    const dx = plusDi.map((pd, i) => {
      if (pd === null) return null;
      const sum = pd + minusDi[i];
      return sum === 0 ? 0 : (100 * Math.abs(pd - minusDi[i])) / sum;
    });
    return { adx: rma(dx, p.period), plusDi, minusDi };
  },
  warmup: (p) => ({ adx: 2 * p.period - 1, plusDi: p.period, minusDi: p.period }),
  describe: (p) => `ADX(${p.period})`,
};

const cciEntry = {
  def: {
    id: 'cci',
    name: 'Commodity Channel Index',
    shortName: 'CCI',
    category: 'Momentum',
    description: 'Deviation of the typical price from its moving average, scaled by mean deviation.',
    formula: 'TP = (H+L+C)/3; CCI = (TP - SMA(TP, n)) / (0.015 * MD), MD = mean absolute deviation of TP from its SMA over n bars (0 -> CCI 0).',
    kind: 'pane',
    params: [intParam('period', 'Period', 20, 2, 300)],
    outputs: [{ key: 'value', label: 'CCI', plot: 'line', colorSlot: 3 }],
    levels: [
      { value: 100, label: '+100' },
      { value: 0, label: '0' },
      { value: -100, label: '-100' },
    ],
    supports: null,
    reference: 'Donald Lambert 1980; TA-Lib CCI / TradingView ta.cci.',
  },
  compute(candles, p) {
    const tp = getSource(candles, 'hlc3');
    const avg = sma(tp, p.period);
    const value = avg.map((m, i) => {
      if (m === null) return null;
      let md = 0;
      for (let j = i - p.period + 1; j <= i; j++) md += Math.abs(tp[j] - m);
      md /= p.period;
      return md === 0 ? 0 : (tp[i] - m) / (0.015 * md);
    });
    return { value };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `CCI(${p.period}) of hlc3`,
};

const williamsEntry = {
  def: {
    id: 'williams_r',
    name: 'Williams %R',
    shortName: '%R',
    category: 'Momentum',
    description: 'Close relative to the highest high of the last n bars, from -100 to 0.',
    formula: '%R = -100 * (HH(n) - C) / (HH(n) - LL(n)); 0 when the range is 0.',
    kind: 'pane',
    params: [intParam('period', 'Period', 14, 1, 200)],
    outputs: [{ key: 'value', label: '%R', plot: 'line', colorSlot: 4 }],
    levels: [
      { value: -20, label: 'Overbought' },
      { value: -80, label: 'Oversold' },
    ],
    scale: { min: -100, max: 0 },
    supports: null,
    reference: 'Larry Williams; TA-Lib WILLR.',
  },
  compute(candles, p) {
    const close = col(candles, 'close');
    const hh = highest(col(candles, 'high'), p.period);
    const ll = lowest(col(candles, 'low'), p.period);
    return { value: hh.map((h, i) => (h === null ? null : h === ll[i] ? 0 : (-100 * (h - close[i])) / (h - ll[i]))) };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Williams %R(${p.period})`,
};

const rocEntry = {
  def: {
    id: 'roc',
    name: 'Rate of Change',
    shortName: 'ROC',
    category: 'Momentum',
    description: 'Percentage change of the source over n bars.',
    formula: 'ROC = 100 * (x[i] - x[i-n]) / x[i-n].',
    kind: 'pane',
    params: [intParam('period', 'Period', 12, 1, 400), sourceParam()],
    outputs: [{ key: 'value', label: 'ROC', plot: 'line', colorSlot: 2 }],
    levels: [{ value: 0, label: 'Zero' }],
    supports: null,
    reference: 'TA-Lib ROC / TradingView ta.roc.',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    return { value: src.map((v, i) => (i < p.period || src[i - p.period] === 0 ? null : (100 * (v - src[i - p.period])) / src[i - p.period])) };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `ROC(${p.period}) of ${p.source}`,
};

const momentumEntry = {
  def: {
    id: 'momentum',
    name: 'Momentum',
    shortName: 'MOM',
    category: 'Momentum',
    description: 'Price difference over n bars.',
    formula: 'MOM = x[i] - x[i-n].',
    kind: 'pane',
    params: [intParam('period', 'Period', 10, 1, 400), sourceParam()],
    outputs: [{ key: 'value', label: 'Momentum', plot: 'line', colorSlot: 1 }],
    levels: [{ value: 0, label: 'Zero' }],
    supports: null,
    reference: 'TA-Lib MOM / TradingView ta.mom.',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    return { value: src.map((v, i) => (i < p.period ? null : v - src[i - p.period])) };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `Momentum(${p.period}) of ${p.source}`,
};

const aroonEntry = {
  def: {
    id: 'aroon',
    name: 'Aroon',
    shortName: 'Aroon',
    category: 'Trend',
    description: 'Time since the highest high / lowest low within the last n bars.',
    formula: 'Over the last n+1 bars (current included): Up = 100*(n - barsSinceHighestHigh)/n, Down = 100*(n - barsSinceLowestLow)/n. Ties pick the most recent bar.',
    kind: 'pane',
    params: [intParam('period', 'Period', 25, 1, 300)],
    outputs: [
      { key: 'up', label: 'Aroon Up', plot: 'line', colorSlot: 1 },
      { key: 'down', label: 'Aroon Down', plot: 'line', colorSlot: 2 },
    ],
    levels: [
      { value: 70, label: '70' },
      { value: 30, label: '30' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'Tushar Chande 1995; TA-Lib AROON (window of n+1 bars).',
  },
  compute(candles, p) {
    const n = candles.length;
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const up = nulls(n);
    const down = nulls(n);
    for (let i = p.period; i < n; i++) {
      let hi = i - p.period;
      let lo = i - p.period;
      for (let j = i - p.period; j <= i; j++) {
        if (high[j] >= high[hi]) hi = j;
        if (low[j] <= low[lo]) lo = j;
      }
      up[i] = (100 * (p.period - (i - hi))) / p.period;
      down[i] = (100 * (p.period - (i - lo))) / p.period;
    }
    return { up, down };
  },
  warmup: (p) => ({ up: p.period, down: p.period }),
  describe: (p) => `Aroon(${p.period})`,
};

const aoEntry = {
  def: {
    id: 'awesome_oscillator',
    name: 'Awesome Oscillator',
    shortName: 'AO',
    category: 'Momentum',
    description: 'Difference between a fast and a slow SMA of the median price.',
    formula: 'AO = SMA((H+L)/2, 5) - SMA((H+L)/2, 34).',
    kind: 'pane',
    params: [intParam('fast', 'Fast', 5, 1, 100), intParam('slow', 'Slow', 34, 2, 300)],
    outputs: [{ key: 'value', label: 'AO', plot: 'histogram', colorSlot: 2 }],
    levels: [{ value: 0, label: 'Zero' }],
    supports: null,
    reference: 'Bill Williams; TradingView ta.ao.',
  },
  compute(candles, p) {
    const mid = getSource(candles, 'hl2');
    const f = sma(mid, p.fast);
    const s = sma(mid, p.slow);
    return { value: f.map((v, i) => (v === null || s[i] === null ? null : v - s[i])) };
  },
  warmup: (p) => ({ value: Math.max(p.fast, p.slow) - 1 }),
  describe: (p) => `Awesome Oscillator(${p.fast}, ${p.slow})`,
};

export const MOMENTUM_ENTRIES = [rsiEntry, macdEntry, stochasticEntry, stochRsiEntry, adxEntry, cciEntry, williamsEntry, rocEntry, momentumEntry, aroonEntry, aoEntry];
