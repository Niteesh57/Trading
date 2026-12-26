/**
 * Pure data helpers for the chart: candle cleaning, indicator plot points (with displacement),
 * live-bar merging, strategy markers and data-source labels. No DOM, no React.
 */

/** Unix seconds for a chart time: number, 'YYYY-MM-DD' string or lightweight-charts BusinessDay object. */
export function timeToSec(t) {
  if (typeof t === 'number') return t;
  if (t && typeof t === 'object' && t.year) return Date.UTC(t.year, t.month - 1, t.day) / 1000;
  if (typeof t === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000;
    const n = Number(t);
    if (Number.isFinite(n)) return n;
  }
  return NaN;
}

const pad2 = (n) => String(n).padStart(2, '0');

/** Stable string key for a chart time regardless of representation. */
export function timeKey(t) {
  if (typeof t === 'number') return String(t);
  if (t && typeof t === 'object' && t.year) return `${t.year}-${pad2(t.month)}-${pad2(t.day)}`;
  return String(t);
}

const isFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Drops invalid rows, defaults volume to 0, sorts by time and keeps the last row per timestamp. */
export function normalizeCandles(raw) {
  if (!Array.isArray(raw)) return [];
  const rows = [];
  for (const c of raw) {
    if (!c || c.time === undefined || c.time === null) continue;
    const open = Number(c.open);
    const high = Number(c.high);
    const low = Number(c.low);
    const close = Number(c.close);
    if (![open, high, low, close].every(Number.isFinite)) continue;
    const volume = Number(c.volume);
    rows.push({ time: c.time, open, high, low, close, volume: Number.isFinite(volume) ? volume : 0, sec: timeToSec(c.time) });
  }
  rows.sort((a, b) => a.sec - b.sec);
  const out = [];
  for (const r of rows) {
    const { sec, ...candle } = r;
    if (out.length && timeToSec(out[out.length - 1].time) === sec) out[out.length - 1] = candle;
    else out.push(candle);
  }
  return out;
}

const DAY = 86400;

function ymd(sec) {
  const d = new Date(sec * 1000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/**
 * `count` times after the last candle, continuing its spacing. Used to plot displaced indicator
 * outputs (Ichimoku spans) beyond the last bar. Daily bars skip weekends; weekly/monthly step by 7 days / 1 month.
 */
export function futureTimes(candles, count) {
  if (!candles?.length || count <= 0) return [];
  const last = candles[candles.length - 1].time;
  const secs = candles.slice(-21).map((c) => timeToSec(c.time));
  const deltas = [];
  for (let i = 1; i < secs.length; i++) if (secs[i] > secs[i - 1]) deltas.push(secs[i] - secs[i - 1]);
  deltas.sort((a, b) => a - b);
  const step = deltas.length ? deltas[Math.floor(deltas.length / 2)] : 60;
  const out = [];
  if (typeof last === 'number') {
    for (let i = 1; i <= count; i++) out.push(last + step * i);
    return out;
  }
  let cur = timeToSec(last);
  for (let i = 0; i < count; i++) {
    if (step >= 27 * DAY) {
      const d = new Date(cur * 1000);
      cur = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) / 1000;
    } else if (step >= 5 * DAY) {
      cur += 7 * DAY;
    } else {
      do {
        cur += DAY;
      } while ([0, 6].includes(new Date(cur * 1000).getUTCDay()));
    }
    out.push(ymd(cur));
  }
  return out;
}

/**
 * Line/histogram points for one indicator output. Warm-up nulls are skipped (not drawn).
 * displacement > 0 plots N bars to the right (may extend past the last candle), < 0 to the left.
 * `pointColor(i, value)` optionally sets a per-point colour.
 */
export function buildPlotPoints(candles, values, { displacement = 0, pointColor } = {}) {
  const out = [];
  if (!Array.isArray(values) || !candles?.length) return out;
  const n = candles.length;
  const future = displacement > 0 ? futureTimes(candles, displacement) : [];
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (!isFiniteNum(v)) continue;
    const j = i + displacement;
    let time;
    if (j < 0) continue;
    if (j < n) time = candles[j].time;
    else time = future[j - n];
    if (time === undefined) continue;
    const point = { time, value: v };
    if (pointColor) {
      const color = pointColor(i, v);
      if (color) point.color = color;
    }
    out.push(point);
  }
  return out;
}

/**
 * Outputs of an indicator definition that are drawn and listed in the legend.
 * A trend overlay's `direction` output is a +1 / -1 flag, not a price: on the price scale it would stretch the axis
 * down to -1 and flatten the candles. It is dropped here and colours the overlay's first output instead (`directional`).
 */
export function drawnOutputs(def) {
  const hasFlag = def.kind === 'overlay' && def.outputs.some((o) => o.key === 'direction');
  if (!hasFlag) return def.outputs.map((output) => ({ output, directional: false }));
  return def.outputs.filter((o) => o.key !== 'direction').map((output, i) => ({ output, directional: i === 0 }));
}

/** Last finite value of an output array (not displaced), or null. */
export function lastValue(values) {
  if (!Array.isArray(values)) return null;
  for (let i = values.length - 1; i >= 0; i--) if (isFiniteNum(values[i])) return values[i];
  return null;
}

/** Compact number for legends: 1.2K / 3.4M for large values, 2-4 decimals otherwise. */
export function formatIndicatorValue(v) {
  if (!isFiniteNum(v)) return '-';
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e5) return `${(v / 1e3).toFixed(1)}K`;
  if (a >= 100) return v.toFixed(2);
  if (a >= 1) return v.toFixed(3);
  return v.toFixed(4);
}

/**
 * History candles followed by live bars. A live bar replaces a history bar with the same time.
 * `tail` is an array of bars sorted by time.
 */
export function mergeLiveBars(history, tail) {
  if (!tail?.length) return history;
  const firstSec = timeToSec(tail[0].time);
  let cut = history.length;
  while (cut > 0 && timeToSec(history[cut - 1].time) >= firstSec) cut--;
  return history.slice(0, cut).concat(tail);
}

/** Upper bound for live bars kept in memory (seconds mode produces up to ~23k bars a session at 1s). */
export const MAX_LIVE_BARS = 10000;

/**
 * Adds / replaces one live bar in `tail` (pure: returns a new array, never mutates).
 * Safe against lightweight-charts' "Cannot update oldest data":
 *  - a bar older than the last history bar is rejected;
 *  - a bar older than the newest live bar is accepted only if it replaces a live bar with the same time.
 * The oldest live bars are dropped beyond `maxBars`.
 * @returns {{ tail: object[], accepted: boolean }}
 */
export function mergeLiveBar(history, tail, bar, { maxBars = MAX_LIVE_BARS } = {}) {
  const reject = { tail, accepted: false };
  const barSec = timeToSec(bar?.time);
  if (!Number.isFinite(barSec)) return reject;
  const lastHistory = history?.length ? timeToSec(history[history.length - 1].time) : -Infinity;
  if (barSec < lastHistory) return reject;
  const n = tail.length;
  const newest = n ? timeToSec(tail[n - 1].time) : -Infinity;
  let next;
  if (barSec > newest) {
    next = tail.concat([bar]);
  } else if (barSec === newest) {
    next = tail.slice(0, n - 1);
    next.push(bar);
  } else {
    let idx = -1;
    for (let i = n - 2; i >= 0; i--) {
      const t = timeToSec(tail[i].time);
      if (t === barSec) {
        idx = i;
        break;
      }
      if (t < barSec) break;
    }
    if (idx < 0) return reject;
    next = tail.slice();
    next[idx] = bar;
  }
  if (next.length > maxBars) next = next.slice(next.length - maxBars);
  return { tail: next, accepted: true };
}

/** True when at least one candle carries volume (an all-zero series means the provider has none). */
export function hasVolumeData(candles) {
  if (!Array.isArray(candles)) return false;
  for (let i = candles.length - 1; i >= 0; i--) if (candles[i] && candles[i].volume > 0) return true;
  return false;
}

/** Folds a price into the last history bar (daily and longer intervals, where live bars are not re-bucketed). */
export function foldTickIntoBar(bar, price) {
  return { ...bar, close: price, high: Math.max(bar.high, price), low: Math.min(bar.low, price) };
}

/** Intervals whose live bar can be bucketed from the epoch (bars align to the clock). */
export function canBucketLive(interval) {
  const s = String(interval || '').toLowerCase();
  return /^\d+s$/.test(s) || /^(1|2|3|5|15|30)m$/.test(s);
}

/**
 * Markers for createSeriesMarkers(): entry = arrow up below the bar, exit = arrow down above the bar.
 * `colors` = { gain, loss }. The selected trade's markers are drawn larger.
 */
export function buildStrategyMarkers(result, colors, selectedTradeId = null) {
  if (!result?.signals?.length) return [];
  const trades = result.trades || [];
  const byEntry = new Map();
  const byExit = new Map();
  for (const t of trades) {
    byEntry.set(t.entryIndex, t);
    if (t.exitIndex !== undefined && t.exitIndex !== null) byExit.set(t.exitIndex, t);
  }
  const markers = result.signals.map((s) => {
    const entry = s.type === 'entry';
    const trade = entry ? byEntry.get(s.index) : byExit.get(s.index);
    const selected = selectedTradeId !== null && trade && trade.id === selectedTradeId;
    let text = entry ? 'Buy' : 'Sell';
    if (!entry && trade && isFiniteNum(trade.pnlPct)) text = `Sell ${trade.pnlPct >= 0 ? '+' : ''}${trade.pnlPct.toFixed(1)}%`;
    return {
      time: s.time,
      position: entry ? 'belowBar' : 'aboveBar',
      shape: entry ? 'arrowUp' : 'arrowDown',
      color: entry ? colors.gain : colors.loss,
      text,
      size: selected ? 2 : 1,
    };
  });
  markers.sort((a, b) => timeToSec(a.time) - timeToSec(b.time));
  return markers;
}

/** Logical range (bar indexes) that frames a trade with some padding. */
export function tradeFocusRange(trade, totalBars, pad = 12) {
  if (!trade) return null;
  const from = Math.max(0, trade.entryIndex - pad);
  const endIdx = trade.exitIndex !== undefined && trade.exitIndex !== null ? trade.exitIndex : totalBars - 1;
  const to = Math.min(Math.max(totalBars - 1, 0), endIdx + pad);
  return { from, to: Math.max(to, from + 1) };
}

/** Text lines describing where the candles come from, shown next to the chart. */
export function describeDataSource({ adjusted, requestedInterval, interval, liveOnly, isStale }) {
  const parts = [adjusted === false ? 'Raw prices' : 'Prices adjusted for splits & dividends'];
  const req = requestedInterval ? String(requestedInterval).toLowerCase() : null;
  const real = interval ? String(interval).toLowerCase() : null;
  let intervalNote = null;
  if (liveOnly) intervalNote = `Building ${req} candles from live ticks`;
  else if (req && real && req !== real) intervalNote = `Showing ${INTERVAL_WORDS[real] || real} data`;
  return { adjustedLabel: parts[0], intervalNote, stale: Boolean(isStale) };
}

const INTERVAL_WORDS = {
  '1m': '1-minute',
  '2m': '2-minute',
  '3m': '3-minute',
  '5m': '5-minute',
  '15m': '15-minute',
  '30m': '30-minute',
  '60m': '1-hour',
  '1h': '1-hour',
  '4h': '4-hour',
  '1d': 'daily',
  '1wk': 'weekly',
  '1mo': 'monthly',
};
