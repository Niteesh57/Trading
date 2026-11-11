/**
 * Batch "trend systems": Aroon Oscillator, BBTrend, Chande Kroll Stop, Chandelier Exit, DMI, Trend Strength Index,
 * Vortex, Williams Alligator, Williams Fractal, Zigzag. Migrated from the legacy engine with the maths re-derived from the
 * published definitions (the legacy code was not trusted). Same export surface as the other batch files:
 * ENTRIES, ALIASES (legacy id -> new id), HIDDEN (legacy id -> reason).
 */
import { MOMENTUM_ENTRIES } from './momentum.js';
import { sma, rma, stdev, highest, lowest, atr, trueRange, nulls } from './math.js';
import { intParam, floatParam, sourceParam, getSource, col, fmtNum } from './util.js';

const aroonBase = MOMENTUM_ENTRIES.find((e) => e.def.id === 'aroon');
if (!aroonBase) throw new Error('batchTrendSystems: base "aroon" indicator not found');

// ---------------------------------------------------------------- Aroon Oscillator
const aroonOscillatorEntry = {
  def: {
    id: 'aroon_oscillator',
    name: 'Aroon Oscillator',
    shortName: 'Aroon Osc',
    category: 'Trend',
    description: 'Aroon Up minus Aroon Down, from -100 (fresh lows) to +100 (fresh highs).',
    formula:
      'Aroon Up = 100*(n - barsSinceHighestHigh)/n and Aroon Down = 100*(n - barsSinceLowestLow)/n over the last n+1 bars (ties pick the most recent bar); ' +
      'Oscillator = Up - Down. First value at bar n.',
    kind: 'pane',
    params: [intParam('period', 'Period', 14, 1, 300)],
    outputs: [{ key: 'value', label: 'Aroon Oscillator', plot: 'line', colorSlot: 3 }],
    levels: [{ value: 0, label: 'Zero' }],
    scale: { min: -100, max: 100 },
    supports: null,
    reference: 'Tushar Chande 1995; TA-Lib AROONOSC (computed with the library `aroon` indicator).',
  },
  compute(candles, p) {
    const { up, down } = aroonBase.compute(candles, { period: p.period });
    return { value: up.map((u, i) => (u === null ? null : u - down[i])) };
  },
  warmup: (p) => ({ value: p.period }),
  describe: (p) => `Aroon Oscillator(${p.period})`,
};

// ---------------------------------------------------------------- BBTrend
const bbtrendEntry = {
  def: {
    id: 'bbtrend',
    name: 'BBTrend',
    shortName: 'BBTrend',
    category: 'Trend',
    description: 'John Bollinger\'s BBTrend: compares a short and a long Bollinger Band set to measure trend strength and direction.',
    formula:
      'For each length L in {short, long}: basis_L = SMA(src, L), upper_L = basis_L + m*stdev(src, L), lower_L = basis_L - m*stdev(src, L) (population stdev). ' +
      'BBTrend = (|lower_short - lower_long| - |upper_short - upper_long|) / basis_short * 100. First value at bar max(short, long) - 1.',
    kind: 'pane',
    params: [
      intParam('shortLength', 'Short length', 20, 2, 300),
      intParam('longLength', 'Long length', 50, 2, 500),
      floatParam('mult', 'StdDev multiplier', 2, 0.1, 10, 0.1),
      sourceParam(),
    ],
    outputs: [{ key: 'value', label: 'BBTrend', plot: 'histogram', colorSlot: 1 }],
    levels: [{ value: 0, label: 'Zero' }],
    supports: null,
    reference: 'John Bollinger, "BBTrend"; normalisation by the short basis x 100 as in the TradingView implementation.',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const mS = sma(src, p.shortLength);
    const sdS = stdev(src, p.shortLength);
    const mL = sma(src, p.longLength);
    const sdL = stdev(src, p.longLength);
    const value = src.map((_, i) => {
      if (mS[i] === null || mL[i] === null) return null;
      const lowerS = mS[i] - p.mult * sdS[i];
      const lowerL = mL[i] - p.mult * sdL[i];
      const upperS = mS[i] + p.mult * sdS[i];
      const upperL = mL[i] + p.mult * sdL[i];
      return ((Math.abs(lowerS - lowerL) - Math.abs(upperS - upperL)) / mS[i]) * 100;
    });
    return { value };
  },
  warmup: (p) => ({ value: Math.max(p.shortLength, p.longLength) - 1 }),
  describe: (p) => `BBTrend(${p.shortLength}, ${p.longLength}, ${fmtNum(p.mult)}) of ${p.source}`,
};

// ---------------------------------------------------------------- Chande Kroll Stop
const chandeKrollEntry = {
  def: {
    id: 'chande_kroll_stop',
    name: 'Chande Kroll Stop',
    shortName: 'Chande Kroll',
    category: 'Trend',
    description: 'Two ATR-based stop lines: stop for shorts above price, stop for longs below price.',
    formula:
      'ATR = Wilder RMA of true range over p. firstHighStop = highest(high, p) - x*ATR(p); firstLowStop = lowest(low, p) + x*ATR(p). ' +
      'stopShort = highest(firstHighStop, q); stopLong = lowest(firstLowStop, q). First value at bar p + q - 2.',
    kind: 'overlay',
    params: [intParam('period', 'ATR period (p)', 10, 1, 200), floatParam('mult', 'ATR multiplier (x)', 1, 0.1, 20, 0.1), intParam('stopLength', 'Stop period (q)', 9, 1, 200)],
    outputs: [
      { key: 'stopShort', label: 'Stop Short', plot: 'line', colorSlot: 2 },
      { key: 'stopLong', label: 'Stop Long', plot: 'line', colorSlot: 1 },
    ],
    supports: null,
    reference: 'Tushar Chande & Stanley Kroll, "The New Technical Trader"; same construction as the TradingView built-in "Chande Kroll Stop" (ATR via Wilder RMA).',
  },
  compute(candles, p) {
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const a = atr(high, low, close, p.period);
    const hh = highest(high, p.period);
    const ll = lowest(low, p.period);
    const firstHigh = hh.map((v, i) => (v === null || a[i] === null ? null : v - p.mult * a[i]));
    const firstLow = ll.map((v, i) => (v === null || a[i] === null ? null : v + p.mult * a[i]));
    return { stopShort: highest(firstHigh, p.stopLength), stopLong: lowest(firstLow, p.stopLength) };
  },
  warmup: (p) => ({ stopShort: p.period + p.stopLength - 2, stopLong: p.period + p.stopLength - 2 }),
  describe: (p) => `Chande Kroll Stop(${p.period}, ${fmtNum(p.mult)}, ${p.stopLength})`,
};

// ---------------------------------------------------------------- Chandelier Exit
const chandelierEntry = {
  def: {
    id: 'chandelier_exit',
    name: 'Chandelier Exit',
    shortName: 'Chandelier',
    category: 'Trend',
    description: 'ATR trailing exits hung from the highest high (long) and the lowest low (short).',
    formula:
      'Long exit = highest(high, n) - m*ATR(n); Short exit = lowest(low, n) + m*ATR(n), ATR = Wilder RMA of true range. ' +
      'Plain (non-ratcheting) form: the lines are recomputed every bar. First value at bar n-1.',
    kind: 'overlay',
    params: [intParam('period', 'Period', 22, 1, 200), floatParam('mult', 'ATR multiplier', 3, 0.1, 20, 0.1)],
    outputs: [
      { key: 'longExit', label: 'Chandelier Long', plot: 'line', colorSlot: 1 },
      { key: 'shortExit', label: 'Chandelier Short', plot: 'line', colorSlot: 2 },
    ],
    supports: null,
    reference: 'Charles Le Beau; StockCharts ChartSchool "Chandelier Exit". Deviation: TradingView\'s script additionally ratchets the stops and flips direction; this is the plain formula.',
  },
  compute(candles, p) {
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const a = atr(high, low, close, p.period);
    const hh = highest(high, p.period);
    const ll = lowest(low, p.period);
    return {
      longExit: hh.map((v, i) => (v === null ? null : v - p.mult * a[i])),
      shortExit: ll.map((v, i) => (v === null ? null : v + p.mult * a[i])),
    };
  },
  warmup: (p) => ({ longExit: p.period - 1, shortExit: p.period - 1 }),
  describe: (p) => `Chandelier Exit(${p.period}, ${fmtNum(p.mult)})`,
};

// ---------------------------------------------------------------- DMI
const dmiEntry = {
  def: {
    id: 'dmi',
    name: 'Directional Movement Index',
    shortName: 'DMI',
    category: 'Trend',
    description: '+DI, -DI and ADX with separate DI length and ADX smoothing (as in TradingView\'s DMI).',
    formula:
      'From bar 1: +DM = up if up > down and up > 0, -DM = down if down > up and down > 0 (up = H[i]-H[i-1], down = L[i-1]-L[i]). ' +
      '+DI = 100*RMA(+DM, len)/RMA(TR, len), -DI likewise (RMA seeded with the mean of the first len values, first at bar len; 0 when RMA(TR) = 0). ' +
      'DX = 100*|+DI - -DI|/(+DI + -DI) (0 when the sum is 0); ADX = RMA(DX, adxSmoothing), first at bar len + adxSmoothing - 1.',
    kind: 'pane',
    params: [intParam('diLength', 'DI length', 14, 2, 200), intParam('adxSmoothing', 'ADX smoothing', 14, 1, 200)],
    outputs: [
      { key: 'plusDi', label: '+DI', plot: 'line', colorSlot: 1 },
      { key: 'minusDi', label: '-DI', plot: 'line', colorSlot: 2 },
      { key: 'adx', label: 'ADX', plot: 'line', colorSlot: 0 },
    ],
    levels: [{ value: 25, label: 'Trend' }],
    scale: { min: 0, max: 100 },
    supports: null,
    reference: 'J. Welles Wilder 1978; TradingView ta.dmi (Wilder smoothing, SMA-seeded as in TA-Lib).',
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
    const sTr = rma(trS, p.diLength);
    const sP = rma(pdm, p.diLength);
    const sM = rma(mdm, p.diLength);
    const plusDi = sTr.map((t, i) => (t === null ? null : t === 0 ? 0 : (100 * sP[i]) / t));
    const minusDi = sTr.map((t, i) => (t === null ? null : t === 0 ? 0 : (100 * sM[i]) / t));
    const dx = plusDi.map((pd, i) => {
      if (pd === null) return null;
      const sum = pd + minusDi[i];
      return sum === 0 ? 0 : (100 * Math.abs(pd - minusDi[i])) / sum;
    });
    return { plusDi, minusDi, adx: rma(dx, p.adxSmoothing) };
  },
  warmup: (p) => ({ plusDi: p.diLength, minusDi: p.diLength, adx: p.diLength + p.adxSmoothing - 1 }),
  describe: (p) => `DMI(${p.diLength}, ${p.adxSmoothing})`,
};

// ---------------------------------------------------------------- Trend Strength Index
const tsiEntry = {
  def: {
    id: 'trend_strength_index',
    name: 'Trend Strength Index',
    shortName: 'TSI (trend)',
    category: 'Trend',
    description: 'Pearson correlation between price and time over the last n bars: +1 = perfect uptrend, -1 = perfect downtrend.',
    formula:
      'r = corr(src[i-n+1..i], bar index) = Sxy / sqrt(Sxx*Syy) over the last n bars (population form, same as Pine ta.correlation). ' +
      'Null when the price is constant over the window (correlation undefined). First value at bar n-1.',
    kind: 'pane',
    params: [intParam('period', 'Length', 14, 2, 400), sourceParam()],
    outputs: [{ key: 'value', label: 'Trend Strength', plot: 'line', colorSlot: 4 }],
    levels: [
      { value: 0.5, label: '+0.5' },
      { value: 0, label: '0' },
      { value: -0.5, label: '-0.5' },
    ],
    scale: { min: -1, max: 1 },
    supports: null,
    reference: 'TradingView "Trend Strength Index" = ta.correlation(close, bar_index, length).',
  },
  compute(candles, p) {
    const src = getSource(candles, p.source);
    const n = src.length;
    const out = nulls(n);
    const len = p.period;
    const mx = (len - 1) / 2;
    let sxx = 0;
    for (let k = 0; k < len; k++) sxx += (k - mx) ** 2;
    for (let i = len - 1; i < n; i++) {
      let my = 0;
      for (let k = 0; k < len; k++) my += src[i - len + 1 + k];
      my /= len;
      let sxy = 0;
      let syy = 0;
      for (let k = 0; k < len; k++) {
        const dy = src[i - len + 1 + k] - my;
        sxy += (k - mx) * dy;
        syy += dy * dy;
      }
      if (syy === 0) continue;
      out[i] = sxy / Math.sqrt(sxx * syy);
    }
    return { value: out };
  },
  warmup: (p) => ({ value: p.period - 1 }),
  describe: (p) => `Trend Strength Index(${p.period}) of ${p.source}`,
};

// ---------------------------------------------------------------- Vortex
const vortexEntry = {
  def: {
    id: 'vortex',
    name: 'Vortex Indicator',
    shortName: 'Vortex',
    category: 'Trend',
    description: 'VI+ and VI- measure upward and downward trend movement; VI+ above VI- indicates an uptrend.',
    formula:
      'VM+ = |H[i] - L[i-1]|, VM- = |L[i] - H[i-1]|, TR = max(H-L, |H-C[i-1]|, |L-C[i-1]|) (all from bar 1). ' +
      'VI+ = sum(VM+, n)/sum(TR, n), VI- = sum(VM-, n)/sum(TR, n). First value at bar n. Null if sum(TR, n) = 0.',
    kind: 'pane',
    params: [intParam('period', 'Period', 14, 2, 200)],
    outputs: [
      { key: 'plus', label: 'VI+', plot: 'line', colorSlot: 1 },
      { key: 'minus', label: 'VI-', plot: 'line', colorSlot: 2 },
    ],
    levels: [{ value: 1, label: '1.0' }],
    supports: null,
    reference: 'Etienne Botes & Douglas Siepman, TASC January 2010; TradingView "Vortex Indicator".',
  },
  compute(candles, p) {
    const n = candles.length;
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const close = col(candles, 'close');
    const tr = trueRange(high, low, close);
    const plus = nulls(n);
    const minus = nulls(n);
    for (let i = p.period; i < n; i++) {
      let sp = 0;
      let sm = 0;
      let st = 0;
      for (let j = i - p.period + 1; j <= i; j++) {
        sp += Math.abs(high[j] - low[j - 1]);
        sm += Math.abs(low[j] - high[j - 1]);
        st += tr[j];
      }
      if (st === 0) continue;
      plus[i] = sp / st;
      minus[i] = sm / st;
    }
    return { plus, minus };
  },
  warmup: (p) => ({ plus: p.period, minus: p.period }),
  describe: (p) => `Vortex(${p.period})`,
};

// ---------------------------------------------------------------- Williams Alligator
const ALLIGATOR_JAW_SHIFT = 8;
const ALLIGATOR_TEETH_SHIFT = 5;
const ALLIGATOR_LIPS_SHIFT = 3;

const alligatorEntry = {
  def: {
    id: 'alligator',
    name: 'Williams Alligator',
    shortName: 'Alligator',
    category: 'Trend',
    description: 'Three smoothed medians of price (jaw, teeth, lips). Arrays are aligned to the candles; plot them `displacement` bars to the right.',
    formula:
      'SMMA(src, n): first value = SMA of the first n values, then SMMA[i] = (SMMA[i-1]*(n-1) + src[i])/n, applied to hl2 = (H+L)/2. ' +
      'Jaw = SMMA(13) plotted 8 bars right, Teeth = SMMA(8) plotted 5 bars right, Lips = SMMA(5) plotted 3 bars right. ' +
      'Output arrays are NOT shifted; the chart applies `displacement`.',
    kind: 'overlay',
    params: [intParam('jawLength', 'Jaw length', 13, 2, 200), intParam('teethLength', 'Teeth length', 8, 2, 200), intParam('lipsLength', 'Lips length', 5, 2, 200)],
    outputs: [
      { key: 'jaw', label: 'Jaw', plot: 'line', colorSlot: 0, displacement: ALLIGATOR_JAW_SHIFT },
      { key: 'teeth', label: 'Teeth', plot: 'line', colorSlot: 2, displacement: ALLIGATOR_TEETH_SHIFT },
      { key: 'lips', label: 'Lips', plot: 'line', colorSlot: 1, displacement: ALLIGATOR_LIPS_SHIFT },
    ],
    supports: null,
    reference: 'Bill Williams, "Trading Chaos"; TradingView "Williams Alligator" (SMMA of hl2, offsets 8/5/3).',
  },
  compute(candles, p) {
    const hl2 = getSource(candles, 'hl2');
    return { jaw: rma(hl2, p.jawLength), teeth: rma(hl2, p.teethLength), lips: rma(hl2, p.lipsLength) };
  },
  warmup: (p) => ({ jaw: p.jawLength - 1, teeth: p.teethLength - 1, lips: p.lipsLength - 1 }),
  describe: (p) => `Williams Alligator(${p.jawLength}, ${p.teethLength}, ${p.lipsLength}) of hl2`,
};

// ---------------------------------------------------------------- Williams Fractal
const fractalEntry = {
  def: {
    id: 'williams_fractal',
    name: 'Williams Fractal',
    shortName: 'Fractal',
    category: 'Trend',
    description:
      'Marks swing highs and lows. A fractal is only CONFIRMED n bars after the pivot bar: the dot sits on the pivot bar, so it appears with a lag of n bars (the last n bars can never show a fractal yet).',
    formula:
      'Up fractal at bar i: high[i] > high[i-k] and high[i] > high[i+k] for k = 1..n (strict). Down fractal: low[i] < low[i-k] and low[i] < low[i+k] for k = 1..n. ' +
      'The value is high[i] / low[i] on the pivot bar i and null elsewhere. First possible fractal is bar n; the last n bars are always null.',
    kind: 'overlay',
    params: [intParam('periods', 'Bars each side (n)', 2, 1, 20)],
    outputs: [
      { key: 'up', label: 'Fractal High', plot: 'dots', colorSlot: 2 },
      { key: 'down', label: 'Fractal Low', plot: 'dots', colorSlot: 1 },
    ],
    supports: null,
    reference:
      'Bill Williams, "Trading Chaos". Deviation: TradingView\'s built-in also accepts some equal-high patterns; this implementation requires strictly greater/lower values on both sides. Warm-up is a lower bound (first fractal depends on the data).',
  },
  compute(candles, p) {
    const n = candles.length;
    const high = col(candles, 'high');
    const low = col(candles, 'low');
    const up = nulls(n);
    const down = nulls(n);
    for (let i = p.periods; i < n - p.periods; i++) {
      let isUp = true;
      let isDown = true;
      for (let k = 1; k <= p.periods; k++) {
        if (!(high[i] > high[i - k] && high[i] > high[i + k])) isUp = false;
        if (!(low[i] < low[i - k] && low[i] < low[i + k])) isDown = false;
      }
      if (isUp) up[i] = high[i];
      if (isDown) down[i] = low[i];
    }
    return { up, down };
  },
  warmup: (p) => ({ up: p.periods, down: p.periods }),
  describe: (p) => `Williams Fractal(${p.periods})`,
};

// ---------------------------------------------------------------- Zigzag
/**
 * Percentage-reversal zigzag on highs/lows. Returns pivot values on confirmed pivot bars, null elsewhere.
 * Rules:
 *  - up-leg tracks the highest high; a bar that makes a NEW high only extends the leg (never reverses it).
 *    Otherwise the leg reverses when low <= extreme*(1 - dev/100); the extreme becomes a confirmed high pivot.
 *  - down-leg mirrors this with lows (reverse when high >= extreme*(1 + dev/100)).
 *  - before the first leg: the first pivot is decided when a bar rises dev% above the lowest low so far (low pivot) or falls
 *    dev% below the highest high so far (high pivot). A bar satisfying both is ambiguous and decides nothing.
 * The running extreme of the last leg is NOT emitted (unconfirmed).
 */
export function zigzagPivots(high, low, deviation) {
  const n = high.length;
  const out = nulls(n);
  if (n < 2) return out;
  const up = 1 + deviation / 100;
  const down = 1 - deviation / 100;
  let minV = low[0];
  let minI = 0;
  let maxV = high[0];
  let maxI = 0;
  let dir = 0;
  let extV = 0;
  let extI = 0;
  for (let i = 1; i < n; i++) {
    if (dir === 0) {
      const a = high[i] >= minV * up;
      const b = low[i] <= maxV * down;
      if (a && !b) {
        out[minI] = minV;
        dir = 1;
        extV = high[i];
        extI = i;
      } else if (b && !a) {
        out[maxI] = maxV;
        dir = -1;
        extV = low[i];
        extI = i;
      } else {
        if (low[i] < minV) {
          minV = low[i];
          minI = i;
        }
        if (high[i] > maxV) {
          maxV = high[i];
          maxI = i;
        }
      }
    } else if (dir === 1) {
      if (high[i] > extV) {
        extV = high[i];
        extI = i;
      } else if (low[i] <= extV * down) {
        out[extI] = extV;
        dir = -1;
        extV = low[i];
        extI = i;
      }
    } else if (low[i] < extV) {
      extV = low[i];
      extI = i;
    } else if (high[i] >= extV * up) {
      out[extI] = extV;
      dir = 1;
      extV = high[i];
      extI = i;
    }
  }
  return out;
}

const zigzagEntry = {
  def: {
    id: 'zigzag',
    name: 'Zigzag',
    shortName: 'Zigzag',
    category: 'Trend',
    description:
      'Connects confirmed swing highs and lows that reversed by at least the deviation percentage. Values exist only on pivot bars (null elsewhere; the chart connects them). The latest leg is unconfirmed and not drawn; every pivot is only known after the reversal happened (repaint-free but lagging).',
    formula:
      'Track the extreme of the current leg. Reverse only when price retraces >= deviation% from that extreme in the opposite direction ' +
      '(low <= high_extreme*(1-d) or high >= low_extreme*(1+d)); a bar making a new extreme in the current direction never reverses. ' +
      'The previous extreme is then a confirmed pivot, output at its own bar. See zigzagPivots() for the tie/first-leg rules.',
    kind: 'overlay',
    params: [floatParam('deviation', 'Deviation %', 5, 0.1, 50, 0.1)],
    outputs: [{ key: 'value', label: 'Zigzag', plot: 'line', colorSlot: 3 }],
    supports: null,
    reference:
      'Standard percentage-reversal zigzag. Deviation: no depth/backstep parameters (TradingView\'s ZigZag is MT4-style with depth/backstep); pivots use highs/lows. Warm-up 0 is a lower bound: the first pivot appears only after the first reversal.',
  },
  compute: (candles, p) => ({ value: zigzagPivots(col(candles, 'high'), col(candles, 'low'), p.deviation) }),
  warmup: () => ({ value: 0 }),
  describe: (p) => `Zigzag(${fmtNum(p.deviation)}%)`,
};

export const ENTRIES = [
  aroonOscillatorEntry,
  bbtrendEntry,
  chandeKrollEntry,
  chandelierEntry,
  dmiEntry,
  tsiEntry,
  vortexEntry,
  alligatorEntry,
  fractalEntry,
  zigzagEntry,
];

export const ALIASES = {
  Aroon_Oscillator: 'aroon_oscillator',
  BBTrend: 'bbtrend',
  'Chande%1Kroll%1Stop': 'chande_kroll_stop',
  Chandelier_Exit: 'chandelier_exit',
  DMI: 'dmi',
  Trend_Strength_Index: 'trend_strength_index',
  Vortex_Indicator: 'vortex',
  Williams_Alligator: 'alligator',
  Williams_Fractal: 'williams_fractal',
  Zigzag: 'zigzag',
};

export const HIDDEN = {
  'Chop%1Zone':
    'Chop Zone (LazyBear) is a colour-zone script built on an EMA(34) slope angle with constants (range scaling, angle bucketing) that could not be verified against the original public script here; no exact definition, so no approximation is shipped.',
};
