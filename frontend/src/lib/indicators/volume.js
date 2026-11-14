import { nulls } from './math.js';
import { intParam, col } from './util.js';
import { INTRADAY_INTERVALS } from '../timeframes.js';

const NY_TZ = 'America/New_York';
let nyFormatter = null;
const dayCache = new Map();

/** America/New_York calendar date ('YYYY-MM-DD') for a unix-seconds timestamp. Cached per UTC hour (NY offsets are whole hours). */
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

const vwapEntry = {
  def: {
    id: 'vwap',
    name: 'VWAP (session)',
    shortName: 'VWAP',
    category: 'Volume & Flow',
    description: 'Volume-weighted average price, restarted at the beginning of each US/Eastern calendar day. Needs intraday candles with numeric (unix seconds) times.',
    formula: 'VWAP = Σ(TP * volume) / Σ(volume) accumulated from the first bar of each America/New_York date, TP = (H+L+C)/3. Null while cumulative volume is 0.',
    kind: 'overlay',
    params: [],
    outputs: [{ key: 'value', label: 'VWAP', plot: 'line', colorSlot: 2 }],
    requiresVolume: true,
    supports: { intervals: INTRADAY_INTERVALS.slice(), note: 'VWAP resets every trading day, so it only works on intraday intervals.' },
    reference: 'Session-anchored VWAP as in TradingView ta.vwap (anchor = new session; day boundary taken in America/New_York, which is exact for US equities).',
  },
  compute(candles, p, ctx) {
    if (ctx?.interval && !INTRADAY_INTERVALS.includes(String(ctx.interval).toLowerCase())) {
      throw new Error(`VWAP is session-anchored and needs an intraday interval, got "${ctx.interval}".`);
    }
    const n = candles.length;
    const out = nulls(n);
    let day = null;
    let pv = 0;
    let vol = 0;
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      if (typeof c.time !== 'number' || !Number.isFinite(c.time)) {
        throw new Error('VWAP needs numeric (unix seconds) candle times; daily/weekly candles with date strings are not supported.');
      }
      const d = newYorkDate(c.time);
      if (d !== day) {
        day = d;
        pv = 0;
        vol = 0;
      }
      pv += ((c.high + c.low + c.close) / 3) * c.volume;
      vol += c.volume;
      out[i] = vol > 0 ? pv / vol : null;
    }
    return { value: out };
  },
  warmup: () => ({ value: 0 }),
  describe: () => 'VWAP (session, reset 00:00 America/New_York) of hlc3',
};

const mfiEntry = {
  def: {
    id: 'mfi',
    name: 'Money Flow Index',
    shortName: 'MFI',
    category: 'Volume & Flow',
    description: 'Volume-weighted RSI built from the typical price.',
    formula:
      'TP = (H+L+C)/3; raw flow = TP*volume. Over the last n bars, positive flow = Σ flow where TP rose vs previous bar, negative flow where TP fell (unchanged counts as neither). MFI = 100 * pos / (pos + neg); 50 if both are 0.',
    kind: 'pane',
    params: [intParam('period', 'Period', 14, 2, 200)],
    outputs: [{ key: 'value', label: 'MFI', plot: 'line', colorSlot: 3 }],
    levels: [
      { value: 80, label: 'Overbought' },
      { value: 20, label: 'Oversold' },
    ],
    scale: { min: 0, max: 100 },
    requiresVolume: true,
    supports: null,
    reference: 'Quong & Soudack; TA-Lib MFI (sums, not smoothing).',
  },
  compute(candles, p) {
    const n = candles.length;
    const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
    const out = nulls(n);
    for (let i = p.period; i < n; i++) {
      let pos = 0;
      let neg = 0;
      for (let j = i - p.period + 1; j <= i; j++) {
        const flow = tp[j] * candles[j].volume;
        if (tp[j] > tp[j - 1]) pos += flow;
        else if (tp[j] < tp[j - 1]) neg += flow;
      }
      out[i] = pos + neg === 0 ? 50 : (100 * pos) / (pos + neg);
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `MFI(${p.period}) of hlc3 × volume`,
};

const obvEntry = {
  def: {
    id: 'obv',
    name: 'On-Balance Volume',
    shortName: 'OBV',
    category: 'Volume & Flow',
    description: 'Running total of volume signed by the close-to-close direction.',
    formula: 'OBV[0] = volume[0]; OBV[i] = OBV[i-1] + volume[i] if close > prev close, - volume[i] if close < prev close, unchanged otherwise.',
    kind: 'pane',
    params: [],
    outputs: [{ key: 'value', label: 'OBV', plot: 'line', colorSlot: 0 }],
    requiresVolume: true,
    supports: null,
    reference: 'Joseph Granville; TA-Lib OBV (starts at the first volume, TradingView starts at 0; the shape is identical, offset by volume[0]).',
  },
  compute(candles) {
    const out = nulls(candles.length);
    let acc = 0;
    for (let i = 0; i < candles.length; i++) {
      if (i === 0) acc = candles[0].volume;
      else if (candles[i].close > candles[i - 1].close) acc += candles[i].volume;
      else if (candles[i].close < candles[i - 1].close) acc -= candles[i].volume;
      out[i] = acc;
    }
    return { value: out };
  },
  warmup: () => ({ value: 0 }),
  describe: () => 'On-Balance Volume',
};

const cmfEntry = {
  def: {
    id: 'cmf',
    name: 'Chaikin Money Flow',
    shortName: 'CMF',
    category: 'Volume & Flow',
    description: 'Volume-weighted accumulation/distribution over n bars, between -1 and +1.',
    formula: 'MFM = ((C-L) - (H-C)) / (H-L) (0 if H = L); CMF = Σ(MFM*volume, n) / Σ(volume, n); 0 if the volume sum is 0.',
    kind: 'pane',
    params: [intParam('period', 'Period', 20, 2, 200)],
    outputs: [{ key: 'value', label: 'CMF', plot: 'histogram', colorSlot: 1 }],
    levels: [{ value: 0, label: 'Zero' }],
    scale: { min: -1, max: 1 },
    requiresVolume: true,
    supports: null,
    reference: 'Marc Chaikin; StockCharts definition.',
  },
  compute(candles, p) {
    const n = candles.length;
    const mfv = candles.map((c) => (c.high === c.low ? 0 : ((c.close - c.low - (c.high - c.close)) / (c.high - c.low)) * c.volume));
    const vol = col(candles, 'volume');
    const out = nulls(n);
    for (let i = p.period - 1; i < n; i++) {
      let a = 0;
      let b = 0;
      for (let j = i - p.period + 1; j <= i; j++) {
        a += mfv[j];
        b += vol[j];
      }
      out[i] = b === 0 ? 0 : a / b;
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `CMF(${p.period})`,
};

export const VOLUME_ENTRIES = [vwapEntry, mfiEntry, obvEntry, cmfEntry];
