/**
 * Real-time candle aggregator: turns quote ticks from the live socket into OHLCV bars.
 *
 * Tick shape (see backend/app/services/live_market_service.py `_for_ticker`):
 *   { type:'tick', symbol, price, change, change_percent, volume, timestamp, ... }
 *   - price      last traded price (TradingView `lp`)
 *   - timestamp  UNIX SECONDS of the last trade (`lp_time`); falls back to the hub's wall clock when the
 *                feed did not send one. Milliseconds are also accepted (auto-detected).
 *   - volume     CUMULATIVE volume of the current trading day (TradingView `volume`), NOT the size of the
 *                last trade. Per-bar volume is therefore the DELTA between consecutive ticks.
 *                Pass { volumeMode: 'trade' } if a feed ever sends per-trade sizes (they are summed instead).
 *
 * Rules (documented decisions):
 *  - Bar boundaries: < 1h epoch aligned (1s..30m); 1h and 4h aligned to the exchange clock (America/New_York),
 *    anchored at 09:30 like the history bars (hourly bars start at :30, 4h bars at 09:30/13:30/...).
 *    A tick that falls inside the span of the current (seeded) bar always belongs to that bar, so a history
 *    grid that differs from ours never creates an overlapping bar.
 *  - A new bar opens at the FIRST TICK price (TradingView behaviour), not at the previous close.
 *  - Ticks older than the current bar are ignored (lightweight-charts throws on `update()` with older time).
 *    A late tick inside the current bar only widens high/low; it never moves close or volume.
 *  - Volume: first tick only sets the baseline (0 delta), a cumulative drop of more than 50% is a session
 *    reset (delta = new value), a small drop is a provider glitch (ignored), duplicates give delta 0.
 *  - Daily and longer intervals are not re-bucketed: ticks fold into the last bar (for 1d a tick on a later
 *    exchange date opens the new day's bar).
 *  - With no bar yet, a tick older than `maxStaleFirstTickSec` (cached quote replayed on subscribe) only sets
 *    the volume baseline and creates no bar (no phantom bars from yesterday's last trade).
 */

export const EXCHANGE_TZ = 'America/New_York';

export function parseIntervalToSeconds(interval) {
  const m = /^(\d+)\s*(mo|wk|s|m|h|d|w)$/.exec(String(interval ?? '').toLowerCase().trim());
  if (!m) return 60;
  const n = parseInt(m[1], 10);
  if (!(n > 0)) return 60;
  switch (m[2]) {
    case 's': return n;
    case 'm': return n * 60;
    case 'h': return n * 3600;
    case 'd': return n * 86400;
    case 'w':
    case 'wk': return n * 7 * 86400;
    case 'mo': return n * 30 * 86400;
    default: return 60;
  }
}

/** 'bucket' = live bars are bucketed by the clock; 'fold' = ticks fold into the last bar (daily and longer). */
export function liveModeFor(interval) {
  return parseIntervalToSeconds(interval) >= 86400 ? 'fold' : 'bucket';
}

/** Tick time in whole UNIX seconds. Accepts seconds, milliseconds, numeric strings and ISO strings. */
export function normalizeTickTime(ts, nowSec = Date.now() / 1000) {
  let n = typeof ts === 'string' ? (ts.trim() !== '' && Number.isFinite(Number(ts)) ? Number(ts) : Date.parse(ts) / 1000) : Number(ts);
  if (ts === null || ts === undefined || !Number.isFinite(n) || n <= 0) return Math.floor(nowSec);
  if (typeof ts === 'number' || (typeof ts === 'string' && Number.isFinite(Number(ts)))) {
    if (n > 1e11) n /= 1000; // milliseconds
  }
  return Math.floor(n);
}

/* ── exchange time zone helpers (DST aware, no dependencies) ─────────────── */

let nyFormatter = null;
export function nyParts(sec) {
  if (!nyFormatter) {
    nyFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone: EXCHANGE_TZ,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
  }
  const out = {};
  for (const p of nyFormatter.formatToParts(new Date(sec * 1000))) if (p.type !== 'literal') out[p.type] = Number(p.value);
  out.hour %= 24;
  return out;
}

/** Local time minus UTC, in seconds, at the given instant (EDT = -14400, EST = -18000). */
export function nyOffsetSeconds(sec) {
  const p = nyParts(sec);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) / 1000 - Math.floor(sec);
}

/** UNIX seconds of a New York wall-clock time. */
export function nyLocalToEpoch(year, month, day, hour = 0, minute = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute) / 1000;
  let t = wall;
  for (let i = 0; i < 3; i++) t = wall - nyOffsetSeconds(t);
  return t;
}

const pad2 = (n) => String(n).padStart(2, '0');
export function nyDateString(sec) {
  const p = nyParts(sec);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** Start (UNIX seconds) of the bar of length `step` seconds that contains `sec`. */
export function bucketStart(sec, step) {
  if (step < 3600) return Math.floor(sec / step) * step;
  const p = nyParts(sec);
  const anchor = nyLocalToEpoch(p.year, p.month, p.day, 9, 30);
  return anchor + Math.floor((sec - anchor) / step) * step;
}

/* ── aggregator ──────────────────────────────────────────────────────────── */

export class CandleAggregator {
  /**
   * @param {string} interval e.g. '5s', '1m', '4h', '1d'
   * @param {{ volumeMode?: 'cumulative'|'trade', maxStaleFirstTickSec?: number, now?: () => number }} options
   *   `now` returns the current time in UNIX seconds (injectable for tests).
   */
  constructor(interval = '1m', options = {}) {
    this.volumeMode = options.volumeMode || 'cumulative';
    this.maxStaleFirstTickSec = options.maxStaleFirstTickSec ?? 300;
    this.now = options.now || (() => Date.now() / 1000);
    this.setInterval(interval);
  }

  setInterval(interval) {
    this.interval = interval;
    this.intervalSeconds = parseIntervalToSeconds(interval);
    this.fold = this.intervalSeconds >= 86400;
    this.daily = String(interval).toLowerCase() === '1d';
    this.reset();
  }

  reset() {
    this.currentBar = null;
    this.lastTickTime = null;
    this.lastCumVolume = null;
  }

  /** Continue the latest history candle (its OHLC and volume carry on; the first live tick must not shrink them). */
  seed(lastCandle) {
    if (!lastCandle) return;
    this.currentBar = {
      time: lastCandle.time,
      open: lastCandle.open,
      high: lastCandle.high,
      low: lastCandle.low,
      close: lastCandle.close,
      volume: lastCandle.volume || 0,
    };
    this.lastTickTime = null;
    this.lastCumVolume = null;
  }

  /** Volume added by this tick, and the new baseline bookkeeping. */
  _volumeDelta(tick) {
    const raw = Number(tick.volume);
    if (tick.volume === undefined || tick.volume === null || !Number.isFinite(raw) || raw < 0) return 0;
    if (this.volumeMode === 'trade') return raw;
    const prev = this.lastCumVolume;
    if (prev === null) {
      this.lastCumVolume = raw;
      return 0;
    }
    if (raw >= prev) {
      this.lastCumVolume = raw;
      return raw - prev;
    }
    if (raw < prev * 0.5) {
      this.lastCumVolume = raw; // new session: the counter restarted
      return raw;
    }
    return 0; // small decrease: provider glitch, keep the baseline
  }

  _result(isNewBar) {
    return { isNewBar, bar: { ...this.currentBar } };
  }

  /**
   * Ingest a live tick. Returns { isNewBar, bar } or null when the tick is invalid, stale or older than the
   * current bar (nothing to draw).
   */
  addTick(tick) {
    if (!tick || tick.price === undefined || tick.price === null) return null;
    const price = Number(tick.price);
    if (!Number.isFinite(price) || price <= 0) return null;

    const nowSec = this.now();
    const tickSec = normalizeTickTime(tick.timestamp ?? tick.time, nowSec);
    const cur = this.currentBar;

    if (this.fold) return this._addFolded(tick, price, tickSec);

    const step = this.intervalSeconds;
    let bucket = bucketStart(tickSec, step);

    if (!cur) {
      if (nowSec - tickSec > this.maxStaleFirstTickSec) {
        this._volumeDelta(tick); // baseline only
        return null;
      }
      this.currentBar = { time: bucket, open: price, high: price, low: price, close: price, volume: 0 };
      this.currentBar.volume = this._volumeDelta(tick);
      this.lastTickTime = tickSec;
      return this._result(true);
    }

    const curTime = typeof cur.time === 'number' ? cur.time : Math.floor(Date.parse(cur.time) / 1000);
    if (tickSec >= curTime && tickSec < curTime + step) bucket = curTime;
    if (bucket < curTime) return null;

    if (bucket === curTime) {
      if (this.lastTickTime !== null && tickSec < this.lastTickTime) {
        cur.high = Math.max(cur.high, price);
        cur.low = Math.min(cur.low, price);
        return this._result(false);
      }
      cur.close = price;
      cur.high = Math.max(cur.high, price);
      cur.low = Math.min(cur.low, price);
      cur.volume += this._volumeDelta(tick);
      this.lastTickTime = tickSec;
      return this._result(false);
    }

    this.currentBar = { time: bucket, open: price, high: price, low: price, close: price, volume: 0 };
    this.currentBar.volume = this._volumeDelta(tick);
    this.lastTickTime = tickSec;
    return this._result(true);
  }

  _addFolded(tick, price, tickSec) {
    let cur = this.currentBar;
    if (!cur) return null;
    let isNew = false;
    if (this.daily && typeof cur.time === 'string') {
      const date = nyDateString(tickSec);
      if (date < cur.time) return null;
      if (date > cur.time) {
        cur = this.currentBar = { time: date, open: price, high: price, low: price, close: price, volume: 0 };
        this.lastTickTime = null;
        isNew = true;
      }
    }
    if (!isNew && this.lastTickTime !== null && tickSec < this.lastTickTime) {
      cur.high = Math.max(cur.high, price);
      cur.low = Math.min(cur.low, price);
      return this._result(false);
    }
    cur.close = price;
    cur.high = Math.max(cur.high, price);
    cur.low = Math.min(cur.low, price);
    cur.volume += this._volumeDelta(tick);
    this.lastTickTime = tickSec;
    return this._result(isNew);
  }
}
