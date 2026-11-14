/**
 * Numeric helpers shared by every indicator. Pure functions, no DOM/React.
 *
 * Convention: every helper returns an array with the same length as its input.
 * Positions without enough data are `null` (never a fallback value).
 * Inputs may carry LEADING nulls (a series that itself has a warm-up); the helpers start at the first
 * non-null value, so indicators can be chained (MACD signal, Stochastic %D, StochRSI ...).
 */

export const nulls = (n) => new Array(n).fill(null);

export function firstValid(values) {
  for (let i = 0; i < values.length; i++) if (values[i] !== null && values[i] !== undefined) return i;
  return -1;
}

/** Number of leading nulls. */
export function leadingNulls(values) {
  const i = firstValid(values);
  return i < 0 ? values.length : i;
}

/** Simple moving average. First value at (first valid index + p - 1). */
export function sma(values, p) {
  const n = values.length;
  const out = nulls(n);
  const s = firstValid(values);
  if (s < 0) return out;
  for (let i = s + p - 1; i < n; i++) {
    let sum = 0;
    for (let j = i - p + 1; j <= i; j++) sum += values[j];
    out[i] = sum / p;
  }
  return out;
}

/** Exponential smoothing with the given alpha, seeded by the SMA of the first p values (TA-Lib convention). */
function seededSmoothing(values, p, alpha) {
  const n = values.length;
  const out = nulls(n);
  const s = firstValid(values);
  if (s < 0 || n - s < p) return out;
  let sum = 0;
  for (let j = s; j < s + p; j++) sum += values[j];
  let prev = sum / p;
  out[s + p - 1] = prev;
  for (let i = s + p; i < n; i++) {
    prev = alpha * values[i] + (1 - alpha) * prev;
    out[i] = prev;
  }
  return out;
}

/** EMA, alpha = 2/(p+1), seeded with the SMA of the first p values. */
export const ema = (values, p) => seededSmoothing(values, p, 2 / (p + 1));

/** Wilder's RMA, alpha = 1/p, seeded with the SMA of the first p values. */
export const rma = (values, p) => seededSmoothing(values, p, 1 / p);

/** Linearly weighted moving average (newest bar has weight p). */
export function wma(values, p) {
  const n = values.length;
  const out = nulls(n);
  const s = firstValid(values);
  if (s < 0) return out;
  const denom = (p * (p + 1)) / 2;
  for (let i = s + p - 1; i < n; i++) {
    let sum = 0;
    for (let k = 0; k < p; k++) sum += values[i - p + 1 + k] * (k + 1);
    out[i] = sum / denom;
  }
  return out;
}

/** Population standard deviation (divide by p), as used by Bollinger Bands. */
export function stdev(values, p) {
  const n = values.length;
  const out = nulls(n);
  const s = firstValid(values);
  if (s < 0) return out;
  for (let i = s + p - 1; i < n; i++) {
    let mean = 0;
    for (let j = i - p + 1; j <= i; j++) mean += values[j];
    mean /= p;
    let sq = 0;
    for (let j = i - p + 1; j <= i; j++) sq += (values[j] - mean) ** 2;
    out[i] = Math.sqrt(sq / p);
  }
  return out;
}

export function highest(values, p) {
  const n = values.length;
  const out = nulls(n);
  const s = firstValid(values);
  if (s < 0) return out;
  for (let i = s + p - 1; i < n; i++) {
    let m = -Infinity;
    for (let j = i - p + 1; j <= i; j++) if (values[j] > m) m = values[j];
    out[i] = m;
  }
  return out;
}

export function lowest(values, p) {
  const n = values.length;
  const out = nulls(n);
  const s = firstValid(values);
  if (s < 0) return out;
  for (let i = s + p - 1; i < n; i++) {
    let m = Infinity;
    for (let j = i - p + 1; j <= i; j++) if (values[j] < m) m = values[j];
    out[i] = m;
  }
  return out;
}

/** True range. Bar 0 = high - low (no previous close). */
export function trueRange(high, low, close) {
  const n = high.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) out[i] = high[i] - low[i];
    else out[i] = Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1]));
  }
  return out;
}

/** Wilder ATR: RMA of the true range, seeded with the SMA of the first p TRs (first value at index p-1). */
export const atr = (high, low, close, p) => rma(trueRange(high, low, close), p);
