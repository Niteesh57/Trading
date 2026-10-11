/**
 * Real-Time Candle Bar Aggregator.
 * Accumulates sub-second quote ticks into discrete OHLCV candle bars for any resolution,
 * including high-frequency seconds (1s, 2s, 3s, 5s) and minutes (1m, 2m, 3m).
 */

export function parseIntervalToSeconds(interval) {
  if (!interval) return 60;
  const str = String(interval).toLowerCase().trim();

  if (str.endsWith('s')) {
    const s = parseInt(str.slice(0, -1), 10);
    return isNaN(s) ? 3 : s;
  }
  if (str.endsWith('m')) {
    const m = parseInt(str.slice(0, -1), 10);
    return isNaN(m) ? 60 : m * 60;
  }
  if (str.endsWith('h')) {
    const h = parseInt(str.slice(0, -1), 10);
    return isNaN(h) ? 3600 : h * 3600;
  }
  if (str.endsWith('d') || str === '1d') {
    return 86400;
  }
  if (str.endsWith('w') || str === '1wk') {
    return 86400 * 7;
  }
  return 60;
}

export class CandleAggregator {
  constructor(interval = '1m') {
    this.interval = interval;
    this.intervalSeconds = parseIntervalToSeconds(interval);
    this.currentBar = null;
    this.lastTickTime = null;
  }

  setInterval(interval) {
    this.interval = interval;
    this.intervalSeconds = parseIntervalToSeconds(interval);
    this.currentBar = null;
  }

  /**
   * Seed the aggregator with the latest historical candle.
   */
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
  }

  /**
   * Ingest a live price tick from the WebSocket.
   * Returns:
   *  { isNewBar: boolean, bar: { time, open, high, low, close, volume } }
   *  or null if tick is invalid.
   */
  addTick(tick) {
    if (!tick || tick.price === undefined || tick.price === null) return null;
    const price = Number(tick.price);
    if (isNaN(price)) return null;

    const tickEpochSec = tick.timestamp ? Math.floor(Number(tick.timestamp)) : Math.floor(Date.now() / 1000);
    const bucketTime = Math.floor(tickEpochSec / this.intervalSeconds) * this.intervalSeconds;

    // First bar ever
    if (!this.currentBar) {
      this.currentBar = {
        time: bucketTime,
        open: price,
        high: price,
        low: price,
        close: price,
        volume: tick.volume ? Number(tick.volume) : 0,
      };
      this.lastTickTime = tickEpochSec;
      return { isNewBar: true, bar: { ...this.currentBar } };
    }

    // Check if tick belongs to the same bar time window
    const currentBarTime = typeof this.currentBar.time === 'number'
      ? this.currentBar.time
      : Math.floor(new Date(this.currentBar.time).getTime() / 1000);

    if (bucketTime <= currentBarTime) {
      // Update running bar
      this.currentBar.close = price;
      this.currentBar.high = Math.max(this.currentBar.high, price);
      this.currentBar.low = Math.min(this.currentBar.low, price);
      if (tick.volume) {
        this.currentBar.volume = Number(tick.volume);
      }
      this.lastTickTime = tickEpochSec;
      return { isNewBar: false, bar: { ...this.currentBar } };
    } else {
      // Bar time expired -> roll to new bar
      const newBar = {
        time: bucketTime,
        open: this.currentBar.close, // open at previous close or current price
        high: Math.max(this.currentBar.close, price),
        low: Math.min(this.currentBar.close, price),
        close: price,
        volume: tick.volume ? Number(tick.volume) : 0,
      };
      this.currentBar = newBar;
      this.lastTickTime = tickEpochSec;
      return { isNewBar: true, bar: { ...newBar } };
    }
  }
}
