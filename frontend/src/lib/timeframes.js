/**
 * Timeframe vocabulary and "supports" rules shared by indicators, strategies and the chart UI.
 *
 * An indicator or strategy declares `supports`:
 *   null                                  -> works on any interval and period (nothing is disabled)
 *   { intervals?, periods?, minBars?, note }  -> only these intervals / periods; omit a key for "any"
 *
 * The chart combines the `supports` of everything that is applied and disables the intervals/periods
 * that would break one of them, showing the notes as the reason.
 */
import { PERIOD_INTERVAL_RULES } from './chartIntervals.js';

export const SECONDS_INTERVALS = ['1s', '2s', '3s', '5s', '15s', '30s'];
export const MINUTE_INTERVALS = ['1m', '2m', '3m', '5m', '15m', '30m'];
export const HOUR_INTERVALS = ['1h', '4h'];
export const DAILY_PLUS_INTERVALS = ['1d', '1wk', '1mo'];
export const INTRADAY_INTERVALS = [...SECONDS_INTERVALS, ...MINUTE_INTERVALS, ...HOUR_INTERVALS];
export const ALL_INTERVALS = [...INTRADAY_INTERVALS, ...DAILY_PLUS_INTERVALS];
export const ALL_PERIODS = ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max'];

export const isSecondsInterval = (i) => SECONDS_INTERVALS.includes(String(i).toLowerCase());
export const isIntradayInterval = (i) => INTRADAY_INTERVALS.includes(String(i).toLowerCase());

/** Normalises a `supports` value: null/undefined/{} -> null (no restriction). */
export function normalizeSupports(supports) {
  if (!supports) return null;
  const hasIntervals = Array.isArray(supports.intervals) && supports.intervals.length > 0;
  const hasPeriods = Array.isArray(supports.periods) && supports.periods.length > 0;
  if (!hasIntervals && !hasPeriods && !supports.minBars) return null;
  return {
    intervals: hasIntervals ? supports.intervals.map((i) => String(i).toLowerCase()) : null,
    periods: hasPeriods ? supports.periods.map((p) => String(p).toLowerCase()) : null,
    minBars: supports.minBars || 0,
    note: supports.note || '',
  };
}

/**
 * Combines the restrictions of several items.
 * @param {Array<{id: string, name?: string, supports: object|null}>} items
 * @returns {null | {intervals: Set<string>|null, periods: Set<string>|null, minBars: number, notes: {by: string, text: string}[]}}
 */
export function combineSupports(items = []) {
  let intervals = null;
  let periods = null;
  let minBars = 0;
  const notes = [];
  for (const item of items) {
    const s = normalizeSupports(item?.supports);
    if (!s) continue;
    if (s.intervals) intervals = intervals ? new Set(s.intervals.filter((i) => intervals.has(i))) : new Set(s.intervals);
    if (s.periods) periods = periods ? new Set(s.periods.filter((p) => periods.has(p))) : new Set(s.periods);
    minBars = Math.max(minBars, s.minBars);
    if (s.note) notes.push({ by: item.name || item.id, text: s.note });
  }
  if (!intervals && !periods && !minBars) return null;
  return { intervals, periods, minBars, notes };
}

export const isIntervalAllowed = (combined, interval) =>
  !combined?.intervals || combined.intervals.has(String(interval).toLowerCase());

export const isPeriodAllowed = (combined, period) =>
  !combined?.periods || combined.periods.has(String(period).toLowerCase());

/** True when both the period and the interval are allowed AND the provider can serve that pair. */
export function isComboAllowed(combined, period, interval) {
  const rule = PERIOD_INTERVAL_RULES[String(period).toLowerCase()];
  const providerOk = !rule || rule.allowedIntervals.includes(String(interval).toLowerCase());
  return providerOk && isPeriodAllowed(combined, period) && isIntervalAllowed(combined, interval);
}

/** Intervals that can be used with `period` given the combined restrictions. */
export function allowedIntervalsFor(combined, period) {
  const rule = PERIOD_INTERVAL_RULES[String(period).toLowerCase()];
  const base = rule ? rule.allowedIntervals : ALL_INTERVALS;
  return base.filter((i) => isIntervalAllowed(combined, i));
}

/**
 * Picks the closest valid {period, interval} to the current selection. Returns the current
 * selection unchanged when it is already valid, or null when nothing can satisfy the restrictions.
 */
export function nearestValidCombo(combined, current) {
  const { period, interval } = current;
  if (isComboAllowed(combined, period, interval)) return { period, interval };

  const tryPeriod = (p) => {
    if (!isPeriodAllowed(combined, p)) return null;
    const rule = PERIOD_INTERVAL_RULES[p];
    const options = allowedIntervalsFor(combined, p);
    if (!options.length) return null;
    const preferred = options.includes(interval) ? interval : options.includes(rule?.defaultInterval) ? rule.defaultInterval : options[0];
    return { period: p, interval: preferred };
  };

  const same = tryPeriod(String(period).toLowerCase());
  if (same) return same;

  // Walk outward from the current period to the closest period that works.
  const idx = Math.max(0, ALL_PERIODS.indexOf(String(period).toLowerCase()));
  for (let d = 1; d < ALL_PERIODS.length; d++) {
    for (const j of [idx + d, idx - d]) {
      if (j >= 0 && j < ALL_PERIODS.length) {
        const hit = tryPeriod(ALL_PERIODS[j]);
        if (hit) return hit;
      }
    }
  }
  return null;
}

/** Human readable reason for a disabled option, e.g. "VWAP works on intraday intervals only". */
export function disabledReason(combined) {
  if (!combined?.notes?.length) return 'Not supported by an applied indicator or strategy';
  return combined.notes.map((n) => `${n.by}: ${n.text}`).join(' Â· ');
}
