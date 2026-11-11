/**
 * Batch "Volume / Volatility / Bands" legacy indicators migrated into the tested library.
 * Each definition follows the published formula (TradingView built-in where it has one). See each `formula`/`reference`.
 * Exports: ENTRIES, ALIASES ({ legacyId: newId }), HIDDEN ({ legacyId: reason }).
 *
 * Conventions: null while a value is undefined (warm-up, or a mathematically undefined 0/0 documented in `formula`);
 * no fallbacks, no randomness. Series fed to math.js helpers only ever carry LEADING nulls.
 */
import { nulls, sma, ema, rma, stdev, highest, lowest, trueRange } from './math.js';
import { intParam, floatParam, sourceParam, getSource, col, fmtNum } from './util.js';

const CAT_VOLUME = 'Volume & Flow';
const CAT_VOLATILITY = 'Volatility';
const CAT_BANDS = 'Bands & Channels';

const vol = (candles) => col(candles, 'volume');
const both = (a, b, f) => a.map((x, i) => (x === null || b[i] === null ? null : f(x, b[i])));

/** Accumulation/Distribution line: cumulative Σ ((2C - L - H) / (H - L)) * volume, 0 contribution when H = L. */
function adLine(candles) {
  const out = new Array(candles.length);
  let acc = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (c.high !== c.low) acc += ((2 * c.close - c.low - c.high) / (c.high - c.low)) * c.volume;
    out[i] = acc;
  }
  return out;
}

/** Bollinger components with POPULATION standard deviation (same as the `bollinger` entry). */
function bollingerParts(candles, p) {
  const src = getSource(candles, p.source);
  const basis = sma(src, p.period);
  const sd = stdev(src, p.period);
  return {
    src,
    basis,
    upper: basis.map((b, i) => (b === null ? null : b + p.multiplier * sd[i])),
    lower: basis.map((b, i) => (b === null ? null : b - p.multiplier * sd[i])),
  };
}

// ---------------------------------------------------------------- date helpers (vwap_anchored)
let nyFormatter = null;
const nyCache = new Map();
/** America/New_York 'YYYY-MM-DD' for unix seconds (NY offsets are whole hours, so one entry per UTC hour is exact). */
function nyDate(unixSeconds) {
  const bucket = Math.floor(unixSeconds / 3600);
  let hit = nyCache.get(bucket);
  if (hit === undefined) {
    nyFormatter ??= new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
    hit = nyFormatter.format(new Date(bucket * 3600 * 1000));
    if (nyCache.size > 50000) nyCache.clear();
    nyCache.set(bucket, hit);
  }
  return hit;
}

function calendarDate(time) {
  if (typeof time === 'number' && Number.isFinite(time)) return nyDate(time);
  if (typeof time === 'string' && /^\d{4}-\d{2}-\d{2}/.test(time)) return time.slice(0, 10);
  throw new Error(`Anchored VWAP needs candle times as unix seconds or 'YYYY-MM-DD', got ${JSON.stringify(time)}.`);
}

function anchorKey(date, anchor) {
  if (anchor === 'year') return date.slice(0, 4);
  if (anchor === 'month') return date.slice(0, 7);
  const [y, m, d] = date.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const daysSinceMonday = (new Date(t).getUTCDay() + 6) % 7;
  return new Date(t - daysSinceMonday * 86400000).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- Volume
const volumeSumEntry = {
  def: {
    id: 'volume_sum',
    name: 'Rolling Volume Sum (N bars)',
    shortName: 'Vol Σ',
    category: CAT_VOLUME,
    description: 'Total volume of the last N bars. It is a bar count, not a time span: it equals 24 hours only on 1-hour candles with N = 24 (and is not the exchange 24h volume).',
    formula: 'sum = volume[i] + volume[i-1] + ... + volume[i-N+1]',
    kind: 'pane',
    params: [intParam('period', 'Bars', 20, 1, 500)],
    outputs: [{ key: 'value', label: 'Volume sum', plot: 'histogram', colorSlot: 0 }],
    requiresVolume: true,
    supports: null,
    reference: 'Plain rolling sum. Replaces the legacy "Volume 24h", which was a rolling N-bar sum mislabelled as 24-hour volume.',
  },
  compute(candles, p) {
    const v = vol(candles);
    const out = nulls(v.length);
    for (let i = p.period - 1; i < v.length; i++) {
      let s = 0;
      for (let j = i - p.period + 1; j <= i; j++) s += v[j];
      out[i] = s;
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Volume sum(${p.period} bars)`,
};

const adEntry = {
  def: {
    id: 'accumulation_distribution',
    name: 'Accumulation/Distribution',
    shortName: 'A/D',
    category: CAT_VOLUME,
    description: 'Running total of money-flow volume: how far the close sits in the bar range, times volume.',
    formula: 'MFM = ((C - L) - (H - C)) / (H - L), 0 when H = L; A/D[i] = A/D[i-1] + MFM * volume, A/D before bar 0 = 0.',
    kind: 'pane',
    params: [],
    outputs: [{ key: 'value', label: 'A/D', plot: 'line', colorSlot: 1 }],
    requiresVolume: true,
    supports: null,
    reference: 'Marc Chaikin; TradingView ta.accdist; StockCharts Accumulation/Distribution Line.',
  },
  compute: (candles) => ({ value: adLine(candles) }),
  warmup: () => ({ value: 0 }),
  describe: () => 'Accumulation/Distribution',
};

const chaikinEntry = {
  def: {
    id: 'chaikin_oscillator',
    name: 'Chaikin Oscillator',
    shortName: 'CHO',
    category: CAT_VOLUME,
    description: 'Momentum of the Accumulation/Distribution line: fast EMA minus slow EMA.',
    formula: 'CHO = EMA(A/D, fast) - EMA(A/D, slow); EMAs seeded with the SMA of their first N values; A/D as in Accumulation/Distribution.',
    kind: 'pane',
    params: [intParam('fast', 'Fast EMA', 3, 1, 200), intParam('slow', 'Slow EMA', 10, 2, 400)],
    outputs: [{ key: 'value', label: 'Chaikin Osc', plot: 'line', colorSlot: 2 }],
    levels: [{ value: 0, label: 'Zero' }],
    requiresVolume: true,
    supports: null,
    reference: 'Marc Chaikin; StockCharts / TradingView Chaikin Oscillator (3, 10).',
  },
  compute(candles, p) {
    const ad = adLine(candles);
    return { value: both(ema(ad, p.fast), ema(ad, p.slow), (f, s) => f - s) };
  },
  warmup: (p) => ({ value: Math.max(p.fast, p.slow) - 1 }),
  describe: (p) => `Chaikin Oscillator(${p.fast}, ${p.slow}) of A/D`,
};

const eomEntry = {
  def: {
    id: 'ease_of_movement',
    name: 'Ease of Movement',
    shortName: 'EOM',
    category: CAT_VOLUME,
    description: 'Relates price change to volume: large positive values mean price rises on light volume.',
    formula:
      'raw[i] = divisor * (hl2[i] - hl2[i-1]) * (H[i] - L[i]) / volume[i] (raw = 0 when volume is 0); EOM = SMA(raw, length). raw is undefined on bar 0.',
    kind: 'pane',
    params: [intParam('period', 'Length', 14, 1, 200), intParam('divisor', 'Divisor', 10000, 1, 100000000, 1000)],
    outputs: [{ key: 'value', label: 'EOM', plot: 'line', colorSlot: 3 }],
    levels: [{ value: 0, label: 'Zero' }],
    requiresVolume: true,
    supports: null,
    reference: 'Richard Arms; TradingView Ease of Movement (divisor 10000, SMA 14). A bar with zero volume contributes 0 (its box ratio would be infinite).',
  },
  compute(candles, p) {
    const raw = nulls(candles.length);
    for (let i = 1; i < candles.length; i++) {
      const c = candles[i];
      const move = (c.high + c.low) / 2 - (candles[i - 1].high + candles[i - 1].low) / 2;
      raw[i] = c.volume === 0 ? 0 : (p.divisor * move * (c.high - c.low)) / c.volume;
    }
    return { value: sma(raw, p.period) };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `Ease of Movement(${p.period}, divisor ${p.divisor})`,
};

const efiEntry = {
  def: {
    id: 'elder_force_index',
    name: "Elder's Force Index",
    shortName: 'EFI',
    category: CAT_VOLUME,
    description: 'EMA of close-to-close change times volume: price push backed by volume.',
    formula: 'force[i] = (close[i] - close[i-1]) * volume[i]; EFI = EMA(force, length), EMA seeded with the SMA of the first `length` forces. force is undefined on bar 0.',
    kind: 'pane',
    params: [intParam('period', 'Length', 13, 1, 200)],
    outputs: [{ key: 'value', label: 'EFI', plot: 'line', colorSlot: 4 }],
    levels: [{ value: 0, label: 'Zero' }],
    requiresVolume: true,
    supports: null,
    reference: 'Alexander Elder; TradingView Elder Force Index (EMA 13).',
  },
  compute(candles, p) {
    const raw = nulls(candles.length);
    for (let i = 1; i < candles.length; i++) raw[i] = (candles[i].close - candles[i - 1].close) * candles[i].volume;
    return { value: ema(raw, p.period) };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `Elder Force Index(${p.period})`,
};

const klingerEntry = {
  def: {
    id: 'klinger',
    name: 'Klinger Oscillator',
    shortName: 'KVO',
    category: CAT_VOLUME,
    description: 'Difference of two EMAs of signed volume (sign = direction of hlc3), with a signal EMA.',
    formula:
      'sv[i] = +volume if hlc3[i] >= hlc3[i-1], else -volume (undefined on bar 0); KVO = EMA(sv, fast) - EMA(sv, slow); signal = EMA(KVO, signal). EMAs seeded with SMA.',
    kind: 'pane',
    params: [intParam('fast', 'Fast EMA', 34, 1, 200), intParam('slow', 'Slow EMA', 55, 2, 400), intParam('signal', 'Signal EMA', 13, 1, 200)],
    outputs: [
      { key: 'klinger', label: 'KVO', plot: 'line', colorSlot: 0 },
      { key: 'signal', label: 'Signal', plot: 'line', colorSlot: 2 },
    ],
    levels: [{ value: 0, label: 'Zero' }],
    requiresVolume: true,
    supports: null,
    reference:
      'TradingView built-in Klinger Oscillator (34, 55, 13) which uses signed volume. Differs from the original Klinger 1977 volume force (V*|2*dm/cm-1|*trend*100). TradingView treats bar 0 as a down bar; here bar 0 is excluded.',
  },
  compute(candles, p) {
    const sv = nulls(candles.length);
    let prev = (candles[0]?.high + candles[0]?.low + candles[0]?.close) / 3;
    for (let i = 1; i < candles.length; i++) {
      const c = candles[i];
      const cur = (c.high + c.low + c.close) / 3;
      sv[i] = cur >= prev ? c.volume : -c.volume;
      prev = cur;
    }
    const klinger = both(ema(sv, p.fast), ema(sv, p.slow), (f, s) => f - s);
    return { klinger, signal: ema(klinger, p.signal) };
  },
  warmup(p) {
    const k = Math.max(p.fast, p.slow);
    return { klinger: k, signal: k + p.signal - 1 };
  },
  describe: (p) => `Klinger Oscillator(${p.fast}, ${p.slow}, ${p.signal})`,
};

function volumeIndex(candles, wantLower) {
  const out = new Array(candles.length);
  let acc = 1000;
  for (let i = 0; i < candles.length; i++) {
    if (i > 0) {
      const trigger = wantLower ? candles[i].volume < candles[i - 1].volume : candles[i].volume > candles[i - 1].volume;
      if (trigger && candles[i - 1].close !== 0) acc *= 1 + (candles[i].close - candles[i - 1].close) / candles[i - 1].close;
    }
    out[i] = acc;
  }
  return out;
}

const nviEntry = {
  def: {
    id: 'nvi',
    name: 'Negative Volume Index',
    shortName: 'NVI',
    category: CAT_VOLUME,
    description: 'Cumulative index that moves only on bars where volume fell versus the previous bar.',
    formula: 'NVI[0] = 1000; NVI[i] = NVI[i-1] * (1 + (C[i] - C[i-1]) / C[i-1]) if volume[i] < volume[i-1], else NVI[i-1].',
    kind: 'pane',
    params: [],
    outputs: [{ key: 'value', label: 'NVI', plot: 'line', colorSlot: 1 }],
    requiresVolume: true,
    supports: null,
    reference: 'Paul Dysart / Norman Fosback; StockCharts (start value 1000). TradingView starts at 1; the shape is identical, scaled by 1000. No signal EMA is drawn.',
  },
  compute: (candles) => ({ value: volumeIndex(candles, true) }),
  warmup: () => ({ value: 0 }),
  describe: () => 'Negative Volume Index',
};

const pviEntry = {
  def: {
    id: 'pvi',
    name: 'Positive Volume Index',
    shortName: 'PVI',
    category: CAT_VOLUME,
    description: 'Cumulative index that moves only on bars where volume rose versus the previous bar.',
    formula: 'PVI[0] = 1000; PVI[i] = PVI[i-1] * (1 + (C[i] - C[i-1]) / C[i-1]) if volume[i] > volume[i-1], else PVI[i-1].',
    kind: 'pane',
    params: [],
    outputs: [{ key: 'value', label: 'PVI', plot: 'line', colorSlot: 3 }],
    requiresVolume: true,
    supports: null,
    reference: 'Paul Dysart / Norman Fosback; StockCharts (start value 1000). TradingView starts at 1; the shape is identical, scaled by 1000. No signal EMA is drawn.',
  },
  compute: (candles) => ({ value: volumeIndex(candles, false) }),
  warmup: () => ({ value: 0 }),
  describe: () => 'Positive Volume Index',
};

const netVolumeEntry = {
  def: {
    id: 'net_volume',
    name: 'Net Volume',
    shortName: 'Net Vol',
    category: CAT_VOLUME,
    description: 'Volume signed by the close-to-close direction (not cumulative).',
    formula: 'net[i] = +volume[i] if close[i] > close[i-1]; -volume[i] if close[i] < close[i-1]; 0 if unchanged. Undefined on bar 0.',
    kind: 'pane',
    params: [],
    outputs: [{ key: 'value', label: 'Net volume', plot: 'histogram', colorSlot: 1 }],
    levels: [{ value: 0, label: 'Zero' }],
    requiresVolume: true,
    supports: null,
    reference: 'TradingView Net Volume: sign(change(close)) * volume.',
  },
  compute(candles) {
    const out = nulls(candles.length);
    for (let i = 1; i < candles.length; i++) {
      const d = candles[i].close - candles[i - 1].close;
      out[i] = d > 0 ? candles[i].volume : d < 0 ? -candles[i].volume : 0;
    }
    return { value: out };
  },
  warmup: () => ({ value: 1 }),
  describe: () => 'Net Volume (signed by close change)',
};

const pvoEntry = {
  def: {
    id: 'pvo',
    name: 'Percentage Volume Oscillator',
    shortName: 'PVO',
    category: CAT_VOLUME,
    description: 'MACD of volume expressed in percent, with signal line and histogram.',
    formula:
      'PVO = 100 * (EMA(volume, fast) - EMA(volume, slow)) / EMA(volume, slow) (0 if the slow EMA is 0); signal = EMA(PVO, signal); histogram = PVO - signal. EMAs seeded with SMA.',
    kind: 'pane',
    params: [intParam('fast', 'Fast EMA', 12, 1, 200), intParam('slow', 'Slow EMA', 26, 2, 400), intParam('signal', 'Signal EMA', 9, 1, 200)],
    outputs: [
      { key: 'pvo', label: 'PVO', plot: 'line', colorSlot: 0 },
      { key: 'signal', label: 'Signal', plot: 'line', colorSlot: 2 },
      { key: 'histogram', label: 'Histogram', plot: 'histogram', colorSlot: 3 },
    ],
    levels: [{ value: 0, label: 'Zero' }],
    requiresVolume: true,
    supports: null,
    reference: 'StockCharts Percentage Volume Oscillator (12, 26, 9); TradingView PVO.',
  },
  compute(candles, p) {
    const v = vol(candles);
    const slow = ema(v, p.slow);
    const pvo = both(ema(v, p.fast), slow, (f, s) => (s === 0 ? 0 : (100 * (f - s)) / s));
    const signal = ema(pvo, p.signal);
    return { pvo, signal, histogram: both(pvo, signal, (a, b) => a - b) };
  },
  warmup(p) {
    const a = p.slow - 1;
    const b = a + p.signal - 1;
    return { pvo: a, signal: b, histogram: b };
  },
  describe: (p) => `PVO(${p.fast}, ${p.slow}, ${p.signal}) of volume`,
};

const pvtEntry = {
  def: {
    id: 'pvt',
    name: 'Price Volume Trend',
    shortName: 'PVT',
    category: CAT_VOLUME,
    description: 'Running total of volume scaled by the percentage price change.',
    formula: 'PVT[0] = 0; PVT[i] = PVT[i-1] + volume[i] * (C[i] - C[i-1]) / C[i-1] (contribution 0 if C[i-1] = 0).',
    kind: 'pane',
    params: [],
    outputs: [{ key: 'value', label: 'PVT', plot: 'line', colorSlot: 4 }],
    requiresVolume: true,
    supports: null,
    reference: 'TradingView ta.pvt = cum(change(close) / close[1] * volume).',
  },
  compute(candles) {
    const out = new Array(candles.length);
    let acc = 0;
    for (let i = 0; i < candles.length; i++) {
      if (i > 0 && candles[i - 1].close !== 0) acc += (candles[i].volume * (candles[i].close - candles[i - 1].close)) / candles[i - 1].close;
      out[i] = acc;
    }
    return { value: out };
  },
  warmup: () => ({ value: 0 }),
  describe: () => 'Price Volume Trend',
};

const vwmaEntry = {
  def: {
    id: 'vwma',
    name: 'Volume-Weighted Moving Average',
    shortName: 'VWMA',
    category: CAT_VOLUME,
    description: 'Moving average where each price is weighted by its bar volume.',
    formula: 'VWMA = Σ(source * volume, n) / Σ(volume, n). Null when the n-bar volume sum is 0 (average undefined).',
    kind: 'overlay',
    params: [intParam('period', 'Period', 20, 1, 500), sourceParam()],
    outputs: [{ key: 'value', label: 'VWMA', plot: 'line', colorSlot: 2 }],
    requiresVolume: true,
    supports: null,
    reference: 'TradingView ta.vwma = sma(source * volume, n) / sma(volume, n).',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const out = nulls(candles.length);
    for (let i = p.period - 1; i < candles.length; i++) {
      let pv = 0;
      let v = 0;
      for (let j = i - p.period + 1; j <= i; j++) {
        pv += src[j] * candles[j].volume;
        v += candles[j].volume;
      }
      out[i] = v === 0 ? null : pv / v;
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `VWMA(${p.period}) of ${p.source}`,
};

const vwapAnchoredEntry = {
  def: {
    id: 'vwap_anchored',
    name: 'VWAP (anchored to week / month / year)',
    shortName: 'AVWAP',
    category: CAT_VOLUME,
    description: 'Volume-weighted average price restarted at the start of each calendar week, month or year (America/New_York dates). Works on intraday and daily candles.',
    formula:
      'TP = (H+L+C)/3; AVWAP = Σ(TP * volume) / Σ(volume) accumulated from the first bar of the current anchor period. Anchor week = Monday-based week, month = calendar month, year = calendar year. Null while cumulative volume is 0.',
    kind: 'overlay',
    params: [{ key: 'anchor', label: 'Anchor period', default: 'month', type: 'select', options: ['week', 'month', 'year'] }],
    outputs: [{ key: 'value', label: 'AVWAP', plot: 'line', colorSlot: 1 }],
    requiresVolume: true,
    supports: null,
    reference:
      'TradingView Anchored VWAP with a calendar anchor. The legacy "VWAP Auto-Anchored" anchored at an auto-detected swing point, which has no standard definition; for the session anchor use "vwap".',
  },
  compute(candles, p) {
    const out = nulls(candles.length);
    let key = null;
    let pv = 0;
    let v = 0;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      const k = anchorKey(calendarDate(c.time), p.anchor);
      if (k !== key) {
        key = k;
        pv = 0;
        v = 0;
      }
      pv += ((c.high + c.low + c.close) / 3) * c.volume;
      v += c.volume;
      out[i] = v > 0 ? pv / v : null;
    }
    return { value: out };
  },
  warmup: () => ({ value: 0 }),
  describe: (p) => `Anchored VWAP (anchor: ${p.anchor}) of hlc3`,
};

// ---------------------------------------------------------------- Volatility
const adrEntry = {
  def: {
    id: 'adr',
    name: 'Average Day Range',
    shortName: 'ADR',
    category: CAT_VOLATILITY,
    description: 'Simple average of the bar high-low range, in price units. On daily candles this is the average day range; on other intervals it is the average bar range.',
    formula: 'ADR = SMA(high - low, length)',
    kind: 'pane',
    params: [intParam('period', 'Length', 14, 1, 500)],
    outputs: [{ key: 'value', label: 'ADR', plot: 'line', colorSlot: 3 }],
    supports: null,
    reference: 'TradingView Average Day Range = ta.sma(high - low, length).',
  },
  compute: (candles, p) => ({ value: sma(candles.map((c) => c.high - c.low), p.period) }),
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Average Day Range(${p.period})`,
};

const bbWidthEntry = {
  def: {
    id: 'bb_width',
    name: 'Bollinger Bands Width',
    shortName: 'BBW',
    category: CAT_VOLATILITY,
    description: 'Distance between the Bollinger bands as a percentage of the basis.',
    formula: 'BBW = 100 * (upper - lower) / basis, basis = SMA(source, n), upper/lower = basis ± k * population σ. Null if basis is 0.',
    kind: 'pane',
    params: [intParam('period', 'Period', 20, 2, 500), floatParam('multiplier', 'Std dev multiplier', 2, 0.1, 10, 0.1), sourceParam()],
    outputs: [{ key: 'value', label: 'BB Width %', plot: 'line', colorSlot: 0 }],
    supports: null,
    reference: 'John Bollinger; TradingView Bollinger Bands Width. TradingView plots (upper-lower)/basis as a fraction; this library multiplies by 100 (percent).',
  },
  compute(candles, p) {
    const b = bollingerParts(candles, p);
    return { value: b.basis.map((m, i) => (m === null || m === 0 ? null : (100 * (b.upper[i] - b.lower[i])) / m)) };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Bollinger Bands Width(${p.period}, ${fmtNum(p.multiplier)}) on ${p.source}`,
};

const choppinessEntry = {
  def: {
    id: 'choppiness',
    name: 'Choppiness Index',
    shortName: 'CHOP',
    category: CAT_VOLATILITY,
    description: 'Measures whether the market is trending (low values) or sideways (high values), 0 to 100.',
    formula:
      'CHOP = 100 * log10( Σ TR(n) / (highest high(n) - lowest low(n)) ) / log10(n). TR[0] = H-L. Null when the n-bar high-low range is 0.',
    kind: 'pane',
    params: [intParam('period', 'Length', 14, 2, 500)],
    outputs: [{ key: 'value', label: 'CHOP', plot: 'line', colorSlot: 2 }],
    levels: [
      { value: 61.8, label: 'Choppy' },
      { value: 38.2, label: 'Trending' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'E. W. Dreiss; TradingView Choppiness Index (14, levels 38.2 / 61.8).',
  },
  compute(candles, p) {
    const tr = trueRange(col(candles, 'high'), col(candles, 'low'), col(candles, 'close'));
    const hh = highest(col(candles, 'high'), p.period);
    const ll = lowest(col(candles, 'low'), p.period);
    const out = nulls(candles.length);
    for (let i = p.period - 1; i < candles.length; i++) {
      let s = 0;
      for (let j = i - p.period + 1; j <= i; j++) s += tr[j];
      const range = hh[i] - ll[i];
      out[i] = range === 0 ? null : (100 * Math.log10(s / range)) / Math.log10(p.period);
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Choppiness Index(${p.period})`,
};

const hvEntry = {
  def: {
    id: 'historical_volatility',
    name: 'Historical Volatility',
    shortName: 'HV',
    category: CAT_VOLATILITY,
    description: 'Annualised standard deviation of log returns, in percent. Pick the annualisation matching the candle size (252 daily, 52 weekly, 12 monthly).',
    formula: 'r[i] = ln(close[i] / close[i-1]); HV = 100 * σ(r, n) * sqrt(annualization), σ = POPULATION standard deviation (divide by n). Needs positive closes.',
    kind: 'pane',
    params: [
      intParam('period', 'Length', 10, 2, 500),
      { key: 'annualization', label: 'Periods per year', default: '252', type: 'select', options: ['252', '365', '52', '12', '1'] },
    ],
    outputs: [{ key: 'value', label: 'HV %', plot: 'line', colorSlot: 4 }],
    supports: null,
    reference:
      'TradingView Historical Volatility (length 10) uses ta.stdev (population). The sample (n-1) estimator would be larger by sqrt(n/(n-1)). The annualisation factor is explicit instead of TradingView\'s timeframe guess.',
  },
  compute(candles, p) {
    const r = nulls(candles.length);
    for (let i = 1; i < candles.length; i++) {
      if (!(candles[i].close > 0) || !(candles[i - 1].close > 0)) throw new Error('Historical Volatility needs positive closes.');
      r[i] = Math.log(candles[i].close / candles[i - 1].close);
    }
    const factor = Math.sqrt(Number(p.annualization));
    return { value: stdev(r, p.period).map((s) => (s === null ? null : 100 * s * factor)) };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `Historical Volatility(${p.period}, ${p.annualization}/yr) of close`,
};

const massEntry = {
  def: {
    id: 'mass_index',
    name: 'Mass Index',
    shortName: 'MI',
    category: CAT_VOLATILITY,
    description: 'Sums the ratio of a single to a double-smoothed high-low range to spot range-expansion "reversal bulges".',
    formula:
      'range = H - L; e1 = EMA(range, 9); e2 = EMA(e1, 9); MI = Σ(e1 / e2, 25). EMAs seeded with SMA. Null while any ratio in the window is undefined (e2 = 0).',
    kind: 'pane',
    params: [intParam('emaPeriod', 'EMA period', 9, 1, 100), intParam('sumPeriod', 'Sum period', 25, 1, 200)],
    outputs: [{ key: 'value', label: 'Mass Index', plot: 'line', colorSlot: 1 }],
    levels: [
      { value: 27, label: 'Reversal bulge' },
      { value: 26.5, label: 'Setup' },
    ],
    supports: null,
    reference: 'Donald Dorsey; StockCharts / TradingView Mass Index (9, 25; bulge at 27, setup at 26.5).',
  },
  compute(candles, p) {
    const e1 = ema(candles.map((c) => c.high - c.low), p.emaPeriod);
    const e2 = ema(e1, p.emaPeriod);
    const ratio = e1.map((a, i) => (e2[i] === null || e2[i] === 0 ? null : a / e2[i]));
    const out = nulls(candles.length);
    for (let i = p.sumPeriod - 1; i < candles.length; i++) {
      let s = 0;
      let ok = true;
      for (let j = i - p.sumPeriod + 1; j <= i; j++) {
        if (ratio[j] === null) {
          ok = false;
          break;
        }
        s += ratio[j];
      }
      if (ok) out[i] = s;
    }
    return { value: out };
  },
  warmup: (p) => ({ value: 2 * (p.emaPeriod - 1) + p.sumPeriod - 1 }),
  describe: (p) => `Mass Index(${p.emaPeriod}, ${p.sumPeriod})`,
};

const rviEntry = {
  def: {
    id: 'rvi',
    name: 'Relative Volatility Index',
    shortName: 'RVI',
    category: CAT_VOLATILITY,
    description: 'Like RSI, but built from the standard deviation of price: above 50 means volatility is mostly on up-moves.',
    formula:
      'σ = population stdev(source, 10). up[i] = σ if source rose, else 0; down[i] = σ if source fell, else 0 (unchanged bars give 0 to both). U = Wilder RMA(up, 14), D = Wilder RMA(down, 14), seeded with SMA. RVI = 100 * U / (U + D); null if U + D = 0.',
    kind: 'pane',
    params: [intParam('stdevPeriod', 'Std dev length', 10, 2, 200), intParam('smoothing', 'Smoothing length', 14, 1, 200), sourceParam()],
    outputs: [{ key: 'value', label: 'RVI', plot: 'line', colorSlot: 0 }],
    levels: [
      { value: 80, label: 'Overbought' },
      { value: 50, label: 'Midline' },
      { value: 20, label: 'Oversold' },
    ],
    scale: { min: 0, max: 100 },
    supports: null,
    reference:
      'Donald Dorsey 1993 (10-bar stdev, 14-bar Wilder smoothing). TradingView smooths with a standard EMA and counts unchanged bars as down; this follows Dorsey\'s Wilder smoothing with unchanged bars neutral. Population stdev as ta.stdev.',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const sd = stdev(src, p.stdevPeriod);
    const up = nulls(src.length);
    const dn = nulls(src.length);
    for (let i = p.stdevPeriod - 1; i < src.length; i++) {
      const d = src[i] - src[i - 1];
      up[i] = d > 0 ? sd[i] : 0;
      dn[i] = d < 0 ? sd[i] : 0;
    }
    const u = rma(up, p.smoothing);
    const l = rma(dn, p.smoothing);
    return { value: both(u, l, (a, b) => (a + b === 0 ? null : (100 * a) / (a + b))) };
  },
  warmup: (p) => ({ value: p.stdevPeriod - 1 + p.smoothing - 1 }),
  describe: (p) => `Relative Volatility Index(${p.stdevPeriod}, ${p.smoothing}) of ${p.source}`,
};

const ulcerEntry = {
  def: {
    id: 'ulcer_index',
    name: 'Ulcer Index',
    shortName: 'UI',
    category: CAT_VOLATILITY,
    description: 'Downside volatility: the root-mean-square of percentage drawdowns from the recent highest price.',
    formula: 'R[i] = 100 * (source[i] - highest(source, n)) / highest(source, n); UI = sqrt( SMA(R², n) ).',
    kind: 'pane',
    params: [intParam('period', 'Length', 14, 1, 500), sourceParam()],
    outputs: [{ key: 'value', label: 'Ulcer Index', plot: 'line', colorSlot: 3 }],
    supports: null,
    reference: 'Peter Martin & Byron McCann 1987; StockCharts Ulcer Index (14).',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const hh = highest(src, p.period);
    const r2 = hh.map((h, i) => (h === null ? null : h === 0 ? 0 : ((100 * (src[i] - h)) / h) ** 2));
    return { value: sma(r2, p.period).map((m) => (m === null ? null : Math.sqrt(m))) };
  },
  warmup: (p) => ({ value: 2 * (p.period - 1) }),
  describe: (p) => `Ulcer Index(${p.period}) of ${p.source}`,
};

const volStopEntry = {
  def: {
    id: 'volatility_stop',
    name: 'Volatility Stop',
    shortName: 'VStop',
    category: CAT_VOLATILITY,
    description: 'ATR-based trailing stop that flips between long (below price) and short (above price).',
    formula:
      'atrm = mult * ATR(n) (Wilder). First ATR bar: max = min = source, trend = up, stop = source. Then: max = max(max, source); min = min(min, source); stop = up ? max(stop, max - atrm) : min(stop, min + atrm); up = source - stop >= 0. If the trend flipped: max = min = source, stop = up ? source - atrm : source + atrm.',
    kind: 'overlay',
    params: [intParam('period', 'ATR length', 20, 1, 500), floatParam('multiplier', 'ATR multiplier', 2, 0.1, 20, 0.1), sourceParam()],
    outputs: [
      { key: 'stop', label: 'Stop', plot: 'dots', colorSlot: 3 },
      { key: 'direction', label: 'Direction (+1 long / -1 short)', plot: 'line', colorSlot: 4 },
    ],
    supports: null,
    reference:
      'TradingView built-in Volatility Stop (20, 2.0) after Welles Wilder\'s volatility system. TradingView carries ATR = 0 during warm-up and starts plotting on bar 0; this library starts at the first full ATR bar with stop = source there, so the first bars can differ until the first flip.',
  },
  compute(candles, p) {
    const n = candles.length;
    const src = getSource(candles, p.source);
    const a = rma(trueRange(col(candles, 'high'), col(candles, 'low'), col(candles, 'close')), p.period);
    const stop = nulls(n);
    const direction = nulls(n);
    const s0 = p.period - 1;
    if (n <= s0) return { stop, direction };
    let mx = src[s0];
    let mn = src[s0];
    let up = true;
    let st = src[s0];
    stop[s0] = st;
    direction[s0] = 1;
    for (let i = s0 + 1; i < n; i++) {
      const atrm = a[i] * p.multiplier;
      mx = Math.max(mx, src[i]);
      mn = Math.min(mn, src[i]);
      st = up ? Math.max(st, mx - atrm) : Math.min(st, mn + atrm);
      const nextUp = src[i] - st >= 0;
      if (nextUp !== up) {
        mx = src[i];
        mn = src[i];
        st = nextUp ? src[i] - atrm : src[i] + atrm;
      }
      up = nextUp;
      stop[i] = st;
      direction[i] = up ? 1 : -1;
    }
    return { stop, direction };
  },
  warmup: (p) => ({ stop: p.period - 1, direction: p.period - 1 }),
  describe: (p) => `Volatility Stop(${p.period}, ${fmtNum(p.multiplier)}) of ${p.source}`,
};

// ---------------------------------------------------------------- Bands
const percentBEntry = {
  def: {
    id: 'bb_percent_b',
    name: 'Bollinger %B',
    shortName: '%B',
    category: CAT_BANDS,
    description: 'Position of the source inside the Bollinger bands: 0 = lower band, 1 = upper band (values can exceed 0..1).',
    formula: '%B = (source - lower) / (upper - lower), bands as Bollinger Bands (SMA basis, population σ). Null when the bands have zero width.',
    kind: 'pane',
    params: [intParam('period', 'Period', 20, 2, 500), floatParam('multiplier', 'Std dev multiplier', 2, 0.1, 10, 0.1), sourceParam()],
    outputs: [{ key: 'value', label: '%B', plot: 'line', colorSlot: 1 }],
    levels: [
      { value: 1, label: 'Upper band' },
      { value: 0.5, label: 'Basis' },
      { value: 0, label: 'Lower band' },
    ],
    supports: null,
    reference: 'John Bollinger; TradingView Bollinger %B (ratio, not percent).',
  },
  compute(candles, p) {
    const b = bollingerParts(candles, p);
    return { value: b.upper.map((u, i) => (u === null || u === b.lower[i] ? null : (b.src[i] - b.lower[i]) / (u - b.lower[i]))) };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Bollinger %B(${p.period}, ${fmtNum(p.multiplier)}) on ${p.source}`,
};

const envelopeEntry = {
  def: {
    id: 'envelope',
    name: 'Envelope',
    shortName: 'ENV',
    category: CAT_BANDS,
    description: 'Moving average with bands a fixed percentage above and below.',
    formula: 'basis = SMA or EMA(source, n); upper = basis * (1 + pct/100); lower = basis * (1 - pct/100).',
    kind: 'overlay',
    params: [
      intParam('period', 'Period', 20, 1, 500),
      floatParam('percent', 'Percent', 10, 0.01, 100, 0.1),
      { key: 'maType', label: 'Average type', default: 'sma', type: 'select', options: ['sma', 'ema'] },
      sourceParam(),
    ],
    outputs: [
      { key: 'upper', label: 'Upper', plot: 'line', colorSlot: 2 },
      { key: 'basis', label: 'Basis', plot: 'line', colorSlot: 3, lineStyle: 'dashed' },
      { key: 'lower', label: 'Lower', plot: 'line', colorSlot: 2 },
    ],
    supports: null,
    reference: 'TradingView Envelope (20, 10%, SMA by default).',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const basis = p.maType === 'ema' ? ema(src, p.period) : sma(src, p.period);
    const k = p.percent / 100;
    return {
      upper: basis.map((b) => (b === null ? null : b * (1 + k))),
      basis,
      lower: basis.map((b) => (b === null ? null : b * (1 - k))),
    };
  },
  warmup: (p) => ({ upper: p.period - 1, basis: p.period - 1, lower: p.period - 1 }),
  describe: (p) => `Envelope(${p.maType.toUpperCase()} ${p.period}, ${fmtNum(p.percent)}%) on ${p.source}`,
};

export const ENTRIES = [
  volumeSumEntry, adEntry, chaikinEntry, eomEntry, efiEntry, klingerEntry, nviEntry, pviEntry, netVolumeEntry, pvoEntry, pvtEntry,
  vwmaEntry, vwapAnchoredEntry,
  adrEntry, bbWidthEntry, choppinessEntry, hvEntry, massEntry, rviEntry, ulcerEntry, volStopEntry,
  percentBEntry, envelopeEntry,
];

export const ALIASES = {
  Volume_24h: 'volume_sum',
  Accumulation_Distribution: 'accumulation_distribution',
  Chaikin_Oscillator: 'chaikin_oscillator',
  EOM: 'ease_of_movement',
  EFI: 'elder_force_index',
  'Klinger%1Oscillator': 'klinger',
  Negative_Volume_Index: 'nvi',
  'Net%1Volume': 'net_volume',
  Percentage_Volume_Oscillator: 'pvo',
  Positive_Volume_Index: 'pvi',
  Price_Volume_Trend: 'pvt',
  Volume_Weighted_Moving_Average: 'vwma',
  VWAP_Auto_Anchored: 'vwap_anchored',
  'Average%Day%Range': 'adr',
  Bollinger_Bands_Width: 'bb_width',
  Choppiness_Index: 'choppiness',
  Historical_Volatility: 'historical_volatility',
  'Mass%1Index': 'mass_index',
  Relative_Volatility_Index: 'rvi',
  Ulcer_Index: 'ulcer_index',
  Volatility_Stop: 'volatility_stop',
  Bollinger_Bands_B: 'bb_percent_b',
  ENV: 'envelope',
};

export const HIDDEN = {
  Volume: 'Use the Volume button',
  Visible_Average_Price:
    'Depends on the chart\'s visible range (scroll/zoom state), so it is not a function of the candles alone and cannot be tested or reproduced in strategies.',
  'Bollinger%1Bars': 'Candle colouring by %B is a candle style, not a data series. Use "Bollinger %B" (bb_percent_b) for the underlying values.',
};
