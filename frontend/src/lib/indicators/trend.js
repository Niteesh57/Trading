import { sma, ema, wma, highest, lowest, atr, nulls } from './math.js';
import { intParam, floatParam, sourceParam, getSource, col, fmtNum } from './util.js';

const maEntry = ({ id, name, shortName, fn, formula, reference, defaultPeriod, colorSlot }) => ({
  def: {
    id,
    name,
    shortName,
    category: 'Trend',
    description: `${name} of the selected price source.`,
    formula,
    kind: 'overlay',
    params: [intParam('period', 'Period', defaultPeriod, 1, 500), sourceParam()],
    outputs: [{ key: 'value', label: shortName, plot: 'line', colorSlot }],
    supports: null,
    reference,
  },
  compute: (candles, p) => ({ value: fn(getSource(candles, p.source), p.period) }),
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `${shortName}(${p.period}) of ${p.source}`,
});

const smaEntry = maEntry({
  id: 'sma',
  name: 'Simple Moving Average',
  shortName: 'SMA',
  fn: sma,
  defaultPeriod: 20,
  colorSlot: 0,
  formula: 'SMA[i] = (x[i] + x[i-1] + ... + x[i-n+1]) / n. First value at bar n (n-1 leading nulls).',
  reference: 'Standard arithmetic mean; identical to TA-Lib SMA / TradingView ta.sma.',
});

const emaEntry = maEntry({
  id: 'ema',
  name: 'Exponential Moving Average',
  shortName: 'EMA',
  fn: ema,
  defaultPeriod: 20,
  colorSlot: 1,
  formula: 'EMA[i] = a*x[i] + (1-a)*EMA[i-1], a = 2/(n+1). Seeded with the SMA of the first n values (n-1 leading nulls).',
  reference: 'TA-Lib EMA convention (SMA seed). TradingView seeds its EMA differently, so the first bars can differ slightly.',
});

const wmaEntry = maEntry({
  id: 'wma',
  name: 'Weighted Moving Average',
  shortName: 'WMA',
  fn: wma,
  defaultPeriod: 20,
  colorSlot: 2,
  formula: 'WMA[i] = (n*x[i] + (n-1)*x[i-1] + ... + 1*x[i-n+1]) / (n(n+1)/2).',
  reference: 'Linearly weighted moving average; identical to TA-Lib WMA / TradingView ta.wma.',
});

const supertrendEntry = {
  def: {
    id: 'supertrend',
    name: 'Supertrend',
    shortName: 'Supertrend',
    category: 'Trend',
    description: 'ATR-based trailing band that flips between support (uptrend) and resistance (downtrend).',
    formula:
      'basicUpper = (H+L)/2 + m*ATR(n), basicLower = (H+L)/2 - m*ATR(n) (ATR = Wilder). finalUpper only moves down unless the previous close was above it; ' +
      'finalLower only moves up unless the previous close was below it. Uptrend (+1) line = finalLower; downtrend (-1) line = finalUpper. ' +
      'Flips to +1 when close > finalUpper, to -1 when close < finalLower. First bar starts in a downtrend.',
    kind: 'overlay',
    params: [intParam('period', 'ATR period', 10, 1, 200), floatParam('multiplier', 'Multiplier', 3, 0.1, 20, 0.1)],
    outputs: [
      { key: 'line', label: 'Supertrend', plot: 'line', colorSlot: 3 },
      { key: 'direction', label: 'Direction (+1 up / -1 down)', plot: 'line', colorSlot: 4 },
    ],
    supports: null,
    reference: 'Olivier Seban; TradingView ta.supertrend (ATR via Wilder RMA, band clamping as in Pine reference).',
  },
  compute(candles, p) {
    const n = candles.length;
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const a = atr(high, low, close, p.period);
    const line = nulls(n);
    const direction = nulls(n);
    const s = p.period - 1;
    let fu = 0;
    let fl = 0;
    let dir = -1;
    for (let i = s; i < n; i++) {
      const hl2 = (high[i] + low[i]) / 2;
      const bu = hl2 + p.multiplier * a[i];
      const bl = hl2 - p.multiplier * a[i];
      if (i === s) {
        fu = bu;
        fl = bl;
        dir = -1;
      } else {
        const pfu = fu;
        const pfl = fl;
        fu = bu < pfu || close[i - 1] > pfu ? bu : pfu;
        fl = bl > pfl || close[i - 1] < pfl ? bl : pfl;
        if (dir === -1) dir = close[i] > fu ? 1 : -1;
        else dir = close[i] < fl ? -1 : 1;
      }
      line[i] = dir === 1 ? fl : fu;
      direction[i] = dir;
    }
    return { line, direction };
  },
  warmup: (p) => ({ line: p.period - 1, direction: p.period - 1 }),
  describe: (p) => `Supertrend(${p.period}, ${fmtNum(p.multiplier)})`,
};

const psarEntry = {
  def: {
    id: 'psar',
    name: 'Parabolic SAR',
    shortName: 'PSAR',
    category: 'Trend',
    description: 'Stop-and-reverse trailing stop that accelerates toward price.',
    formula:
      'SAR[i] = SAR[i-1] + AF*(EP - SAR[i-1]); in an uptrend SAR is capped at the lows of the previous two bars (mirror for downtrend). ' +
      'EP = extreme price of the current trend, AF starts at `start`, grows by `increment` on every new EP up to `max`. ' +
      'Reverses when price crosses SAR (SAR becomes the old EP, AF resets). Initial trend: up if close[1] >= close[0]. First value at bar 1.',
    kind: 'overlay',
    params: [
      floatParam('start', 'Start AF', 0.02, 0.001, 1, 0.001),
      floatParam('increment', 'AF increment', 0.02, 0.001, 1, 0.001),
      floatParam('max', 'Max AF', 0.2, 0.01, 1, 0.01),
    ],
    outputs: [{ key: 'value', label: 'SAR', plot: 'dots', colorSlot: 2 }],
    supports: null,
    reference: 'Wilder 1978, "New Concepts in Technical Trading Systems". Initial-trend choice differs between vendors, so the first bars may differ.',
  },
  compute(candles, p) {
    const n = candles.length;
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const out = nulls(n);
    if (n < 2) return { value: out };
    let long = close[1] >= close[0];
    let sar = long ? Math.min(low[0], low[1]) : Math.max(high[0], high[1]);
    let ep = long ? Math.max(high[0], high[1]) : Math.min(low[0], low[1]);
    let af = p.start;
    out[1] = sar;
    for (let i = 2; i < n; i++) {
      let next = sar + af * (ep - sar);
      if (long) next = Math.min(next, low[i - 1], low[i - 2]);
      else next = Math.max(next, high[i - 1], high[i - 2]);
      if (long && low[i] < next) {
        long = false;
        next = ep;
        ep = low[i];
        af = p.start;
      } else if (!long && high[i] > next) {
        long = true;
        next = ep;
        ep = high[i];
        af = p.start;
      } else if (long && high[i] > ep) {
        ep = high[i];
        af = Math.min(af + p.increment, p.max);
      } else if (!long && low[i] < ep) {
        ep = low[i];
        af = Math.min(af + p.increment, p.max);
      }
      sar = next;
      out[i] = sar;
    }
    return { value: out };
  },
  warmup: () => ({ value: 1 }),
  describe: (p) => `Parabolic SAR(${p.start}, ${p.increment}, ${p.max})`,
};

const ICHIMOKU_DISPLACEMENT = 26;

const ichimokuEntry = {
  def: {
    id: 'ichimoku',
    name: 'Ichimoku Cloud',
    shortName: 'Ichimoku',
    category: 'Trend',
    description: 'Five-line trend system. Arrays are aligned to the candles; spanA/spanB must be PLOTTED 26 bars to the right and chikou 26 bars to the left (see `displacement`).',
    formula:
      'Tenkan = (HH(9)+LL(9))/2. Kijun = (HH(26)+LL(26))/2. SpanA[i] = (Tenkan[i]+Kijun[i])/2, plotted at bar i+26. ' +
      'SpanB[i] = (HH(52)+LL(52))/2, plotted at bar i+26. Chikou[i] = close[i], plotted at bar i-26. ' +
      'Output arrays hold the undisplaced value at the bar it was computed; the chart applies `displacement`.',
    kind: 'overlay',
    params: [
      intParam('tenkan', 'Conversion line', 9, 1, 200),
      intParam('kijun', 'Base line', 26, 1, 300),
      intParam('spanB', 'Leading span B', 52, 1, 500),
    ],
    outputs: [
      { key: 'tenkan', label: 'Tenkan-sen', plot: 'line', colorSlot: 0 },
      { key: 'kijun', label: 'Kijun-sen', plot: 'line', colorSlot: 1 },
      { key: 'spanA', label: 'Senkou Span A', plot: 'line', colorSlot: 2, displacement: ICHIMOKU_DISPLACEMENT },
      { key: 'spanB', label: 'Senkou Span B', plot: 'line', colorSlot: 3, displacement: ICHIMOKU_DISPLACEMENT },
      { key: 'chikou', label: 'Chikou Span', plot: 'line', colorSlot: 4, lineStyle: 'dotted', displacement: -ICHIMOKU_DISPLACEMENT },
    ],
    supports: null,
    reference: 'Goichi Hosoda; TradingView/StockCharts defaults 9/26/52 with 26-bar displacement.',
  },
  compute(candles, p) {
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const mid = (per) => {
      const hh = highest(high, per);
      const ll = lowest(low, per);
      return hh.map((v, i) => (v === null ? null : (v + ll[i]) / 2));
    };
    const tenkan = mid(p.tenkan);
    const kijun = mid(p.kijun);
    const spanA = tenkan.map((t, i) => (t === null || kijun[i] === null ? null : (t + kijun[i]) / 2));
    const spanB = mid(p.spanB);
    return { tenkan, kijun, spanA, spanB, chikou: close.slice() };
  },
  warmup: (p) => ({
    tenkan: p.tenkan - 1,
    kijun: p.kijun - 1,
    spanA: Math.max(p.tenkan, p.kijun) - 1,
    spanB: p.spanB - 1,
    chikou: 0,
  }),
  describe: (p) => `Ichimoku(${p.tenkan}, ${p.kijun}, ${p.spanB})`,
};

export const TREND_ENTRIES = [smaEntry, emaEntry, wmaEntry, supertrendEntry, psarEntry, ichimokuEntry];
