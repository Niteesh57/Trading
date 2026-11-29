/** Small formatting helpers shared by the ticker tabs. */

/** Ratio (0.123) → "12.30%". Returns '—' for empty values. */
export function fmtRatioPct(v, digits = 2) {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '—';
  return `${(Number(v) * 100).toFixed(digits)}%`;
}

/** Plain number with fixed decimals, '—' when missing or zero-ish falsy. */
export function fmtNum(v, digits = 2) {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '—';
  return Number(v).toFixed(digits);
}

/** True when a value is a usable finite number. */
export function isNum(v) {
  return v != null && v !== '' && Number.isFinite(Number(v));
}

/** Use the displayed annual cash dividend and quote on the same per-share basis. */
export function dividendYieldRatio({ dividendRate, currentPrice, dividendYield }) {
  if (isNum(dividendRate) && Number(dividendRate) >= 0 && isNum(currentPrice) && Number(currentPrice) > 0) {
    return Number(dividendRate) / Number(currentPrice);
  }
  return isNum(dividendYield) ? Number(dividendYield) : null;
}

/** Clamp a value into 0..100. */
export function clampPct(v) {
  return Math.max(0, Math.min(100, Number(v) || 0));
}
