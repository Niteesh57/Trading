/**
 * Pivot / auto-drawing indicators migrated to the tested library as DETERMINISTIC SERIES (no look-ahead).
 *
 * Common rules
 * - Every output is an array aligned with the candles; null = gap / not yet known.
 * - Value at bar i only uses candles 0..i. A swing pivot at bar j with `right` confirmation bars is only known at bar j + right
 *   ("conf"). Levels and lines are therefore never drawn before their anchors are confirmed. Because the newest anchors change as
 *   new pivots confirm, a line at bar i can differ from the line that is "latest" today (that is the repaint-free, causal reading).
 * - Swing pivot (left L, right R): pivot HIGH at j when high[j] > every high in the L bars before it and high[j] >= every high in
 *   the R bars after it (first bar of an equal plateau wins); pivot LOW is the mirror image. A bar can be both.
 * - ZigZag pivots (fib tools): see zigzag(). Alternating high/low, confirmed when price reverses by `deviation` %.
 */
import { nulls, atr as atrFn } from './math.js';
import { intParam, floatParam, fmtNum } from './util.js';
import { INTRADAY_INTERVALS } from '../timeframes.js';

// ---------------------------------------------------------------- shared helpers

const NY_TZ = 'America/New_York';
let nyFormatter = null;
const dayCache = new Map();

/** America/New_York calendar date ('YYYY-MM-DD') of a unix-seconds timestamp (cached per UTC hour; NY offsets are whole hours). */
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

/** Calendar date string of a candle time: strings are used as-is (first 10 chars), unix seconds are read in America/New_York. */
function candleDate(time) {
  if (typeof time === 'string') return time.slice(0, 10);
  if (typeof time === 'number' && Number.isFinite(time)) return newYorkDate(time);
  throw new Error(`Unsupported candle time "${time}"; expected unix seconds or 'YYYY-MM-DD'.`);
}

const mondayOf = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = Date.UTC(y, m - 1, d);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // Monday = 0
  return new Date(t - dow * 86400000).toISOString().slice(0, 10);
};

function periodKey(time, period) {
  const date = candleDate(time);
  if (period === 'day') return date;
  if (period === 'week') return mondayOf(date);
  if (period === 'month') return date.slice(0, 7);
  return date.slice(0, 4); // year
}

/** 'auto' period: day for intraday, week for 1d, month for 1wk, year for 1mo. Without ctx.interval it is inferred from the candle times. */
function resolvePeriod(period, candles, ctx) {
  if (period !== 'auto') return period;
  const iv = ctx?.interval ? String(ctx.interval).toLowerCase() : null;
  if (iv) {
    if (INTRADAY_INTERVALS.includes(iv)) return 'day';
    if (iv === '1d') return 'week';
    if (iv === '1wk') return 'month';
    if (iv === '1mo') return 'year';
    throw new Error(`Pivot Points: cannot derive an automatic period from interval "${ctx.interval}"; choose a period.`);
  }
  if (candles.length === 0 || typeof candles[0].time === 'number') return 'day';
  const gaps = [];
  for (let i = 1; i < candles.length; i++) {
    const a = Date.parse(`${candleDate(candles[i - 1].time)}T00:00:00Z`);
    const b = Date.parse(`${candleDate(candles[i].time)}T00:00:00Z`);
    gaps.push((b - a) / 86400000);
  }
  if (gaps.length === 0) return 'week';
  gaps.sort((x, y) => x - y);
  const median = gaps[Math.floor(gaps.length / 2)];
  if (median >= 20) return 'year';
  if (median >= 5) return 'month';
  return 'week';
}

/**
 * Swing pivots. Returns { highs, lows }, each [{ idx, price, conf }] in chronological order, conf = idx + right.
 * Only pivots whose conf <= last bar exist, so truncating the series removes exactly the later pivots.
 */
function swingPivots(high, low, left, right) {
  const n = high.length;
  const highs = [];
  const lows = [];
  for (let j = left; j + right <= n - 1; j++) {
    let isHigh = true;
    let isLow = true;
    for (let k = j - left; k < j && (isHigh || isLow); k++) {
      if (!(high[k] < high[j])) isHigh = false;
      if (!(low[k] > low[j])) isLow = false;
    }
    for (let k = j + 1; k <= j + right && (isHigh || isLow); k++) {
      if (!(high[k] <= high[j])) isHigh = false;
      if (!(low[k] >= low[j])) isLow = false;
    }
    if (isHigh) highs.push({ idx: j, price: high[j], conf: j + right });
    if (isLow) lows.push({ idx: j, price: low[j], conf: j + right });
  }
  return { highs, lows };
}

/**
 * Causal ZigZag. Returns alternating pivots [{ type: 'H'|'L', idx, price, conf }] in confirmation order.
 * State: direction (0 unknown, +1 tracking a high, -1 tracking a low) and the running extreme.
 * - up leg: a bar that makes a new extreme high only extends the leg; otherwise a bar with low <= extreme*(1-d) confirms that high
 *   as a pivot at this bar and starts a down leg whose extreme is this bar's low. Down leg is the mirror (high >= extreme*(1+d)).
 * - unknown direction (start): the first bar with high >= lowestLow*(1+d) confirms that low (checked before the opposite move);
 *   otherwise low <= highestHigh*(1-d) confirms that high; otherwise both running extremes are updated.
 */
function zigzag(high, low, devPct) {
  const d = devPct / 100;
  const out = [];
  const n = high.length;
  if (n === 0) return out;
  let dir = 0;
  let hi = high[0];
  let hiIdx = 0;
  let lo = low[0];
  let loIdx = 0;
  for (let i = 1; i < n; i++) {
    if (dir === 0) {
      if (high[i] >= lo * (1 + d)) {
        out.push({ type: 'L', idx: loIdx, price: lo, conf: i });
        dir = 1;
        hi = high[i];
        hiIdx = i;
      } else if (low[i] <= hi * (1 - d)) {
        out.push({ type: 'H', idx: hiIdx, price: hi, conf: i });
        dir = -1;
        lo = low[i];
        loIdx = i;
      } else {
        if (high[i] > hi) {
          hi = high[i];
          hiIdx = i;
        }
        if (low[i] < lo) {
          lo = low[i];
          loIdx = i;
        }
      }
    } else if (dir === 1) {
      if (high[i] > hi) {
        hi = high[i];
        hiIdx = i;
      } else if (low[i] <= hi * (1 - d)) {
        out.push({ type: 'H', idx: hiIdx, price: hi, conf: i });
        dir = -1;
        lo = low[i];
        loIdx = i;
      }
    } else if (low[i] < lo) {
      lo = low[i];
      loIdx = i;
    } else if (high[i] >= lo * (1 + d)) {
      out.push({ type: 'L', idx: loIdx, price: lo, conf: i });
      dir = 1;
      hi = high[i];
      hiIdx = i;
    }
  }
  return out;
}

/** Greedy clustering of prices: sorted ascending, a cluster starts at its lowest price and takes every price <= start*(1+tol%). */
function clusterLevels(prices, tolPct, minTouches) {
  const sorted = prices.slice().sort((a, b) => a - b);
  const levels = [];
  let s = 0;
  while (s < sorted.length) {
    const limit = sorted[s] * (1 + tolPct / 100);
    let e = s;
    let sum = 0;
    while (e < sorted.length && sorted[e] <= limit) {
      sum += sorted[e];
      e++;
    }
    const touches = e - s;
    if (touches >= minTouches) levels.push({ price: sum / touches, touches });
    s = e;
  }
  return levels;
}

/** Andrews pitchfork through P1, P2, P3 ({idx, price}); returns a function bar -> { median, upper, lower } and the slope. */
function pitchforkLines(p1, p2, p3) {
  const slope = ((p2.price + p3.price) / 2 - p1.price) / ((p2.idx + p3.idx) / 2 - p1.idx);
  return {
    slope,
    at(k) {
      const median = p1.price + slope * (k - p1.idx);
      const a = p2.price + slope * (k - p2.idx);
      const b = p3.price + slope * (k - p3.idx);
      return { median, upper: Math.max(a, b), lower: Math.min(a, b) };
    },
  };
}

// ---------------------------------------------------------------- pivot points (previous completed period)

const PP_KEYS = ['pp', 'r1', 'r2', 'r3', 'r4', 's1', 's2', 's3', 's4'];

function levelsFor(method, H, L, C) {
  const R = H - L;
  const pp = (H + L + C) / 3;
  switch (method) {
    case 'standard':
      return { pp, r1: 2 * pp - L, s1: 2 * pp - H, r2: pp + R, s2: pp - R, r3: H + 2 * (pp - L), s3: L - 2 * (H - pp) };
    case 'classic':
      return { pp, r1: 2 * pp - L, s1: 2 * pp - H, r2: pp + R, s2: pp - R, r3: pp + 2 * R, s3: pp - 2 * R, r4: pp + 3 * R, s4: pp - 3 * R };
    case 'woodie': {
      const w = (H + L + 2 * C) / 4;
      return { pp: w, r1: 2 * w - L, s1: 2 * w - H, r2: w + R, s2: w - R, r3: H + 2 * (w - L), s3: L - 2 * (H - w) };
    }
    case 'fibonacci':
      return { pp, r1: pp + 0.382 * R, s1: pp - 0.382 * R, r2: pp + 0.618 * R, s2: pp - 0.618 * R, r3: pp + R, s3: pp - R };
    case 'camarilla':
      return {
        pp,
        r1: C + (R * 1.1) / 12,
        r2: C + (R * 1.1) / 6,
        r3: C + (R * 1.1) / 4,
        r4: C + (R * 1.1) / 2,
        s1: C - (R * 1.1) / 12,
        s2: C - (R * 1.1) / 6,
        s3: C - (R * 1.1) / 4,
        s4: C - (R * 1.1) / 2,
      };
    default:
      throw new Error(`Unknown pivot method "${method}"`);
  }
}

const METHOD_NAMES = { standard: 'Standard', fibonacci: 'Fibonacci', camarilla: 'Camarilla', woodie: 'Woodie', classic: 'Classic' };

const pivotPointsEntry = {
  def: {
    id: 'pivot_points',
    name: 'Pivot Points',
    shortName: 'Pivots',
    category: 'Levels',
    description: 'Support and resistance levels computed from the High, Low and Close of the PREVIOUS COMPLETED day / week / month / year, held flat for the whole current period.',
    formula:
      'H, L, C = highest high, lowest low and last close of the previous completed period; R = H - L. Standard (floor): PP=(H+L+C)/3, R1=2PP-L, S1=2PP-H, R2=PP+R, S2=PP-R, R3=H+2(PP-L), S3=L-2(H-PP). ' +
      'Fibonacci: PP±0.382R / 0.618R / 1.0R. Camarilla: PP=(H+L+C)/3, R1..R4 = C + R*1.1/12, /6, /4, /2 (S mirrored). Woodie: PP=(H+L+2C)/4, R1=2PP-L, S1=2PP-H, R2=PP+R, S2=PP-R, R3=H+2(PP-L), S3=L-2(H-PP). ' +
      'Classic: PP=(H+L+C)/3, R1=2PP-L, S1=2PP-H, R2/S2=PP±R, R3/S3=PP±2R, R4/S4=PP±3R. Periods: day = America/New_York date (unix-second candles) or calendar date (string candles); week = Monday-based; month; year. ' +
      "'auto' = day for intraday intervals, week for 1d, month for 1wk, year for 1mo (from the chart interval); with no interval known it is inferred from the candle times. r4/s4 exist only for Camarilla and Classic. Null until the first period has completed.",
    kind: 'overlay',
    params: [
      { key: 'method', label: 'Type', default: 'standard', type: 'select', options: ['standard', 'fibonacci', 'camarilla', 'woodie', 'classic'] },
      { key: 'period', label: 'Pivots timeframe', default: 'auto', type: 'select', options: ['auto', 'day', 'week', 'month', 'year'] },
    ],
    outputs: [
      { key: 'pp', label: 'PP', plot: 'line', colorSlot: 3 },
      { key: 'r1', label: 'R1', plot: 'line', colorSlot: 1 },
      { key: 'r2', label: 'R2', plot: 'line', colorSlot: 1, lineStyle: 'dashed' },
      { key: 'r3', label: 'R3', plot: 'line', colorSlot: 1, lineStyle: 'dotted' },
      { key: 'r4', label: 'R4', plot: 'line', colorSlot: 1, lineStyle: 'dotted' },
      { key: 's1', label: 'S1', plot: 'line', colorSlot: 0 },
      { key: 's2', label: 'S2', plot: 'line', colorSlot: 0, lineStyle: 'dashed' },
      { key: 's3', label: 'S3', plot: 'line', colorSlot: 0, lineStyle: 'dotted' },
      { key: 's4', label: 'S4', plot: 'line', colorSlot: 0, lineStyle: 'dotted' },
    ],
    supports: null,
    reference:
      "Floor-trader pivots as TradingView 'Pivot Points Standard' (Traditional, Fibonacci, Woodie, Classic, Camarilla). The first period in the loaded data is treated as complete, so the first levels may use a partial period when history starts mid-period. TradingView's DM type and Woodie R4/S4 are not implemented.",
  },
  compute(candles, p, ctx) {
    const n = candles.length;
    const period = resolvePeriod(p.period, candles, ctx);
    const out = Object.fromEntries(PP_KEYS.map((k) => [k, nulls(n)]));
    let curKey = null;
    let H = 0;
    let L = 0;
    let C = 0;
    let lv = null;
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      const key = periodKey(c.time, period);
      if (key !== curKey) {
        if (curKey !== null) lv = levelsFor(p.method, H, L, C);
        curKey = key;
        H = c.high;
        L = c.low;
      } else {
        if (c.high > H) H = c.high;
        if (c.low < L) L = c.low;
      }
      C = c.close;
      if (lv) for (const k of PP_KEYS) if (lv[k] !== undefined) out[k][i] = lv[k];
    }
    return out;
  },
  warmup: () => Object.fromEntries(PP_KEYS.map((k) => [k, 1])),
  describe: (p) => `${METHOD_NAMES[p.method]} Pivot Points from the previous completed ${p.period === 'auto' ? 'period (auto from interval)' : p.period}`,
};

// ---------------------------------------------------------------- pivot high / low

const pivotHighLowEntry = {
  def: {
    id: 'pivot_high_low',
    name: 'Pivot Points High Low',
    shortName: 'Pivot H/L',
    category: 'Drawing',
    description: 'Marks swing highs and swing lows: a bar whose high (low) is the extreme of the surrounding left and right bars.',
    formula:
      'Pivot high at bar j when high[j] > high of each of the `left` bars before and high[j] >= high of each of the `right` bars after (mirror for lows). ' +
      "The pivot is only known at bar j+right (confirmation lag = `right` bars). placement 'confirmation' (default, no look-ahead) puts the dot at the confirmation bar j+right at the pivot's price; " +
      "placement 'pivot' puts it on the pivot bar j like TradingView does (the dot appears `right` bars late; do not use that for signals).",
    kind: 'overlay',
    params: [
      intParam('left', 'Left bars', 10, 1, 200),
      intParam('right', 'Right bars', 10, 1, 200),
      { key: 'placement', label: 'Dot placement', default: 'confirmation', type: 'select', options: ['confirmation', 'pivot'] },
    ],
    outputs: [
      { key: 'high', label: 'Pivot high', plot: 'dots', colorSlot: 1 },
      { key: 'low', label: 'Pivot low', plot: 'dots', colorSlot: 0 },
    ],
    supports: null,
    reference:
      'TradingView ta.pivothigh / ta.pivotlow (Pivot Points High Low, default 10/10). Tie rule: left side strict, right side non-strict, so the first bar of an equal-high plateau is the pivot; TradingView tie handling was not verified.',
  },
  compute(candles, p) {
    const n = candles.length;
    const { highs, lows } = swingPivots(
      candles.map((c) => c.high),
      candles.map((c) => c.low),
      p.left,
      p.right
    );
    const high = nulls(n);
    const low = nulls(n);
    const at = p.placement === 'pivot' ? (pv) => pv.idx : (pv) => pv.conf;
    for (const pv of highs) high[at(pv)] = pv.price;
    for (const pv of lows) low[at(pv)] = pv.price;
    return { high, low };
  },
  warmup(p) {
    const w = p.placement === 'pivot' ? p.left : p.left + p.right;
    return { high: w, low: w };
  },
  describe: (p) => `Pivot High/Low(left ${p.left}, right ${p.right}, dots at ${p.placement === 'pivot' ? 'pivot bar' : 'confirmation bar'})`,
};

// ---------------------------------------------------------------- fibonacci

const FIB_RET = [
  ['l0', 0],
  ['l236', 0.236],
  ['l382', 0.382],
  ['l500', 0.5],
  ['l618', 0.618],
  ['l786', 0.786],
  ['l1000', 1],
];
const FIB_EXT = [
  ['e618', 0.618],
  ['e1000', 1],
  ['e1272', 1.272],
  ['e1618', 1.618],
  ['e2000', 2],
  ['e2618', 2.618],
];

const deviationParam = () => floatParam('deviation', 'ZigZag deviation %', 5, 0.1, 50, 0.1);

const fibRetracementEntry = {
  def: {
    id: 'fib_retracement',
    name: 'Auto Fib Retracement',
    shortName: 'Fib Ret',
    category: 'Drawing',
    description: 'Fibonacci retracement levels of the most recent confirmed swing leg (ZigZag with the chosen deviation).',
    formula:
      'ZigZag pivots alternate high/low and a pivot is confirmed when price reverses by `deviation` % from the running extreme. A = second-to-last confirmed pivot, B = last confirmed pivot. ' +
      'Level(r) = B - r * (B - A) for r = 0, 0.236, 0.382, 0.5, 0.618, 0.786, 1 (0 at B, 1 at A; works for up and down legs). ' +
      'Levels at bar i use only pivots confirmed by bar i; they start at the confirmation bar of B and are recomputed (jump) whenever a newer pivot confirms. The unfinished leg after B is not used.',
    kind: 'overlay',
    params: [deviationParam()],
    outputs: FIB_RET.map(([key, r], i) => ({ key, label: String(r), plot: 'line', colorSlot: i % 5, lineStyle: r === 0 || r === 1 ? 'solid' : 'dashed' })),
    supports: null,
    reference: 'Fibonacci retracement of the latest swing leg. Swing legs come from this library ZigZag (percentage reversal, causal confirmation), not from TradingView drawing tools; the pivot rule is documented in `formula`.',
  },
  compute(candles, p) {
    const n = candles.length;
    const piv = zigzag(candles.map((c) => c.high), candles.map((c) => c.low), p.deviation);
    const out = Object.fromEntries(FIB_RET.map(([k]) => [k, nulls(n)]));
    let k = 0;
    for (let i = 0; i < n; i++) {
      while (k < piv.length && piv[k].conf <= i) k++;
      if (k < 2) continue;
      const a = piv[k - 2].price;
      const b = piv[k - 1].price;
      for (const [key, r] of FIB_RET) out[key][i] = b - r * (b - a);
    }
    return out;
  },
  warmup: () => Object.fromEntries(FIB_RET.map(([k]) => [k, 2])),
  describe: (p) => `Auto Fib Retracement(ZigZag ${fmtNum(p.deviation)}%) of the latest confirmed swing`,
};

const fibExtensionEntry = {
  def: {
    id: 'fib_extension',
    name: 'Auto Fib Extension',
    shortName: 'Fib Ext',
    category: 'Drawing',
    description: 'Trend-based Fibonacci extension projected from the last three confirmed ZigZag pivots.',
    formula:
      'A, B, C = last three confirmed ZigZag pivots (oldest to newest, alternating high/low, `deviation` % reversal). Level(r) = C + r * (B - A) for r = 0.618, 1, 1.272, 1.618, 2, 2.618 ' +
      '(the A→B move projected from C, in the direction of A→B). Starts at the confirmation bar of C and is recomputed when a newer pivot confirms (no look-ahead).',
    kind: 'overlay',
    params: [deviationParam()],
    outputs: FIB_EXT.map(([key, r], i) => ({ key, label: String(r), plot: 'line', colorSlot: i % 5, lineStyle: r === 1 ? 'solid' : 'dashed' })),
    supports: null,
    reference: 'Trend-based Fib extension (TradingView Trend-Based Fib Extension drawing: points 1, 2, 3 -> projections). Pivots come from this library ZigZag, not user placement.',
  },
  compute(candles, p) {
    const n = candles.length;
    const piv = zigzag(candles.map((c) => c.high), candles.map((c) => c.low), p.deviation);
    const out = Object.fromEntries(FIB_EXT.map(([k]) => [k, nulls(n)]));
    let k = 0;
    for (let i = 0; i < n; i++) {
      while (k < piv.length && piv[k].conf <= i) k++;
      if (k < 3) continue;
      const a = piv[k - 3].price;
      const b = piv[k - 2].price;
      const c = piv[k - 1].price;
      for (const [key, r] of FIB_EXT) out[key][i] = c + r * (b - a);
    }
    return out;
  },
  warmup: () => Object.fromEntries(FIB_EXT.map(([k]) => [k, 3])),
  describe: (p) => `Auto Fib Extension(ZigZag ${fmtNum(p.deviation)}%) projected from the last 3 confirmed pivots`,
};

// ---------------------------------------------------------------- key levels

const keyLevelsEntry = {
  def: {
    id: 'key_levels',
    name: 'Auto Key Levels',
    shortName: 'Key Levels',
    category: 'Levels',
    description: 'Horizontal support / resistance where several confirmed swing highs and lows cluster at nearly the same price.',
    formula:
      'Swing highs and lows (left/right bars) are collected once confirmed. Prices are sorted; a cluster starts at its lowest price p0 and takes every price <= p0*(1+tolerancePct/100). ' +
      'Cluster level = mean of its prices; clusters with >= minTouches prices count as levels (a level exists from the bar where its cluster reached minTouches). ' +
      'At every bar, using only levels known at that bar: r1..r3 = the 3 nearest levels ABOVE the close (r1 nearest), s1..s3 = the 3 nearest levels BELOW the close (s1 nearest). null when fewer levels exist. Levels equal to the close are skipped.',
    kind: 'overlay',
    params: [
      intParam('left', 'Left bars', 5, 1, 100),
      intParam('right', 'Right bars', 5, 1, 100),
      floatParam('tolerancePct', 'Cluster tolerance %', 0.5, 0.01, 10, 0.01),
      intParam('minTouches', 'Min touches', 2, 2, 20),
    ],
    outputs: [
      { key: 'r1', label: 'Resistance 1', plot: 'line', colorSlot: 1 },
      { key: 'r2', label: 'Resistance 2', plot: 'line', colorSlot: 1, lineStyle: 'dashed' },
      { key: 'r3', label: 'Resistance 3', plot: 'line', colorSlot: 1, lineStyle: 'dotted' },
      { key: 's1', label: 'Support 1', plot: 'line', colorSlot: 0 },
      { key: 's2', label: 'Support 2', plot: 'line', colorSlot: 0, lineStyle: 'dashed' },
      { key: 's3', label: 'Support 3', plot: 'line', colorSlot: 0, lineStyle: 'dotted' },
    ],
    supports: null,
    reference: 'Pivot-cluster support/resistance (price levels touched repeatedly by swing points). The legacy "three highest swing lows" rule was wrong and is not used. Clustering is anchored on the lowest price of each cluster (no chaining); this is a library definition, not a TradingView script.',
  },
  compute(candles, p) {
    const n = candles.length;
    const close = candles.map((c) => c.close);
    const { highs, lows } = swingPivots(candles.map((c) => c.high), candles.map((c) => c.low), p.left, p.right);
    const events = [...highs, ...lows].sort((a, b) => a.conf - b.conf || a.idx - b.idx);
    const out = Object.fromEntries(['r1', 'r2', 'r3', 's1', 's2', 's3'].map((k) => [k, nulls(n)]));
    const prices = [];
    let e = 0;
    let levels = [];
    for (let i = 0; i < n; i++) {
      let changed = false;
      while (e < events.length && events[e].conf <= i) {
        prices.push(events[e].price);
        e++;
        changed = true;
      }
      if (changed) levels = clusterLevels(prices, p.tolerancePct, p.minTouches).map((l) => l.price);
      if (levels.length === 0) continue;
      const above = levels.filter((v) => v > close[i]).sort((a, b) => a - b);
      const below = levels.filter((v) => v < close[i]).sort((a, b) => b - a);
      for (let r = 0; r < 3; r++) {
        if (above[r] !== undefined) out[`r${r + 1}`][i] = above[r];
        if (below[r] !== undefined) out[`s${r + 1}`][i] = below[r];
      }
    }
    return out;
  },
  warmup(p) {
    const w = p.left + p.right + p.minTouches - 1;
    return { r1: w, r2: w, r3: w, s1: w, s2: w, s3: w };
  },
  describe: (p) => `Auto Key Levels(swing ${p.left}/${p.right}, tolerance ${fmtNum(p.tolerancePct)}%, min ${p.minTouches} touches)`,
};

// ---------------------------------------------------------------- trendlines

function findLine(list, flip, priceAt) {
  // list: confirmed pivots (chronological) of one kind. flip = +1 support (lows), -1 resistance (highs).
  if (list.length < 2) return null;
  const p2 = list[list.length - 1];
  for (let t = list.length - 2; t >= 0; t--) {
    const p1 = list[t];
    if (flip * (p1.price - p2.price) >= 0) continue; // support must rise, resistance must fall
    const slope = (p2.price - p1.price) / (p2.idx - p1.idx);
    let ok = true;
    for (let k = p1.idx + 1; k < p2.idx; k++) {
      const line = p1.price + slope * (k - p1.idx);
      if (flip * (priceAt(k) - line) < 0) {
        ok = false;
        break;
      }
    }
    if (ok) return { p1, slope };
  }
  return null;
}

const trendlinesEntry = {
  def: {
    id: 'trendlines',
    name: 'Auto Trendlines',
    shortName: 'Trendlines',
    category: 'Drawing',
    description: 'Ascending support line and descending resistance line through confirmed swing points, extended to the right until price closes clearly through them.',
    formula:
      'Swing pivots use left/right bars. Support: P2 = newest confirmed swing low; P1 = the nearest earlier swing low with price < P2 such that every candle low strictly between P1 and P2 is >= the line P1→P2. ' +
      'Resistance: newest confirmed swing high P2 and the nearest earlier swing high above it such that every candle high strictly between is <= the line. If no pair qualifies the line is null until the next pivot confirms. ' +
      'line(i) = P1 + slope*(i - idx1), starting at the confirmation bar of P2 (idx2 + right). Break rule: from the first bar whose close is below (support) / above (resistance) the line by more than breakAtr * ATR(atrPeriod) the line is null until a new pivot defines a new line.',
    kind: 'overlay',
    params: [
      intParam('left', 'Left bars', 5, 1, 100),
      intParam('right', 'Right bars', 5, 1, 100),
      floatParam('breakAtr', 'Break distance (ATR multiples)', 1, 0, 10, 0.1),
      intParam('atrPeriod', 'ATR period', 14, 1, 200),
    ],
    outputs: [
      { key: 'support', label: 'Support', plot: 'line', colorSlot: 0 },
      { key: 'resistance', label: 'Resistance', plot: 'line', colorSlot: 1 },
    ],
    supports: null,
    reference: 'Pivot-touching trendlines (two swing points, no price cutting through in between), replacing the legacy regression lines. Library definition; TradingView has no built-in auto trendline.',
  },
  compute(candles, p) {
    const n = candles.length;
    const high = candles.map((c) => c.high);
    const low = candles.map((c) => c.low);
    const close = candles.map((c) => c.close);
    const a = atrFn(high, low, close, p.atrPeriod);
    const { highs, lows } = swingPivots(high, low, p.left, p.right);
    const support = nulls(n);
    const resistance = nulls(n);
    let hp = 0;
    let lp = 0;
    let sLine = null;
    let rLine = null;
    let sBroken = false;
    let rBroken = false;
    for (let i = 0; i < n; i++) {
      let moved = false;
      while (lp < lows.length && lows[lp].conf <= i) {
        lp++;
        moved = true;
      }
      if (moved) {
        sLine = findLine(lows.slice(0, lp), 1, (k) => low[k]);
        sBroken = false;
      }
      moved = false;
      while (hp < highs.length && highs[hp].conf <= i) {
        hp++;
        moved = true;
      }
      if (moved) {
        rLine = findLine(highs.slice(0, hp), -1, (k) => high[k]);
        rBroken = false;
      }
      if (sLine && !sBroken) {
        const v = sLine.p1.price + sLine.slope * (i - sLine.p1.idx);
        if (a[i] !== null && close[i] < v - p.breakAtr * a[i]) sBroken = true;
        else support[i] = v;
      }
      if (rLine && !rBroken) {
        const v = rLine.p1.price + rLine.slope * (i - rLine.p1.idx);
        if (a[i] !== null && close[i] > v + p.breakAtr * a[i]) rBroken = true;
        else resistance[i] = v;
      }
    }
    return { support, resistance };
  },
  warmup(p) {
    const w = p.left + p.right + 1;
    return { support: w, resistance: w };
  },
  describe: (p) => `Auto Trendlines(swing ${p.left}/${p.right}, break ${fmtNum(p.breakAtr)} x ATR(${p.atrPeriod}))`,
};

// ---------------------------------------------------------------- pitchfork

const pitchforkEntry = {
  def: {
    id: 'pitchfork',
    name: 'Auto Pitchfork',
    shortName: 'Pitchfork',
    category: 'Drawing',
    description: "Andrews' pitchfork anchored on the last three alternating confirmed swing pivots.",
    formula:
      'Swing pivots (left/right bars) are merged chronologically into an alternating high/low list: when two pivots of the same kind follow each other only the more extreme one is kept (earlier one on a tie); pivots confirmed on the same bar are processed high first, then low. ' +
      'P1, P2, P3 = last three entries (oldest to newest). Median line: from P1 through the midpoint M of P2 and P3, M = ((idx2+idx3)/2, (price2+price3)/2), slope m = (M.price - price1) / (M.idx - idx1). ' +
      'median(k) = price1 + m*(k - idx1); parallels through P2 and P3: price2 + m*(k - idx2) and price3 + m*(k - idx3); upper/lower = the higher/lower of the two. ' +
      'Drawn from the confirmation bar of P3 (idx3 + right) to the right; recomputed whenever the last three pivots change.',
    kind: 'overlay',
    params: [intParam('left', 'Left bars', 10, 1, 100), intParam('right', 'Right bars', 10, 1, 100)],
    outputs: [
      { key: 'median', label: 'Median', plot: 'line', colorSlot: 3 },
      { key: 'upper', label: 'Upper', plot: 'line', colorSlot: 1, lineStyle: 'dashed' },
      { key: 'lower', label: 'Lower', plot: 'line', colorSlot: 0, lineStyle: 'dashed' },
    ],
    supports: null,
    reference: "Andrews' pitchfork (median line through the midpoint of the reaction points; parallels through the reaction points). Pivot selection is this library's swing-pivot rule; Schiff / modified variants are not implemented.",
  },
  compute(candles, p) {
    const n = candles.length;
    const { highs, lows } = swingPivots(candles.map((c) => c.high), candles.map((c) => c.low), p.left, p.right);
    const events = [...highs.map((v) => ({ ...v, type: 'H' })), ...lows.map((v) => ({ ...v, type: 'L' }))].sort(
      (a, b) => a.conf - b.conf || (a.type === b.type ? 0 : a.type === 'H' ? -1 : 1)
    );
    const median = nulls(n);
    const upper = nulls(n);
    const lower = nulls(n);
    const stack = [];
    let e = 0;
    let fork = null;
    for (let i = 0; i < n; i++) {
      let changed = false;
      while (e < events.length && events[e].conf <= i) {
        const ev = events[e++];
        const last = stack[stack.length - 1];
        if (last && last.type === ev.type) {
          if ((ev.type === 'H' && ev.price > last.price) || (ev.type === 'L' && ev.price < last.price)) stack[stack.length - 1] = ev;
        } else stack.push(ev);
        changed = true;
      }
      if (changed && stack.length >= 3) fork = pitchforkLines(stack[stack.length - 3], stack[stack.length - 2], stack[stack.length - 1]);
      if (!fork) continue;
      const v = fork.at(i);
      median[i] = v.median;
      upper[i] = v.upper;
      lower[i] = v.lower;
    }
    return { median, upper, lower };
  },
  warmup(p) {
    const w = p.left + p.right + 2;
    return { median: w, upper: w, lower: w };
  },
  describe: (p) => `Auto Pitchfork(swing ${p.left}/${p.right}) on the last 3 alternating pivots`,
};

// ---------------------------------------------------------------- exports

export const ENTRIES = [pivotPointsEntry, pivotHighLowEntry, fibRetracementEntry, fibExtensionEntry, keyLevelsEntry, trendlinesEntry, pitchforkEntry];

export const ALIASES = {
  Auto_Fib_Extension: 'fib_extension',
  Auto_Fib_Retracement: 'fib_retracement',
  Auto_Key_Levels: 'key_levels',
  Auto_Pitchfork: 'pitchfork',
  Auto_Trendlines: 'trendlines',
  Pivot_Points_High_Low: 'pivot_high_low',
  Pivot_Points_Standard: 'pivot_points',
};

const ROB_BOOKER = 'Proprietary Rob Booker script; no public, exact rule set could be verified, so it cannot be reproduced faithfully.';
export const HIDDEN = {
  Rob_Booker_Intraday_Pivots: `${ROB_BOOKER} (The legacy code just reused previous-bar floor pivots.) Use Pivot Points with a day period instead.`,
  Rob_Booker_Missed_Pivots: `${ROB_BOOKER} (The legacy code listed arbitrary swing prices.)`,
  Rob_Booker_Ziv_Ghost_Pivots: `${ROB_BOOKER} (The legacy code listed arbitrary swing prices.)`,
};

/** Exposed for tests only. */
export const __internals = { swingPivots, zigzag, clusterLevels, pitchforkLines, levelsFor, resolvePeriod, periodKey };
