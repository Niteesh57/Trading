import { sma, ema, stdev, highest, lowest, atr } from './math.js';
import { intParam, floatParam, sourceParam, getSource, col, fmtNum } from './util.js';

const bollingerEntry = {
  def: {
    id: 'bollinger',
    name: 'Bollinger Bands',
    shortName: 'BB',
    category: 'Bands & Channels',
    description: 'SMA basis with bands a number of standard deviations above and below.',
    formula: 'basis = SMA(source, n); upper/lower = basis ± k * σ, σ = POPULATION standard deviation (divide by n) of the last n values.',
    kind: 'overlay',
    params: [intParam('period', 'Period', 20, 2, 500), floatParam('multiplier', 'Std dev multiplier', 2, 0.1, 10, 0.1), sourceParam()],
    outputs: [
      { key: 'upper', label: 'Upper', plot: 'line', colorSlot: 0 },
      { key: 'basis', label: 'Basis', plot: 'line', colorSlot: 1, lineStyle: 'dashed' },
      { key: 'lower', label: 'Lower', plot: 'line', colorSlot: 0 },
    ],
    supports: null,
    reference: 'John Bollinger; TradingView ta.bb (population std). TA-Lib BBANDS also uses population std.',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const basis = sma(src, p.period);
    const sd = stdev(src, p.period);
    return {
      upper: basis.map((b, i) => (b === null ? null : b + p.multiplier * sd[i])),
      basis,
      lower: basis.map((b, i) => (b === null ? null : b - p.multiplier * sd[i])),
    };
  },
  warmup: (p) => ({ upper: p.period - 1, basis: p.period - 1, lower: p.period - 1 }),
  describe: (p) => `Bollinger Bands(${p.period}, ${fmtNum(p.multiplier)}) on ${p.source}`,
};

const keltnerEntry = {
  def: {
    id: 'keltner',
    name: 'Keltner Channels',
    shortName: 'KC',
    category: 'Bands & Channels',
    description: 'EMA basis with bands a multiple of ATR above and below (TradingView default: EMA 20, ATR 10, ×2).',
    formula: 'basis = EMA(close, n); upper/lower = basis ± k * ATR(m), ATR = Wilder. Defaults n=20, m=10, k=2.',
    kind: 'overlay',
    params: [
      intParam('period', 'EMA period', 20, 1, 500),
      intParam('atrPeriod', 'ATR period', 10, 1, 500),
      floatParam('multiplier', 'ATR multiplier', 2, 0.1, 10, 0.1),
    ],
    outputs: [
      { key: 'upper', label: 'Upper', plot: 'line', colorSlot: 2 },
      { key: 'basis', label: 'Basis', plot: 'line', colorSlot: 3, lineStyle: 'dashed' },
      { key: 'lower', label: 'Lower', plot: 'line', colorSlot: 2 },
    ],
    supports: null,
    reference: 'Chester Keltner / Linda Raschke variant with EMA basis and ATR width, as TradingView ta.kc defaults (EMA 20, ATR 10, 2.0). The original used SMA of typical price and a 10-bar range.',
  },
  compute(candles, p) {
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const basis = ema(close, p.period);
    const a = atr(high, low, close, p.atrPeriod);
    const both = (i) => basis[i] !== null && a[i] !== null;
    return {
      upper: basis.map((b, i) => (both(i) ? b + p.multiplier * a[i] : null)),
      basis: basis.map((b, i) => (both(i) ? b : null)),
      lower: basis.map((b, i) => (both(i) ? b - p.multiplier * a[i] : null)),
    };
  },
  warmup(p) {
    const w = Math.max(p.period, p.atrPeriod) - 1;
    return { upper: w, basis: w, lower: w };
  },
  describe: (p) => `Keltner Channels(EMA ${p.period}, ATR ${p.atrPeriod}, ${fmtNum(p.multiplier)})`,
};

const donchianEntry = {
  def: {
    id: 'donchian',
    name: 'Donchian Channels',
    shortName: 'DC',
    category: 'Bands & Channels',
    description: 'Highest high and lowest low of the last n bars, including the current bar.',
    formula: 'upper = max(high, n); lower = min(low, n); basis = (upper + lower) / 2. Window includes the current bar.',
    kind: 'overlay',
    params: [intParam('period', 'Period', 20, 1, 500)],
    outputs: [
      { key: 'upper', label: 'Upper', plot: 'line', colorSlot: 4 },
      { key: 'basis', label: 'Basis', plot: 'line', colorSlot: 3, lineStyle: 'dashed' },
      { key: 'lower', label: 'Lower', plot: 'line', colorSlot: 4 },
    ],
    supports: null,
    reference: 'Richard Donchian; TradingView ta.donchian (current bar included).',
  },
  compute(candles, p) {
    const upper = highest(col(candles, 'high'), p.period);
    const lower = lowest(col(candles, 'low'), p.period);
    return { upper, basis: upper.map((u, i) => (u === null ? null : (u + lower[i]) / 2)), lower };
  },
  warmup: (p) => ({ upper: p.period - 1, basis: p.period - 1, lower: p.period - 1 }),
  describe: (p) => `Donchian Channels(${p.period})`,
};

const atrEntry = {
  def: {
    id: 'atr',
    name: 'Average True Range',
    shortName: 'ATR',
    category: 'Volatility',
    description: 'Wilder-smoothed average of the true range, in price units.',
    formula: 'TR = max(H-L, |H-prevC|, |L-prevC|), TR[0] = H-L. ATR[n-1] = SMA(TR, n); ATR[i] = (ATR[i-1]*(n-1) + TR[i]) / n.',
    kind: 'pane',
    params: [intParam('period', 'Period', 14, 1, 200)],
    outputs: [{ key: 'value', label: 'ATR', plot: 'line', colorSlot: 3 }],
    supports: null,
    reference: 'Wilder 1978. TA-Lib ATR skips TR on bar 0 (its first value is one bar later); here TR[0] = high-low per the shared contract, so the first values differ slightly from TA-Lib.',
  },
  compute: (candles, p) => ({ value: atr(col(candles, 'high'), col(candles, 'low'), col(candles, 'close'), p.period) }),
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `ATR(${p.period})`,
};

export const VOLATILITY_ENTRIES = [bollingerEntry, keltnerEntry, donchianEntry, atrEntry];
