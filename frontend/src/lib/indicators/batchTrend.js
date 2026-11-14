/**
 * Batch module: moving-average family migrated from the legacy engine (src/utils/indicatorsEngine.js) into the tested library.
 * The legacy maths were not reused: KAMA / LSMA / McGinley were plain EMAs there, TWAP was an SMA, Median was only a snapshot.
 *
 * Exports: ENTRIES (same shape as TREND_ENTRIES), ALIASES ({ legacyId: newId }), HIDDEN ({ legacyId: reason }).
 * Reference values: tests/reference/make_reference_batch_trend.py -> fixtures_batch_trend.json.
 */
import { sma, ema, wma, rma, nulls, firstValid } from './math.js';
import { intParam, floatParam, sourceParam, getSource, fmtNum } from './util.js';
import { INTRADAY_INTERVALS } from '../timeframes.js';

const MA_TYPES = ['SMA', 'EMA', 'WMA'];
const maByType = { SMA: sma, EMA: ema, WMA: wma };
const typeParam = (def = 'SMA') => ({ key: 'type', label: 'MA type', default: def, type: 'select', options: MA_TYPES });

/** Pointwise a - b (or any binary op); null if either side is null. */
const zip2 = (a, b, f) => a.map((v, i) => (v === null || b[i] === null ? null : f(v, b[i])));

/* ---------------------------------------------------------------- ALMA */

/** weights w_j = exp(-(j - m)^2 / (2 s^2)), j = 0 (oldest) .. n-1 (newest), m = offset*(n-1), s = n/sigma, normalised to sum 1. */
function almaWeights(n, offset, sigma) {
  const m = offset * (n - 1);
  const s = n / sigma;
  const w = [];
  let sum = 0;
  for (let j = 0; j < n; j++) {
    const v = Math.exp(-((j - m) ** 2) / (2 * s * s));
    w.push(v);
    sum += v;
  }
  if (!(sum > 0)) throw new Error('ALMA weights underflowed; lower sigma or change offset.');
  return w.map((v) => v / sum);
}

const almaEntry = {
  def: {
    id: 'alma',
    name: 'Arnaud Legoux Moving Average',
    shortName: 'ALMA',
    category: 'Trend',
    description: 'Moving average whose weights follow a Gaussian curve; the offset moves the peak towards the newest bar, sigma sets its width.',
    formula:
      'ALMA[i] = sum_j w_j * x[i-n+1+j], j = 0..n-1 (j = n-1 is the newest bar). w_j = exp(-(j-m)^2 / (2 s^2)) / sum(w), m = offset*(n-1), s = n/sigma. ' +
      'Weights sum to 1. First value at bar n (n-1 leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Window', 9, 1, 500), floatParam('offset', 'Offset', 0.85, 0, 1, 0.01), floatParam('sigma', 'Sigma', 6, 0.1, 30, 0.1), sourceParam()],
    outputs: [{ key: 'value', label: 'ALMA', plot: 'line', colorSlot: 0 }],
    supports: null,
    reference: 'Arnaud Legoux & Dimitrios Kouzis-Loukas (2009); same weights as TradingView ta.alma.',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const w = almaWeights(p.period, p.offset, p.sigma);
    const out = nulls(x.length);
    for (let i = p.period - 1; i < x.length; i++) {
      let s = 0;
      for (let j = 0; j < p.period; j++) s += w[j] * x[i - p.period + 1 + j];
      out[i] = s;
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `ALMA(${p.period}, ${fmtNum(p.offset)}, ${fmtNum(p.sigma)}) of ${p.source}`,
};

/* ---------------------------------------------------------------- DEMA / TEMA */

const demaEntry = {
  def: {
    id: 'dema',
    name: 'Double Exponential Moving Average',
    shortName: 'DEMA',
    category: 'Trend',
    description: 'Lag-reduced EMA built from an EMA and an EMA of that EMA.',
    formula: 'DEMA = 2*EMA(x, n) - EMA(EMA(x, n), n). Both EMAs are SMA-seeded, so the first value is at bar 2(n-1)+1 (2(n-1) leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Period', 20, 1, 300), sourceParam()],
    outputs: [{ key: 'value', label: 'DEMA', plot: 'line', colorSlot: 1 }],
    supports: null,
    reference: 'Patrick Mulloy (1994); TA-Lib DEMA (SMA-seeded EMAs). TradingView seeds its EMA differently, so early bars can differ.',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const e1 = ema(x, p.period);
    const e2 = ema(e1, p.period);
    return { value: zip2(e1, e2, (a, b) => 2 * a - b) };
  },
  warmup: (p) => ({ value: 2 * (p.period - 1) }),
  describe: (p) => `DEMA(${p.period}) of ${p.source}`,
};

const temaEntry = {
  def: {
    id: 'tema',
    name: 'Triple Exponential Moving Average',
    shortName: 'TEMA',
    category: 'Trend',
    description: 'Further lag-reduced EMA built from three cascaded EMAs.',
    formula: 'TEMA = 3*EMA1 - 3*EMA2 + EMA3 with EMA1 = EMA(x, n), EMA2 = EMA(EMA1, n), EMA3 = EMA(EMA2, n), all SMA-seeded. First value at 3(n-1) (3(n-1) leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Period', 20, 1, 200), sourceParam()],
    outputs: [{ key: 'value', label: 'TEMA', plot: 'line', colorSlot: 2 }],
    supports: null,
    reference: 'Patrick Mulloy (1994); TA-Lib TEMA (SMA-seeded EMAs).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const e1 = ema(x, p.period);
    const e2 = ema(e1, p.period);
    const e3 = ema(e2, p.period);
    return { value: e3.map((v, i) => (v === null ? null : 3 * e1[i] - 3 * e2[i] + v)) };
  },
  warmup: (p) => ({ value: 3 * (p.period - 1) }),
  describe: (p) => `TEMA(${p.period}) of ${p.source}`,
};

/* ---------------------------------------------------------------- Hull */

const hullEntry = {
  def: {
    id: 'hull_ma',
    name: 'Hull Moving Average',
    shortName: 'HMA',
    category: 'Trend',
    description: 'Fast, smooth moving average made of weighted moving averages.',
    formula:
      'HMA = WMA(2*WMA(x, floor(n/2)) - WMA(x, n), round(sqrt(n))). First value at bar n-1 + round(sqrt(n))-1 (that many leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Period', 9, 2, 500), sourceParam()],
    outputs: [{ key: 'value', label: 'HMA', plot: 'line', colorSlot: 3 }],
    supports: null,
    reference: 'Alan Hull (2005); TradingView ta.hma (floor(n/2), round(sqrt(n))).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const half = wma(x, Math.floor(p.period / 2));
    const full = wma(x, p.period);
    const raw = zip2(half, full, (a, b) => 2 * a - b);
    return { value: wma(raw, Math.round(Math.sqrt(p.period))) };
  },
  warmup: (p) => ({ value: p.period - 1 + Math.round(Math.sqrt(p.period)) - 1 }),
  describe: (p) => `Hull MA(${p.period}) of ${p.source}`,
};

/* ---------------------------------------------------------------- KAMA */

const kamaEntry = {
  def: {
    id: 'kama',
    name: "Kaufman's Adaptive Moving Average",
    shortName: 'KAMA',
    category: 'Trend',
    description: 'Moving average that speeds up in trending markets and slows down in noisy ones, using the efficiency ratio.',
    formula:
      'ER[i] = |x[i]-x[i-n]| / sum_{k=i-n+1..i} |x[k]-x[k-1]| (0 if the denominator is 0). sc = (ER*(2/(fast+1) - 2/(slow+1)) + 2/(slow+1))^2. ' +
      'KAMA[i] = KAMA[i-1] + sc*(x[i] - KAMA[i-1]); the recursion starts from KAMA[n-1] = x[n-1], so the first value is at bar n (n leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Efficiency period', 10, 1, 200), intParam('fast', 'Fast period', 2, 1, 100), intParam('slow', 'Slow period', 30, 2, 500), sourceParam()],
    outputs: [{ key: 'value', label: 'KAMA', plot: 'line', colorSlot: 4 }],
    supports: null,
    reference: 'Perry Kaufman, "Smarter Trading" (1995); TA-Lib KAMA seeding (previous price at index n-1).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const n = p.period;
    const out = nulls(x.length);
    if (x.length <= n) return { value: out };
    const fastSc = 2 / (p.fast + 1);
    const slowSc = 2 / (p.slow + 1);
    let prev = x[n - 1];
    for (let i = n; i < x.length; i++) {
      let vol = 0;
      for (let k = i - n + 1; k <= i; k++) vol += Math.abs(x[k] - x[k - 1]);
      const er = vol === 0 ? 0 : Math.abs(x[i] - x[i - n]) / vol;
      const sc = (er * (fastSc - slowSc) + slowSc) ** 2;
      prev += sc * (x[i] - prev);
      out[i] = prev;
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `KAMA(${p.period}, ${p.fast}, ${p.slow}) of ${p.source}`,
};

/* ---------------------------------------------------------------- Linear regression family */

/** Least-squares line over the window x[i-n+1..i] with abscissa 0..n-1. Returns { mean, slope, fitAt(x), resid }. */
function fitWindow(x, i, n) {
  const xm = (n - 1) / 2;
  let ym = 0;
  for (let j = 0; j < n; j++) ym += x[i - n + 1 + j];
  ym /= n;
  let sxy = 0;
  let sxx = 0;
  for (let j = 0; j < n; j++) {
    sxy += (j - xm) * (x[i - n + 1 + j] - ym);
    sxx += (j - xm) ** 2;
  }
  const slope = sxy / sxx;
  return { slope, at: (t) => ym + slope * (t - xm), xm, ym };
}

const lsmaEntry = {
  def: {
    id: 'lsma',
    name: 'Least Squares Moving Average',
    shortName: 'LSMA',
    category: 'Trend',
    description: 'End point of the least-squares regression line fitted to the last n bars (a.k.a. moving linear regression / TSF).',
    formula:
      'Fit y = a + b*t on t = 0..n-1 over x[i-n+1..i] by ordinary least squares. LSMA[i] = a + b*(n-1-offset). offset 0 = value at the newest bar. ' +
      'First value at bar n (n-1 leading nulls). A perfect straight line is reproduced exactly.',
    kind: 'overlay',
    params: [intParam('period', 'Length', 25, 2, 500), intParam('offset', 'Offset', 0, -100, 100), sourceParam()],
    outputs: [{ key: 'value', label: 'LSMA', plot: 'line', colorSlot: 0 }],
    supports: null,
    reference: 'Least squares regression; TradingView ta.linreg(source, length, offset).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const out = nulls(x.length);
    for (let i = p.period - 1; i < x.length; i++) out[i] = fitWindow(x, i, p.period).at(p.period - 1 - p.offset);
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `LSMA(${p.period}, offset ${p.offset}) of ${p.source}`,
};

const linearRegressionEntry = {
  def: {
    id: 'linear_regression',
    name: 'Linear Regression Channel',
    shortName: 'LinReg',
    category: 'Trend',
    description: 'Rolling least-squares regression value with an upper and lower band at a multiple of the residual standard deviation.',
    formula:
      'basis[i] = regression line value at the newest bar of x[i-n+1..i]. dev = population standard deviation (divide by n) of the residuals x - line over the same window. ' +
      'upper = basis + deviation*dev, lower = basis - deviation*dev. First value at bar n (n-1 leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Length', 100, 2, 500), floatParam('deviation', 'Deviation', 2, 0.1, 10, 0.1), sourceParam()],
    outputs: [
      { key: 'upper', label: 'Upper', plot: 'line', colorSlot: 2, lineStyle: 'dashed' },
      { key: 'basis', label: 'Regression', plot: 'line', colorSlot: 0 },
      { key: 'lower', label: 'Lower', plot: 'line', colorSlot: 3, lineStyle: 'dashed' },
    ],
    supports: null,
    reference:
      'Regression channel as drawn by the TradingView Linear Regression tool (band = k * standard deviation of residuals). ' +
      'Deviation: bands use the rolling window ending at each bar (not one fixed fit), so every value is causal.',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const n = p.period;
    const upper = nulls(x.length);
    const basis = nulls(x.length);
    const lower = nulls(x.length);
    for (let i = n - 1; i < x.length; i++) {
      const fit = fitWindow(x, i, n);
      let sq = 0;
      for (let j = 0; j < n; j++) sq += (x[i - n + 1 + j] - fit.at(j)) ** 2;
      const b = fit.at(n - 1);
      const d = p.deviation * Math.sqrt(sq / n);
      basis[i] = b;
      upper[i] = b + d;
      lower[i] = b - d;
    }
    return { upper, basis, lower };
  },
  warmup: (p) => ({ upper: p.period - 1, basis: p.period - 1, lower: p.period - 1 }),
  describe: (p) => `Linear Regression(${p.period}, ${fmtNum(p.deviation)}) of ${p.source}`,
};

/* ---------------------------------------------------------------- McGinley */

const mcginleyEntry = {
  def: {
    id: 'mcginley',
    name: 'McGinley Dynamic',
    shortName: 'MD',
    category: 'Trend',
    description: 'Self-adjusting moving average that tracks price more closely in fast markets and avoids whipsaws.',
    formula:
      'MD[i] = MD[i-1] + (x[i] - MD[i-1]) / (k * n * (x[i]/MD[i-1])^4). Seeded with the SMA-seeded EMA(n) at bar n-1 (the first value), then recursive. ' +
      'Needs positive prices. n-1 leading nulls.',
    kind: 'overlay',
    params: [intParam('period', 'Length', 14, 2, 500), floatParam('k', 'Constant k', 0.6, 0.5, 2, 0.05), sourceParam()],
    outputs: [{ key: 'value', label: 'McGinley', plot: 'line', colorSlot: 1 }],
    supports: null,
    reference: 'John R. McGinley (1990); k = 0.6 as recommended by McGinley. Seed differs from vendors that start at the first price.',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const out = nulls(x.length);
    const seed = ema(x, p.period);
    const s = firstValid(seed);
    if (s < 0) return { value: out };
    out[s] = seed[s];
    for (let i = s + 1; i < x.length; i++) {
      const prev = out[i - 1];
      if (!(x[i] > 0) || !(prev > 0)) throw new Error('McGinley Dynamic needs strictly positive prices.');
      out[i] = prev + (x[i] - prev) / (p.k * p.period * (x[i] / prev) ** 4);
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `McGinley Dynamic(${p.period}, k=${fmtNum(p.k)}) of ${p.source}`,
};

/* ---------------------------------------------------------------- Median */

const medianEntry = {
  def: {
    id: 'median',
    name: 'Rolling Median',
    shortName: 'Median',
    category: 'Trend',
    description: 'Median of the last n values; ignores outliers that distort an average.',
    formula: 'Median[i] = middle value of the sorted x[i-n+1..i]; for even n the mean of the two middle values. First value at bar n (n-1 leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Length', 20, 1, 500), sourceParam()],
    outputs: [{ key: 'value', label: 'Median', plot: 'line', colorSlot: 3 }],
    supports: null,
    reference: 'Sample median (same as TradingView ta.median).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const out = nulls(x.length);
    const n = p.period;
    for (let i = n - 1; i < x.length; i++) {
      const w = x.slice(i - n + 1, i + 1).sort((a, b) => a - b);
      out[i] = n % 2 === 1 ? w[(n - 1) / 2] : (w[n / 2 - 1] + w[n / 2]) / 2;
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Median(${p.period}) of ${p.source}`,
};

/* ---------------------------------------------------------------- SMMA */

const smmaEntry = {
  def: {
    id: 'smma',
    name: 'Smoothed Moving Average',
    shortName: 'SMMA',
    category: 'Trend',
    description: 'Wilder-style smoothed moving average (RMA): a slow EMA with alpha = 1/n.',
    formula: 'SMMA[i] = (SMMA[i-1]*(n-1) + x[i]) / n, seeded with the SMA of the first n values (n-1 leading nulls).',
    kind: 'overlay',
    params: [intParam('period', 'Length', 7, 1, 500), sourceParam()],
    outputs: [{ key: 'value', label: 'SMMA', plot: 'line', colorSlot: 2 }],
    supports: null,
    reference: 'Wilder RMA = SMMA; TradingView ta.rma / ta.smma (TradingView seeds with the SMA too, via ta.sma on the first bar).',
  },
  compute: (candles, p) => ({ value: rma(getSource(candles, p.source), p.period) }),
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `SMMA(${p.period}) of ${p.source}`,
};

/* ---------------------------------------------------------------- TWAP */

const NY_TZ = 'America/New_York';
let nyFormatter = null;
const dayCache = new Map();
function newYorkDate(unixSeconds) {
  const bucket = Math.floor(unixSeconds / 3600);
  let hit = dayCache.get(bucket);
  if (hit === undefined) {
    nyFormatter ??= new Intl.DateTimeFormat('en-CA', { timeZone: NY_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
    hit = nyFormatter.format(new Date(bucket * 3600 * 1000));
    if (dayCache.size > 50000) dayCache.clear();
    dayCache.set(bucket, hit);
  }
  return hit;
}

const twapEntry = {
  def: {
    id: 'twap',
    name: 'TWAP (session)',
    shortName: 'TWAP',
    category: 'Trend',
    description: 'Time-weighted average price: the plain average of the source over all bars since the start of the US/Eastern trading day.',
    formula: 'TWAP[i] = (x[d] + x[d+1] + ... + x[i]) / (i - d + 1), d = first bar of the America/New_York calendar date of bar i. Every bar has equal weight (no volume).',
    kind: 'overlay',
    params: [{ ...sourceParam(), default: 'hlc3' }],
    outputs: [{ key: 'value', label: 'TWAP', plot: 'line', colorSlot: 4 }],
    supports: { intervals: INTRADAY_INTERVALS.slice(), note: 'TWAP restarts every trading day, so it only works on intraday intervals.' },
    reference: 'Session-anchored TWAP as in the TradingView TWAP indicator (default source hlc3); day boundary taken in America/New_York.',
  },
  compute(candles, p, ctx) {
    if (ctx?.interval && !INTRADAY_INTERVALS.includes(String(ctx.interval).toLowerCase())) {
      throw new Error(`TWAP is session-anchored and needs an intraday interval, got "${ctx.interval}".`);
    }
    const x = getSource(candles, p.source);
    const out = nulls(candles.length);
    let day = null;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < candles.length; i++) {
      const t = candles[i].time;
      if (typeof t !== 'number' || !Number.isFinite(t)) throw new Error('TWAP needs numeric (unix seconds) candle times; daily candles with date strings are not supported.');
      const d = newYorkDate(t);
      if (d !== day) {
        day = d;
        sum = 0;
        count = 0;
      }
      sum += x[i];
      count += 1;
      out[i] = sum / count;
    }
    return { value: out };
  },
  warmup: () => ({ value: 0 }),
  describe: (p) => `TWAP (session, reset 00:00 America/New_York) of ${p.source}`,
};

/* ---------------------------------------------------------------- MA Cross */

const maCrossEntry = {
  def: {
    id: 'ma_cross',
    name: 'MA Cross',
    shortName: 'MA Cross',
    category: 'Trend',
    description: 'Fast and slow moving average with a marker on each bar where they cross.',
    formula:
      'fast = MA(x, fastPeriod), slow = MA(x, slowPeriod), MA = SMA | EMA | WMA. cross[i] = fast[i] on bars where sign(fast-slow) changes ' +
      '(fast[i-1] <= slow[i-1] and fast[i] > slow[i], or fast[i-1] >= slow[i-1] and fast[i] < slow[i]); null on every other bar.',
    kind: 'overlay',
    params: [intParam('fast', 'Fast length', 9, 1, 500), intParam('slow', 'Slow length', 21, 2, 500), typeParam('SMA'), sourceParam()],
    outputs: [
      { key: 'fast', label: 'Fast MA', plot: 'line', colorSlot: 0 },
      { key: 'slow', label: 'Slow MA', plot: 'line', colorSlot: 1 },
      { key: 'cross', label: 'Cross', plot: 'dots', colorSlot: 2 },
    ],
    supports: null,
    reference: 'Standard moving-average crossover (TradingView "MA Cross"). `cross` is sparse (null except on cross bars); its leading nulls are at least max(fast, slow).',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    const f = maByType[p.type](x, p.fast);
    const s = maByType[p.type](x, p.slow);
    const cross = nulls(x.length);
    for (let i = 1; i < x.length; i++) {
      if (f[i] === null || s[i] === null || f[i - 1] === null || s[i - 1] === null) continue;
      const up = f[i - 1] <= s[i - 1] && f[i] > s[i];
      const down = f[i - 1] >= s[i - 1] && f[i] < s[i];
      if (up || down) cross[i] = f[i];
    }
    return { fast: f, slow: s, cross };
  },
  warmup: (p) => ({ fast: p.fast - 1, slow: p.slow - 1, cross: Math.max(p.fast, p.slow) }),
  describe: (p) => `MA Cross(${p.type} ${p.fast}/${p.slow}) of ${p.source}`,
};

/* ---------------------------------------------------------------- MA Ribbon */

const RIBBON_DEFAULTS = [20, 30, 40, 50, 60, 70];

const maRibbonEntry = {
  def: {
    id: 'ma_ribbon',
    name: 'Moving Average Ribbon',
    shortName: 'MA Ribbon',
    category: 'Trend',
    description: 'Six moving averages of increasing length drawn together; spacing and ordering show trend strength.',
    formula: 'ma_k = MA(x, length_k) for k = 1..6 with MA = SMA | EMA | WMA (default EMA, lengths 20, 30, 40, 50, 60, 70). Each line has length_k - 1 leading nulls.',
    kind: 'overlay',
    params: [typeParam('EMA'), sourceParam(), ...RIBBON_DEFAULTS.map((d, k) => intParam(`length${k + 1}`, `Length ${k + 1}`, d, 1, 500))],
    outputs: RIBBON_DEFAULTS.map((_, k) => ({ key: `ma${k + 1}`, label: `MA ${k + 1}`, plot: 'line', colorSlot: k % 5 })),
    supports: null,
    reference: 'Moving-average ribbon (TradingView "Moving Average Ribbon"), six lines.',
  },
  compute(candles, p) {
    const x = getSource(candles, p.source);
    return Object.fromEntries(RIBBON_DEFAULTS.map((_, k) => [`ma${k + 1}`, maByType[p.type](x, p[`length${k + 1}`])]));
  },
  warmup: (p) => Object.fromEntries(RIBBON_DEFAULTS.map((_, k) => [`ma${k + 1}`, p[`length${k + 1}`] - 1])),
  describe: (p) => `MA Ribbon(${p.type} ${RIBBON_DEFAULTS.map((_, k) => p[`length${k + 1}`]).join('/')}) of ${p.source}`,
};

export const ENTRIES = [
  almaEntry,
  demaEntry,
  temaEntry,
  hullEntry,
  kamaEntry,
  lsmaEntry,
  linearRegressionEntry,
  mcginleyEntry,
  medianEntry,
  smmaEntry,
  twapEntry,
  maCrossEntry,
  maRibbonEntry,
];

export const ALIASES = {
  Arnaud_Legoux_Moving_Average: 'alma',
  DEMA: 'dema',
  'Hull%1MA': 'hull_ma',
  Kaufmans_Adaptive_Moving_Average: 'kama',
  'Least%1Squares%1Moving%1Average': 'lsma',
  Linear_Regression: 'linear_regression',
  'MA%1Cross': 'ma_cross',
  'McGinley%1Dynamic': 'mcginley',
  Median: 'median',
  'MA%Ribbon': 'ma_ribbon',
  Smoothed_Moving_Average: 'smma',
  TEMA: 'tema',
  TWAP: 'twap',
};

export const HIDDEN = {};
