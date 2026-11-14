/**
 * Batch module: legacy MOMENTUM / CYCLE indicators migrated to the tested library.
 * Exports: ENTRIES (same shape as MOMENTUM_ENTRIES), ALIASES ({ legacyRegistryId: newId }), HIDDEN ({ legacyRegistryId: reason }).
 *
 * Conventions: null during warm-up, EMAs seeded with the SMA of the first n values (library standard), no fallbacks.
 * Where a formula is 0/0 on a perfectly flat input the result is defined as 0 ("no momentum") and stated in the formula text.
 * Ratios of prices throw if a price of 0 makes them undefined instead of returning a made-up number.
 * Dots outputs (rsi_divergence, gaps) are sparse: null except on event bars; their warmup() is the earliest bar an event can occur.
 */
import { nulls, sma, ema, wma, highest, lowest } from './math.js';
import { intParam, floatParam, sourceParam, getSource, col } from './util.js';
import { rsiSeries } from './momentum.js';

// ------------------------------------------------------------------------------------------------ helpers
/** Percent rate of change over p bars; throws when the base price is 0. Null for the first p bars. */
function rocPct(src, p) {
  const out = nulls(src.length);
  for (let i = p; i < src.length; i++) {
    if (src[i - p] === 0) throw new Error('Rate of change is undefined when the price p bars ago is 0.');
    out[i] = (100 * (src[i] - src[i - p])) / src[i - p];
  }
  return out;
}

/** Smoothing with an explicit alpha, seeded with the SMA of the first p valid values. */
function alphaSmooth(values, p, alpha) {
  const n = values.length;
  const out = nulls(n);
  let s = -1;
  for (let i = 0; i < n; i++) {
    if (values[i] !== null) {
      s = i;
      break;
    }
  }
  if (s < 0 || n - s < p) return out;
  let sum = 0;
  for (let j = s; j < s + p; j++) sum += values[j];
  let prev = sum / p;
  out[s + p - 1] = prev;
  for (let i = s + p; i < n; i++) {
    prev += alpha * (values[i] - prev);
    out[i] = prev;
  }
  return out;
}

/** Element-wise combination; null wherever any input is null. */
function combine(fn, ...arrays) {
  const n = arrays[0].length;
  const out = nulls(n);
  for (let i = 0; i < n; i++) {
    let ok = true;
    const vals = new Array(arrays.length);
    for (let k = 0; k < arrays.length; k++) {
      const v = arrays[k][i];
      if (v === null) {
        ok = false;
        break;
      }
      vals[k] = v;
    }
    if (ok) out[i] = fn(...vals);
  }
  return out;
}

const diff = (a, b) => combine((x, y) => x - y, a, b);

/** Spearman rank correlation (percent) of the last n values with time. Average ranks for ties; constant window -> 0. */
function rciSeries(x, n) {
  const out = nulls(x.length);
  const mean = (n + 1) / 2;
  const varT = (n * (n * n - 1)) / 12;
  for (let i = n - 1; i < x.length; i++) {
    let cov = 0;
    let varP = 0;
    for (let a = 0; a < n; a++) {
      const v = x[i - n + 1 + a];
      let less = 0;
      let equal = 0;
      for (let b = 0; b < n; b++) {
        const u = x[i - n + 1 + b];
        if (u < v) less++;
        else if (u === v) equal++;
      }
      const rank = 1 + less + (equal - 1) / 2;
      cov += (rank - mean) * (a + 1 - mean);
      varP += (rank - mean) ** 2;
    }
    out[i] = varP === 0 ? 0 : (100 * cov) / Math.sqrt(varP * varT);
  }
  return out;
}

/** Symmetrically weighted moving average of 4 bars: (x[i-3] + 2x[i-2] + 2x[i-1] + x[i]) / 6. */
function swma(values) {
  const n = values.length;
  const out = nulls(n);
  for (let i = 3; i < n; i++) {
    if (values[i] === null || values[i - 1] === null || values[i - 2] === null || values[i - 3] === null) continue;
    out[i] = (values[i - 3] + 2 * values[i - 2] + 2 * values[i - 1] + values[i]) / 6;
  }
  return out;
}

/** Blau's True Strength Index core: 100 * EMA(EMA(mom, first), second) / EMA(EMA(|mom|, first), second); 0 when all momentum is 0. */
function tsiCore(src, first, second) {
  const n = src.length;
  const mom = nulls(n);
  const abs = nulls(n);
  for (let i = 1; i < n; i++) {
    mom[i] = src[i] - src[i - 1];
    abs[i] = Math.abs(mom[i]);
  }
  const num = ema(ema(mom, first), second);
  const den = ema(ema(abs, first), second);
  return combine((a, d) => (d === 0 ? 0 : (100 * a) / d), num, den);
}

function cciLine(tp, n) {
  const out = nulls(tp.length);
  for (let i = n - 1; i < tp.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - n + 1; j <= i; j++) {
      if (tp[j] > hi) hi = tp[j];
      if (tp[j] < lo) lo = tp[j];
    }
    if (hi === lo) {
      out[i] = 0; // constant window: avoids dividing floating-point rounding noise by itself
      continue;
    }
    let m = 0;
    for (let j = i - n + 1; j <= i; j++) m += tp[j];
    m /= n;
    let md = 0;
    for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - m);
    md /= n;
    out[i] = md === 0 ? 0 : (tp[i] - m) / (0.015 * md);
  }
  return out;
}

const lineOut = (key, label, slot, extra = {}) => ({ key, label, plot: 'line', colorSlot: slot, ...extra });
const ZERO = [{ value: 0, label: 'Zero' }];

// ------------------------------------------------------------------------------------------------ entries
const bopEntry = {
  def: {
    id: 'bop',
    name: 'Balance of Power',
    shortName: 'BoP',
    category: 'Momentum',
    description: 'Strength of buyers versus sellers: where the bar closed relative to where it opened, in units of the bar range.',
    formula: 'raw = (close - open) / (high - low), 0 when high == low; BoP = SMA(raw, period). Range -1 to +1.',
    kind: 'pane',
    params: [intParam('period', 'Smoothing period', 14, 1, 200)],
    outputs: [lineOut('value', 'BoP', 0)],
    levels: ZERO,
    scale: { min: -1, max: 1 },
    supports: null,
    reference: 'Igor Livshin 2001; TradingView "Balance of Power" (SMA 14). Deviation: zero-range bars count as 0 (TradingView gives na).',
  },
  compute: (candles, p) => ({
    value: sma(
      candles.map((c) => (c.high === c.low ? 0 : (c.close - c.open) / (c.high - c.low))),
      p.period,
    ),
  }),
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Balance of Power(SMA ${p.period})`,
};

const bullBearEntry = {
  def: {
    id: 'bull_bear_power',
    name: 'Bull/Bear Power (Elder)',
    shortName: 'Bull/Bear',
    category: 'Momentum',
    description: "Elder's measure of how far highs (bulls) and lows (bears) reach above or below the EMA consensus of value.",
    formula: 'Bull Power = high - EMA(close, period); Bear Power = low - EMA(close, period).',
    kind: 'pane',
    params: [intParam('period', 'EMA period', 13, 1, 200)],
    outputs: [
      { key: 'bull', label: 'Bull Power', plot: 'histogram', colorSlot: 1 },
      { key: 'bear', label: 'Bear Power', plot: 'histogram', colorSlot: 2 },
    ],
    levels: ZERO,
    supports: null,
    reference: 'Alexander Elder, "Trading for a Living" (Elder-Ray); TradingView "Elder Force/Bull Bear Power" EMA(13) of close.',
  },
  compute(candles, p) {
    const e = ema(col(candles, 'close'), p.period);
    return {
      bull: combine((h, m) => h - m, col(candles, 'high'), e),
      bear: combine((l, m) => l - m, col(candles, 'low'), e),
    };
  },
  warmup: (p) => ({ bull: p.period - 1, bear: p.period - 1 }),
  describe: (p) => `Bull/Bear Power(EMA ${p.period})`,
};

const cmoEntry = {
  def: {
    id: 'cmo',
    name: 'Chande Momentum Oscillator',
    shortName: 'CMO',
    category: 'Momentum',
    description: 'Difference between the sum of up moves and the sum of down moves, relative to their total, over n bars.',
    formula: 'sumUp = sum of max(x[j]-x[j-1], 0), sumDown = sum of max(x[j-1]-x[j], 0) over the last n changes; CMO = 100*(sumUp - sumDown)/(sumUp + sumDown); 0 when nothing moved. First value at bar n.',
    kind: 'pane',
    params: [intParam('period', 'Period', 9, 1, 200), sourceParam()],
    outputs: [lineOut('value', 'CMO', 0)],
    levels: [
      { value: 50, label: '+50' },
      { value: 0, label: 'Zero' },
      { value: -50, label: '-50' },
    ],
    scale: { min: -100, max: 100 },
    supports: null,
    reference: 'Tushar Chande & Stanley Kroll, "The New Technical Trader" 1994; TradingView ta.cmo (simple sums, no smoothing).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const out = nulls(x.length);
    for (let i = p.period; i < x.length; i++) {
      let up = 0;
      let down = 0;
      for (let j = i - p.period + 1; j <= i; j++) {
        const d = x[j] - x[j - 1];
        if (d > 0) up += d;
        else down -= d;
      }
      out[i] = up + down === 0 ? 0 : (100 * (up - down)) / (up + down);
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `CMO(${p.period}) of ${p.source}`,
};

const connorsEntry = {
  def: {
    id: 'connors_rsi',
    name: 'Connors RSI',
    shortName: 'CRSI',
    category: 'Momentum',
    description: 'Average of a short RSI of price, an RSI of the up/down streak length and the percent rank of the 1-bar rate of change.',
    formula:
      'CRSI = (RSI(x, rsiPeriod) + RSI(streak, streakPeriod) + PercentRank(ROC(x,1), rankPeriod)) / 3. Streak = consecutive up closes (+1, +2, ...) or down closes (-1, -2, ...), 0 on an unchanged close, starting at 0 on bar 0. ' +
      'PercentRank = 100 * (number of the previous rankPeriod ROC values <= current ROC) / rankPeriod. RSI is Wilder RSI (flat window = 50). First value at bar max(rsiPeriod, streakPeriod, rankPeriod+1).',
    kind: 'pane',
    params: [intParam('rsiPeriod', 'RSI period', 3, 2, 100), intParam('streakPeriod', 'Streak RSI period', 2, 2, 100), intParam('rankPeriod', 'Percent-rank period', 100, 2, 400), sourceParam()],
    outputs: [lineOut('value', 'Connors RSI', 0)],
    levels: [
      { value: 90, label: '90' },
      { value: 50, label: '50' },
      { value: 10, label: '10' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference:
      'Larry Connors & Cesar Alvarez, "Short Term Trading Strategies That Work"; TradingView definition (3, 2, 100). Deviation: the streak starts at 0 on bar 0 (TradingView seeds it with -1 because the previous close is na).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const n = x.length;
    const streak = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      if (x[i] > x[i - 1]) streak[i] = streak[i - 1] > 0 ? streak[i - 1] + 1 : 1;
      else if (x[i] < x[i - 1]) streak[i] = streak[i - 1] < 0 ? streak[i - 1] - 1 : -1;
      else streak[i] = 0;
    }
    const a = rsiSeries(x, p.rsiPeriod);
    const b = rsiSeries(streak, p.streakPeriod);
    const roc = rocPct(x, 1);
    const L = p.rankPeriod;
    const rank = nulls(n);
    for (let i = L + 1; i < n; i++) {
      let count = 0;
      for (let j = i - L; j < i; j++) if (roc[j] <= roc[i]) count++;
      rank[i] = (100 * count) / L;
    }
    return { value: combine((u, v, w) => (u + v + w) / 3, a, b, rank) };
  },
  warmup: (p) => ({ value: Math.max(p.rsiPeriod, p.streakPeriod, p.rankPeriod + 1) }),
  describe: (p) => `Connors RSI(${p.rsiPeriod}, ${p.streakPeriod}, ${p.rankPeriod}) of ${p.source}`,
};

const coppockEntry = {
  def: {
    id: 'coppock',
    name: 'Coppock Curve',
    shortName: 'Coppock',
    category: 'Momentum',
    description: 'Long-term momentum oscillator: weighted moving average of the sum of two rates of change.',
    formula: 'Coppock = WMA(ROC(x, longRoc) + ROC(x, shortRoc), wmaLength), ROC in percent. First value at bar max(longRoc, shortRoc) + wmaLength - 1.',
    kind: 'pane',
    params: [intParam('wmaLength', 'WMA length', 10, 1, 100), intParam('longRoc', 'Long ROC', 14, 1, 200), intParam('shortRoc', 'Short ROC', 11, 1, 200), sourceParam()],
    outputs: [{ key: 'value', label: 'Coppock', plot: 'histogram', colorSlot: 2 }],
    levels: ZERO,
    supports: null,
    reference: 'Edwin Coppock, Barron\'s 1962; StockCharts / TradingView defaults 10, 14, 11.',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    return { value: wma(combine((a, b) => a + b, rocPct(x, p.longRoc), rocPct(x, p.shortRoc)), p.wmaLength) };
  },
  warmup: (p) => ({ value: Math.max(p.longRoc, p.shortRoc) + p.wmaLength - 1 }),
  describe: (p) => `Coppock Curve(WMA ${p.wmaLength}, ROC ${p.longRoc}+${p.shortRoc}) of ${p.source}`,
};

const fisherEntry = {
  def: {
    id: 'fisher',
    name: 'Fisher Transform',
    shortName: 'Fisher',
    category: 'Momentum',
    description: "Ehlers' transform that turns the position of the median price inside its n-bar range into a near-Gaussian oscillator.",
    formula:
      'hl2 = (high+low)/2; pos = (hl2 - LL)/(HH - LL) over n bars of hl2 (0.5 if HH == LL); v = 0.66*(pos - 0.5) + 0.67*v[1], then v > 0.99 -> 0.999 and v < -0.99 -> -0.999; ' +
      'Fisher = 0.5*ln((1+v)/(1-v)) + 0.5*Fisher[1]; Trigger = Fisher[1]. Seeds v[1] = Fisher[1] = 0 at the first bar with a full window (bar n-1); trigger starts one bar later.',
    kind: 'pane',
    params: [intParam('period', 'Period', 9, 2, 200)],
    outputs: [lineOut('fisher', 'Fisher', 0), lineOut('trigger', 'Trigger', 1, { lineStyle: 'dotted' })],
    levels: [
      { value: 1.5, label: '1.5' },
      { value: 0, label: 'Zero' },
      { value: -1.5, label: '-1.5' },
    ],
    supports: null,
    reference:
      'John Ehlers, "Cybernetic Analysis for Stocks and Futures" 2004; TradingView "Fisher Transform". Deviations: flat range uses pos = 0.5 (TradingView divides by max(range, 0.001)); clamp is Ehlers\' >0.99 -> 0.999.',
  },
  compute(candles, p) {
    const hl2 = getSource(candles, 'hl2');
    const hh = highest(hl2, p.period);
    const ll = lowest(hl2, p.period);
    const n = hl2.length;
    const fisher = nulls(n);
    const trigger = nulls(n);
    let vPrev = 0;
    let fPrev = 0;
    for (let i = p.period - 1; i < n; i++) {
      const pos = hh[i] === ll[i] ? 0.5 : (hl2[i] - ll[i]) / (hh[i] - ll[i]);
      let v = 0.66 * (pos - 0.5) + 0.67 * vPrev;
      if (v > 0.99) v = 0.999;
      else if (v < -0.99) v = -0.999;
      const f = 0.5 * Math.log((1 + v) / (1 - v)) + 0.5 * fPrev;
      fisher[i] = f;
      if (i >= p.period) trigger[i] = fPrev;
      vPrev = v;
      fPrev = f;
    }
    return { fisher, trigger };
  },
  warmup: (p) => ({ fisher: p.period - 1, trigger: p.period }),
  describe: (p) => `Fisher Transform(${p.period}) of hl2`,
};

const KST_KEYS = [1, 2, 3, 4];
const kstEntry = {
  def: {
    id: 'kst',
    name: 'Know Sure Thing',
    shortName: 'KST',
    category: 'Momentum',
    description: "Pring's weighted sum of four smoothed rates of change, with a signal line.",
    formula: 'KST = 1*SMA(ROC(c, r1), s1) + 2*SMA(ROC(c, r2), s2) + 3*SMA(ROC(c, r3), s3) + 4*SMA(ROC(c, r4), s4); signal = SMA(KST, signal). Defaults r = 10/15/20/30, s = 10/10/10/15, signal 9.',
    kind: 'pane',
    params: [
      ...KST_KEYS.map((k, i) => intParam(`roc${k}`, `ROC ${k}`, [10, 15, 20, 30][i], 1, 400)),
      ...KST_KEYS.map((k, i) => intParam(`sma${k}`, `SMA ${k}`, [10, 10, 10, 15][i], 1, 200)),
      intParam('signal', 'Signal SMA', 9, 1, 100),
    ],
    outputs: [lineOut('kst', 'KST', 0), lineOut('signal', 'Signal', 1)],
    levels: ZERO,
    supports: null,
    reference: 'Martin Pring, "Technical Analysis Explained"; StockCharts / TradingView "Know Sure Thing" defaults.',
  },
  compute(candles, p) {
    const c = col(candles, 'close');
    const parts = KST_KEYS.map((k) => sma(rocPct(c, p[`roc${k}`]), p[`sma${k}`]));
    const kst = combine((a, b, cc, d) => a + 2 * b + 3 * cc + 4 * d, ...parts);
    return { kst, signal: sma(kst, p.signal) };
  },
  warmup(p) {
    const k = Math.max(...KST_KEYS.map((i) => p[`roc${i}`] + p[`sma${i}`] - 1));
    return { kst: k, signal: k + p.signal - 1 };
  },
  describe: (p) => `KST(ROC ${KST_KEYS.map((k) => p[`roc${k}`]).join('/')}, SMA ${KST_KEYS.map((k) => p[`sma${k}`]).join('/')}, signal ${p.signal})`,
};

const pmoEntry = {
  def: {
    id: 'pmo',
    name: 'Price Momentum Oscillator',
    shortName: 'PMO',
    category: 'Momentum',
    description: 'DecisionPoint momentum oscillator: twice-smoothed 1-bar rate of change with a signal EMA.',
    formula:
      'ROC1 = (close/close[1] - 1)*100. Custom smoothing S_t = S_{t-1} + (x_t - S_{t-1})*(2/N) (alpha = 2/N, not 2/(N+1)). ' +
      'PMO = CustomSmooth_{smooth2}(10 * CustomSmooth_{smooth1}(ROC1)); signal = EMA(PMO, signal) with alpha 2/(signal+1). Smoothers are seeded with the SMA of their first N inputs (first PMO at bar smooth1 + smooth2 - 1).',
    kind: 'pane',
    params: [intParam('smooth1', 'First smoothing', 35, 2, 200), intParam('smooth2', 'Second smoothing', 20, 2, 200), intParam('signal', 'Signal EMA', 10, 1, 100)],
    outputs: [lineOut('pmo', 'PMO', 0), lineOut('signal', 'Signal', 1)],
    levels: ZERO,
    supports: null,
    reference:
      'Carl Swenlin, DecisionPoint (35/20/10). Deviation: DecisionPoint does not publish a seed; the SMA seed used here makes warm-up null and the series converges to the same values.',
  },
  compute(candles, p) {
    const c = col(candles, 'close');
    const roc = nulls(c.length);
    for (let i = 1; i < c.length; i++) {
      if (c[i - 1] === 0) throw new Error('PMO is undefined when a close is 0.');
      roc[i] = (c[i] / c[i - 1] - 1) * 100;
    }
    const s1 = alphaSmooth(roc, p.smooth1, 2 / p.smooth1).map((v) => (v === null ? null : v * 10));
    const pmo = alphaSmooth(s1, p.smooth2, 2 / p.smooth2);
    return { pmo, signal: ema(pmo, p.signal) };
  },
  warmup: (p) => ({ pmo: p.smooth1 + p.smooth2 - 1, signal: p.smooth1 + p.smooth2 - 1 + p.signal - 1 }),
  describe: (p) => `PMO(${p.smooth1}, ${p.smooth2}, ${p.signal})`,
};

const ppoEntry = {
  def: {
    id: 'ppo',
    name: 'Percentage Price Oscillator',
    shortName: 'PPO',
    category: 'Momentum',
    description: 'MACD expressed as a percentage of the slow EMA, so values are comparable across prices.',
    formula: 'PPO = 100*(EMA(x, fast) - EMA(x, slow))/EMA(x, slow); signal = EMA(PPO, signal); histogram = PPO - signal. EMAs seeded with SMA.',
    kind: 'pane',
    params: [intParam('fast', 'Fast', 12, 1, 200), intParam('slow', 'Slow', 26, 2, 400), intParam('signal', 'Signal', 9, 1, 100), sourceParam()],
    outputs: [lineOut('ppo', 'PPO', 0), lineOut('signal', 'Signal', 1), { key: 'histogram', label: 'Histogram', plot: 'histogram', colorSlot: 2 }],
    levels: ZERO,
    supports: null,
    reference: 'Gerald Appel; StockCharts "Percentage Price Oscillator (PPO)"; TradingView "Price Oscillator" (ta.ema based).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const f = ema(x, p.fast);
    const s = ema(x, p.slow);
    const ppo = combine((a, b) => {
      if (b === 0) throw new Error('PPO is undefined when the slow EMA is 0.');
      return ((a - b) / b) * 100;
    }, f, s);
    const signal = ema(ppo, p.signal);
    return { ppo, signal, histogram: diff(ppo, signal) };
  },
  warmup(p) {
    const m = Math.max(p.fast, p.slow) - 1;
    return { ppo: m, signal: m + p.signal - 1, histogram: m + p.signal - 1 };
  },
  describe: (p) => `PPO(${p.fast}, ${p.slow}, ${p.signal}) of ${p.source}`,
};

const SPECIAL_K_PARTS = [
  [10, 10, 1], [15, 10, 2], [20, 10, 3], [30, 15, 4], [40, 50, 1], [65, 65, 2],
  [75, 75, 3], [100, 100, 4], [195, 130, 1], [265, 130, 2], [390, 130, 3], [530, 195, 4],
];
const specialKEntry = {
  def: {
    id: 'special_k',
    name: "Pring's Special K",
    shortName: 'Special K',
    category: 'Momentum',
    description: 'Sum of twelve weighted, smoothed rates of change that blends short-, intermediate- and long-term momentum. Needs 725 bars.',
    formula:
      'Special K = 1*SMA(ROC(10),10) + 2*SMA(ROC(15),10) + 3*SMA(ROC(20),10) + 4*SMA(ROC(30),15) + 1*SMA(ROC(40),50) + 2*SMA(ROC(65),65) + 3*SMA(ROC(75),75) + 4*SMA(ROC(100),100) ' +
      '+ 1*SMA(ROC(195),130) + 2*SMA(ROC(265),130) + 3*SMA(ROC(390),130) + 4*SMA(ROC(530),195), ROC of close in percent. First value at bar 724 (725 candles).',
    kind: 'pane',
    params: [],
    outputs: [lineOut('value', 'Special K', 0)],
    levels: ZERO,
    supports: null,
    reference: 'Martin Pring; component table from StockCharts ChartSchool "Pring\'s Special K". The optional 100/100 signal line of StockCharts is not included.',
  },
  compute(candles) {
    const c = col(candles, 'close');
    const parts = SPECIAL_K_PARTS.map(([r, s]) => sma(rocPct(c, r), s));
    return { value: combine((...v) => v.reduce((acc, x, i) => acc + x * SPECIAL_K_PARTS[i][2], 0), ...parts) };
  },
  warmup: () => ({ value: 724 }),
  describe: () => "Pring's Special K",
};

const rciEntry = {
  def: {
    id: 'rci',
    name: 'Rank Correlation Index',
    shortName: 'RCI',
    category: 'Momentum',
    description: 'Spearman rank correlation between price and time over the last n bars, in percent: +100 = steadily rising, -100 = steadily falling.',
    formula:
      'RCI = 100 * rho(rank(price over n bars), rank(time)). Without tied prices this equals 100*(1 - 6*sum(d^2)/(n(n^2-1))), d = price rank - time rank. Tied prices get average ranks (rho = Pearson correlation of the ranks); an all-equal window gives 0. First value at bar n-1.',
    kind: 'pane',
    params: [intParam('period', 'Period', 9, 2, 200), sourceParam()],
    outputs: [lineOut('value', 'RCI', 0)],
    levels: [
      { value: 80, label: '+80' },
      { value: 0, label: 'Zero' },
      { value: -80, label: '-80' },
    ],
    scale: { min: -100, max: 100 },
    supports: null,
    reference: 'Spearman 1904; Japanese "Rank Correlation Index" (RCI). Deviation: time rank is oldest = 1 so that a rising price is positive (the Japanese chart sign convention).',
  },
  compute: (candles, p) => ({ value: rciSeries(getSource(candles, p.source), p.period) }),
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `RCI(${p.period}) of ${p.source}`,
};

const rciRibbonEntry = {
  def: {
    id: 'rci_ribbon',
    name: 'RCI Ribbon',
    shortName: 'RCI Ribbon',
    category: 'Momentum',
    description: 'Three Rank Correlation Index lines of different length (short, medium, long) drawn together.',
    formula: 'Three RCI lines (see Rank Correlation Index) of the close with lengths short (9), mid (26) and long (52).',
    kind: 'pane',
    params: [intParam('short', 'Short length', 9, 2, 200), intParam('mid', 'Medium length', 26, 2, 200), intParam('long', 'Long length', 52, 2, 200)],
    outputs: [lineOut('short', 'RCI short', 0), lineOut('mid', 'RCI mid', 1), lineOut('long', 'RCI long', 2)],
    levels: [
      { value: 80, label: '+80' },
      { value: 0, label: 'Zero' },
      { value: -80, label: '-80' },
    ],
    scale: { min: -100, max: 100 },
    supports: null,
    reference: 'Common 9/26/52 RCI ribbon used with the Japanese Rank Correlation Index.',
  },
  compute(candles, p) {
    const c = col(candles, 'close');
    return { short: rciSeries(c, p.short), mid: rciSeries(c, p.mid), long: rciSeries(c, p.long) };
  },
  warmup: (p) => ({ short: p.short - 1, mid: p.mid - 1, long: p.long - 1 }),
  describe: (p) => `RCI Ribbon(${p.short}, ${p.mid}, ${p.long})`,
};

const rvgiEntry = {
  def: {
    id: 'rvgi',
    name: 'Relative Vigor Index',
    shortName: 'RVGI',
    category: 'Momentum',
    description: 'Compares the close-open move to the high-low range: in uptrends bars tend to close above their open.',
    formula:
      'SWMA(x) = (x[i-3] + 2*x[i-2] + 2*x[i-1] + x[i])/6. RVGI = SMA(SWMA(close-open), n) / SMA(SWMA(high-low), n) (0 if the denominator is 0); signal = SWMA(RVGI). First RVGI at bar n+2, signal at bar n+5.',
    kind: 'pane',
    params: [intParam('period', 'Period', 10, 1, 200)],
    outputs: [lineOut('rvgi', 'RVGI', 0), lineOut('signal', 'Signal', 1)],
    levels: ZERO,
    supports: null,
    reference: 'John Ehlers, "Relative Vigor Index" (S&C 2002); TradingView ta.swma / ta.sma implementation. Named rvgi because id "rvi" is the Relative Volatility Index.',
  },
  compute(candles, p) {
    const num = swma(candles.map((c) => c.close - c.open));
    const den = swma(candles.map((c) => c.high - c.low));
    const rvgi = combine((a, d) => (d === 0 ? 0 : a / d), sma(num, p.period), sma(den, p.period));
    return { rvgi, signal: swma(rvgi) };
  },
  warmup: (p) => ({ rvgi: p.period + 2, signal: p.period + 5 }),
  describe: (p) => `Relative Vigor Index(${p.period})`,
};

const ERGODIC_PARAMS = [intParam('longLength', 'Long EMA', 20, 2, 200), intParam('shortLength', 'Short EMA', 5, 1, 100), intParam('signal', 'Signal EMA', 5, 1, 100)];
const ERGODIC_FORMULA =
  'TSI = 100*EMA(EMA(change, long), short)/EMA(EMA(|change|, long), short) (0 if all changes are 0); signal = EMA(TSI, signal). First TSI at bar long+short-1.';
const ERGODIC_REF = 'William Blau, "Momentum, Direction and Divergence" 1995; TradingView "SMI Ergodic Indicator/Oscillator" (short 5, long 20, signal 5). First smoothing uses the long length (unverified against the TradingView source).';
const ergodicWarm = (p) => p.longLength + p.shortLength - 1;

const smiErgodicEntry = {
  def: {
    id: 'smi_ergodic',
    name: 'SMI Ergodic Indicator',
    shortName: 'SMI Ergodic',
    category: 'Momentum',
    description: "Blau's True Strength Index with 20/5 smoothing and a 5-period signal line.",
    formula: ERGODIC_FORMULA,
    kind: 'pane',
    params: ERGODIC_PARAMS,
    outputs: [lineOut('ergodic', 'SMI Ergodic', 0), lineOut('signal', 'Signal', 1)],
    levels: ZERO,
    scale: { min: -100, max: 100 },
    supports: null,
    reference: ERGODIC_REF,
  },
  compute(candles, p) {
    const erg = tsiCore(col(candles, 'close'), p.longLength, p.shortLength);
    return { ergodic: erg, signal: ema(erg, p.signal) };
  },
  warmup: (p) => ({ ergodic: ergodicWarm(p), signal: ergodicWarm(p) + p.signal - 1 }),
  describe: (p) => `SMI Ergodic(${p.shortLength}, ${p.longLength}, ${p.signal})`,
};

const smiErgodicOscEntry = {
  def: {
    id: 'smi_ergodic_osc',
    name: 'SMI Ergodic Oscillator',
    shortName: 'SMI Ergodic Osc',
    category: 'Momentum',
    description: 'Histogram of the SMI Ergodic Indicator minus its signal line.',
    formula: `${ERGODIC_FORMULA} Oscillator = TSI - signal.`,
    kind: 'pane',
    params: ERGODIC_PARAMS,
    outputs: [{ key: 'value', label: 'SMI Ergodic Osc', plot: 'histogram', colorSlot: 2 }],
    levels: ZERO,
    scale: { min: -100, max: 100 },
    supports: null,
    reference: ERGODIC_REF,
  },
  compute(candles, p) {
    const erg = tsiCore(col(candles, 'close'), p.longLength, p.shortLength);
    return { value: diff(erg, ema(erg, p.signal)) };
  },
  warmup: (p) => ({ value: ergodicWarm(p) + p.signal - 1 }),
  describe: (p) => `SMI Ergodic Oscillator(${p.shortLength}, ${p.longLength}, ${p.signal})`,
};

const stochMomEntry = {
  def: {
    id: 'stochastic_momentum',
    name: 'Stochastic Momentum Index',
    shortName: 'SMI',
    category: 'Momentum',
    description: "Blau's SMI: where the close sits relative to the midpoint of the n-bar high-low range, double smoothed, scaled -100..+100.",
    formula:
      'rel = close - (HH+LL)/2, rng = HH - LL over n bars; SMI = 100*EMA(EMA(rel, s1), s2) / (EMA(EMA(rng, s1), s2)/2) (0 if the smoothed range is 0); signal = EMA(SMI, signal). First SMI at bar n+s1+s2-3.',
    kind: 'pane',
    params: [intParam('period', '%K length', 10, 1, 200), intParam('smooth1', 'First smoothing', 3, 1, 50), intParam('smooth2', 'Second smoothing', 3, 1, 50), intParam('signal', 'Signal EMA', 3, 1, 50)],
    outputs: [lineOut('smi', 'SMI', 0), lineOut('signal', 'Signal', 1)],
    levels: [
      { value: 40, label: '+40' },
      { value: 0, label: 'Zero' },
      { value: -40, label: '-40' },
    ],
    scale: { min: -100, max: 100 },
    supports: null,
    reference: 'William Blau 1993, "Stochastic Momentum", S&C; TradingView "Stochastic Momentum Index". TradingView uses one smoothing length for both EMAs (set both equal to match).',
  },
  compute(candles, p) {
    const hh = highest(col(candles, 'high'), p.period);
    const ll = lowest(col(candles, 'low'), p.period);
    const close = col(candles, 'close');
    const rel = combine((h, l, c) => c - (h + l) / 2, hh, ll, close);
    const rng = combine((h, l) => h - l, hh, ll);
    const num = ema(ema(rel, p.smooth1), p.smooth2);
    const den = ema(ema(rng, p.smooth1), p.smooth2);
    const smi = combine((a, d) => (d === 0 ? 0 : (100 * a) / (d / 2)), num, den);
    return { smi, signal: ema(smi, p.signal) };
  },
  warmup(p) {
    const w = p.period + p.smooth1 + p.smooth2 - 3;
    return { smi: w, signal: w + p.signal - 1 };
  },
  describe: (p) => `Stochastic Momentum Index(${p.period}, ${p.smooth1}, ${p.smooth2}, ${p.signal})`,
};

const trixEntry = {
  def: {
    id: 'trix',
    name: 'TRIX',
    shortName: 'TRIX',
    category: 'Momentum',
    description: 'One-bar rate of change of a triple-smoothed EMA of the log price, scaled by 10000.',
    formula: 'E3 = EMA(EMA(EMA(ln(x), n), n), n); TRIX = 10000*(E3 - E3[1]); signal = EMA(TRIX, signal). First TRIX at bar 3n-2.',
    kind: 'pane',
    params: [intParam('period', 'Period', 15, 1, 200), intParam('signal', 'Signal EMA', 9, 1, 100), sourceParam()],
    outputs: [lineOut('trix', 'TRIX', 0), lineOut('signal', 'Signal', 1)],
    levels: ZERO,
    supports: null,
    reference: 'Jack Hutson 1983; TradingView "TRIX" (10000 * change(ema(ema(ema(log(close))))), default length there is 18, here 15 as in StockCharts).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source).map((v) => {
      if (!(v > 0)) throw new Error('TRIX needs positive prices (it uses the natural log).');
      return Math.log(v);
    });
    const e3 = ema(ema(ema(x, p.period), p.period), p.period);
    const trix = nulls(x.length);
    for (let i = 1; i < x.length; i++) if (e3[i] !== null && e3[i - 1] !== null) trix[i] = 10000 * (e3[i] - e3[i - 1]);
    return { trix, signal: ema(trix, p.signal) };
  },
  warmup: (p) => ({ trix: 3 * p.period - 2, signal: 3 * p.period - 2 + p.signal - 1 }),
  describe: (p) => `TRIX(${p.period}, ${p.signal}) of ${p.source}`,
};

const tsiEntry = {
  def: {
    id: 'tsi',
    name: 'True Strength Index',
    shortName: 'TSI',
    category: 'Momentum',
    description: 'Double-smoothed momentum divided by double-smoothed absolute momentum, -100..+100, with a signal line.',
    formula: 'TSI = 100*EMA(EMA(change, long), short)/EMA(EMA(|change|, long), short) (0 if all changes are 0); signal = EMA(TSI, signal). First TSI at bar long+short-1.',
    kind: 'pane',
    params: [intParam('longLength', 'Long EMA', 25, 2, 200), intParam('shortLength', 'Short EMA', 13, 1, 100), intParam('signal', 'Signal EMA', 13, 1, 100)],
    outputs: [lineOut('tsi', 'TSI', 0), lineOut('signal', 'Signal', 1)],
    levels: ZERO,
    scale: { min: -100, max: 100 },
    supports: null,
    reference: 'William Blau 1991, S&C; StockCharts / TradingView "True Strength Index" (25, 13, 13).',
  },
  compute(candles, p) {
    const t = tsiCore(col(candles, 'close'), p.longLength, p.shortLength);
    return { tsi: t, signal: ema(t, p.signal) };
  },
  warmup: (p) => ({ tsi: p.longLength + p.shortLength - 1, signal: p.longLength + p.shortLength - 1 + p.signal - 1 }),
  describe: (p) => `TSI(${p.longLength}, ${p.shortLength}, ${p.signal})`,
};

const uoEntry = {
  def: {
    id: 'ultimate_oscillator',
    name: 'Ultimate Oscillator',
    shortName: 'UO',
    category: 'Momentum',
    description: 'Weighted average of buying pressure over three time frames, 0-100.',
    formula:
      'BP = close - min(low, prevClose); TR = max(high, prevClose) - min(low, prevClose); Avg_k = sum(BP)/sum(TR) over k bars (0 if sum(TR) = 0); UO = 100*(4*Avg_fast + 2*Avg_mid + Avg_slow)/7. First value at bar max(fast, mid, slow).',
    kind: 'pane',
    params: [intParam('fast', 'Fast', 7, 1, 100), intParam('mid', 'Medium', 14, 1, 200), intParam('slow', 'Slow', 28, 1, 400)],
    outputs: [lineOut('value', 'UO', 0)],
    levels: [
      { value: 70, label: '70' },
      { value: 50, label: '50' },
      { value: 30, label: '30' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'Larry Williams 1976 (S&C 1985); StockCharts / TradingView "Ultimate Oscillator" 7/14/28 with weights 4/2/1.',
  },
  compute(candles, p) {
    const n = candles.length;
    const bp = nulls(n);
    const tr = nulls(n);
    for (let i = 1; i < n; i++) {
      const lo = Math.min(candles[i].low, candles[i - 1].close);
      const hi = Math.max(candles[i].high, candles[i - 1].close);
      bp[i] = candles[i].close - lo;
      tr[i] = hi - lo;
    }
    const first = Math.max(p.fast, p.mid, p.slow);
    const value = nulls(n);
    const avg = (i, k) => {
      let b = 0;
      let t = 0;
      for (let j = i - k + 1; j <= i; j++) {
        b += bp[j];
        t += tr[j];
      }
      return t === 0 ? 0 : b / t;
    };
    for (let i = first; i < n; i++) value[i] = (100 * (4 * avg(i, p.fast) + 2 * avg(i, p.mid) + avg(i, p.slow))) / 7;
    return { value };
  },
  warmup: (p) => ({ value: Math.max(p.fast, p.mid, p.slow) }),
  describe: (p) => `Ultimate Oscillator(${p.fast}, ${p.mid}, ${p.slow})`,
};

const woodiesEntry = {
  def: {
    id: 'woodies_cci',
    name: "Woodies CCI (CCI + Turbo CCI)",
    shortName: 'Woodies CCI',
    category: 'Momentum',
    description: "The two CCI lines of Woodies CCI: the 14-period CCI and the faster 6-period Turbo CCI. The proprietary zone/trend-count histogram is not included.",
    formula: 'TP = (H+L+C)/3; CCI_n = (TP - SMA(TP, n))/(0.015*MD), MD = mean absolute deviation of TP over n bars (0 -> CCI 0). Lines: CCI(cciPeriod) and Turbo CCI(turboPeriod).',
    kind: 'pane',
    params: [intParam('cciPeriod', 'CCI period', 14, 2, 300), intParam('turboPeriod', 'Turbo CCI period', 6, 2, 300)],
    outputs: [lineOut('cci', 'CCI', 0), lineOut('turbo', 'Turbo CCI', 1)],
    levels: [
      { value: 100, label: '+100' },
      { value: 0, label: '0' },
      { value: -100, label: '-100' },
    ],
    supports: null,
    reference: "Ken Wood (Woodies CCI Club) line periods 14 and 6; CCI formula Donald Lambert 1980. The zone-counting rules (ZLR, ghost, trend count) have no exact public specification and are not implemented.",
  },
  compute(candles, p) {
    const tp = getSource(candles, 'hlc3');
    return { cci: cciLine(tp, p.cciPeriod), turbo: cciLine(tp, p.turboPeriod) };
  },
  warmup: (p) => ({ cci: p.cciPeriod - 1, turbo: p.turboPeriod - 1 }),
  describe: (p) => `Woodies CCI(${p.cciPeriod}, turbo ${p.turboPeriod})`,
};

const dpoBack = (n) => Math.floor(n / 2) + 1;
const dpoEntry = {
  def: {
    id: 'dpo',
    name: 'Detrended Price Oscillator',
    shortName: 'DPO',
    category: 'Cycles',
    description: 'Removes the trend by comparing price with a displaced moving average, to expose cycles.',
    formula:
      'b = floor(n/2) + 1. mode "shifted_price" (StockCharts, default): DPO[i] = close[i-b] - SMA(close, n)[i]; first value at bar max(n-1, b). ' +
      'mode "shifted_average" (TradingView non-centered): DPO[i] = close[i] - SMA(close, n)[i-b]; first value at bar n-1+b.',
    kind: 'pane',
    params: [intParam('period', 'Period', 20, 2, 300), { key: 'mode', label: 'Variant', default: 'shifted_price', type: 'select', options: ['shifted_price', 'shifted_average'] }],
    outputs: [lineOut('value', 'DPO', 0)],
    levels: ZERO,
    supports: null,
    reference: 'William Blau / StockCharts "Detrended Price Oscillator"; TradingView "Detrended Price Oscillator" (isCentered = false uses close - ma[barsback], i.e. mode shifted_average). The two modes are different series, pick one explicitly.',
  },
  compute(candles, p) {
    const c = col(candles, 'close');
    const ma = sma(c, p.period);
    const b = dpoBack(p.period);
    const out = nulls(c.length);
    for (let i = 0; i < c.length; i++) {
      if (p.mode === 'shifted_price') {
        if (i - b >= 0 && ma[i] !== null) out[i] = c[i - b] - ma[i];
      } else if (i - b >= 0 && ma[i - b] !== null) out[i] = c[i] - ma[i - b];
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.mode === 'shifted_price' ? Math.max(p.period - 1, dpoBack(p.period)) : p.period - 1 + dpoBack(p.period) }),
  describe: (p) => `DPO(${p.period}, ${p.mode === 'shifted_price' ? 'price shifted' : 'average shifted'})`,
};

const gapsEntry = {
  def: {
    id: 'gaps',
    name: 'Price Gaps',
    shortName: 'Gaps',
    category: 'Momentum',
    description: 'Marks bars that opened with an unfilled gap away from the previous bar.',
    formula:
      'Up gap: low > previous high and 100*(low - prevHigh)/prevClose >= minGapPct. Down gap: high < previous low and 100*(prevLow - high)/prevClose >= minGapPct. The dot is drawn at the bar open; all other bars are null. minGapPct 0 = every gap.',
    kind: 'overlay',
    params: [floatParam('minGapPct', 'Minimum gap (%)', 0, 0, 50, 0.1)],
    outputs: [
      { key: 'gapUp', label: 'Gap up', plot: 'dots', colorSlot: 1 },
      { key: 'gapDown', label: 'Gap down', plot: 'dots', colorSlot: 2 },
    ],
    supports: null,
    reference: 'Standard price-gap definition (StockCharts ChartSchool "Gaps"), measured on the candles supplied (intraday charts also see overnight gaps).',
  },
  compute(candles, p) {
    const n = candles.length;
    const gapUp = nulls(n);
    const gapDown = nulls(n);
    for (let i = 1; i < n; i++) {
      const a = candles[i];
      const b = candles[i - 1];
      if (a.low > b.high && ((a.low - b.high) / b.close) * 100 >= p.minGapPct) gapUp[i] = a.open;
      if (a.high < b.low && ((b.low - a.high) / b.close) * 100 >= p.minGapPct) gapDown[i] = a.open;
    }
    return { gapUp, gapDown };
  },
  warmup: () => ({ gapUp: 1, gapDown: 1 }),
  describe: (p) => (p.minGapPct > 0 ? `Gaps(>= ${p.minGapPct}%)` : 'Gaps(all)'),
};

const rsiDivEntry = {
  def: {
    id: 'rsi_divergence',
    name: 'RSI Divergence',
    shortName: 'RSI Div',
    category: 'Momentum',
    description: 'Marks regular bullish/bearish divergences between price and RSI pivots, on the bar where the pivot is confirmed.',
    formula:
      'RSI = Wilder RSI(rsiPeriod). A pivot low of RSI at bar p: RSI[p] is strictly lower than the left bars and right bars either side (p-left..p+right); a pivot high is strictly higher. A pivot is confirmed at bar p+right (no look-ahead). ' +
      'For each pivot compare with the previous pivot of the same kind at q, if rangeMin <= p-q <= rangeMax: bullish when low[p] < low[q] and RSI[p] > RSI[q]; bearish when high[p] > high[q] and RSI[p] < RSI[q]. The dot sits on the RSI line at the confirmation bar; other bars are null.',
    kind: 'pane',
    params: [intParam('rsiPeriod', 'RSI period', 14, 2, 100), intParam('left', 'Pivot bars left', 5, 1, 50), intParam('right', 'Pivot bars right', 5, 1, 50), intParam('rangeMin', 'Min bars between pivots', 5, 1, 200), intParam('rangeMax', 'Max bars between pivots', 60, 1, 400)],
    outputs: [lineOut('rsi', 'RSI', 0), { key: 'bullish', label: 'Bullish divergence', plot: 'dots', colorSlot: 1 }, { key: 'bearish', label: 'Bearish divergence', plot: 'dots', colorSlot: 2 }],
    levels: [
      { value: 70, label: '70' },
      { value: 30, label: '30' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'Pivot/range logic follows the TradingView built-in "Divergence Indicator" (RSI pivots, lookback left/right, range); this is a simplified deterministic version (previous pivot only, strict pivots, price compared at the RSI pivot bar). Hidden divergences are not marked.',
  },
  compute(candles, p) {
    const n = candles.length;
    const rsi = rsiSeries(col(candles, 'close'), p.rsiPeriod);
    const bullish = nulls(n);
    const bearish = nulls(n);
    let lastLow = -1;
    let lastHigh = -1;
    for (let t = 0; t < n; t++) {
      const pv = t - p.right;
      if (pv - p.left < p.rsiPeriod) continue;
      let isLow = true;
      let isHigh = true;
      for (let j = pv - p.left; j <= pv + p.right; j++) {
        if (j === pv) continue;
        if (rsi[j] <= rsi[pv]) isLow = false;
        if (rsi[j] >= rsi[pv]) isHigh = false;
      }
      if (isLow) {
        const d = pv - lastLow;
        if (lastLow >= 0 && d >= p.rangeMin && d <= p.rangeMax && candles[pv].low < candles[lastLow].low && rsi[pv] > rsi[lastLow]) bullish[t] = rsi[t];
        lastLow = pv;
      }
      if (isHigh) {
        const d = pv - lastHigh;
        if (lastHigh >= 0 && d >= p.rangeMin && d <= p.rangeMax && candles[pv].high > candles[lastHigh].high && rsi[pv] < rsi[lastHigh]) bearish[t] = rsi[t];
        lastHigh = pv;
      }
    }
    return { rsi, bullish, bearish };
  },
  warmup(p) {
    const first = p.rsiPeriod + p.left + p.rangeMin + p.right;
    return { rsi: p.rsiPeriod, bullish: first, bearish: first };
  },
  describe: (p) => `RSI Divergence(RSI ${p.rsiPeriod}, pivots ${p.left}/${p.right}, range ${p.rangeMin}-${p.rangeMax})`,
};

export const ENTRIES = [
  bopEntry, bullBearEntry, cmoEntry, connorsEntry, coppockEntry, fisherEntry, kstEntry, pmoEntry, ppoEntry, specialKEntry, rciEntry, rciRibbonEntry,
  rvgiEntry, smiErgodicEntry, smiErgodicOscEntry, stochMomEntry, trixEntry, tsiEntry, uoEntry, woodiesEntry, dpoEntry, gapsEntry, rsiDivEntry,
];

export const ALIASES = {
  'Balance%1of%1Power': 'bop',
  'Bull%Bear%Power': 'bull_bear_power',
  Chande_Momentum_Oscillator: 'cmo',
  Connors_RSI: 'connors_rsi',
  'Coppock%1Curve': 'coppock',
  Fisher_Transform: 'fisher',
  Know_Sure_Thing: 'kst',
  Price_Momentum_Oscillator: 'pmo',
  Price_Oscillator: 'ppo',
  Prings_Special_K: 'special_k',
  Rank_Correlation_Index: 'rci',
  RCI_Ribbon: 'rci_ribbon',
  Relative_Vigor_Index: 'rvgi',
  RSI_Divergence: 'rsi_divergence',
  SMI_Ergodic_Indicator: 'smi_ergodic',
  SMI_Ergodic_Oscillator: 'smi_ergodic_osc',
  Stochastic_Momentum_Index: 'stochastic_momentum',
  TRIX: 'trix',
  True_Strength_Index: 'tsi',
  Ultimate_Oscillator: 'ultimate_oscillator',
  Woodies_CCI: 'woodies_cci',
  DPO: 'dpo',
  Gaps: 'gaps',
};

export const HIDDEN = {
  Rob_Booker_Knoxville_Divergence: 'No authoritative public specification could be verified: the original Pine script combines momentum(20) and RSI(14) pivots with rules that are not documented by an official source, so it cannot be tested against a reference.',
  Rob_Booker_Reversal: 'Proprietary Rob Booker indicator with no published, verifiable definition.',
  Correlation_Coeff: 'Needs a second symbol (correlation of the close with another series); the library only receives one symbol\'s OHLCV.',
  Technical_Ratings: 'TradingView\'s composite buy/sell rating is proprietary and has no exact public definition (which oscillators, weights and thresholds are not published).',
};
