/**
 * Pure Candle Math & Transformations for QuantPulse Advanced Charting.
 * Supports:
 * - Heikin-Ashi (HA)
 * - Hollow Candlesticks
 * - OHLC Bars
 * - Line & Area
 * - Baseline (relative to previous close or base price)
 */

/**
 * Sanitize and strictly deduplicate candle / indicator series data for Lightweight Charts.
 * Lightweight Charts throws a hard assertion error if timestamps are non-ascending or identical.
 */
export function sanitizeSeriesData(data) {
  if (!Array.isArray(data) || data.length === 0) return [];

  // Parse time into comparable numeric representation (unix seconds)
  const sorted = [...data].sort((a, b) => {
    if (!a || !b) return 0;
    const tA = typeof a.time === 'number' ? a.time : (new Date(a.time).getTime() / 1000);
    const tB = typeof b.time === 'number' ? b.time : (new Date(b.time).getTime() / 1000);
    return tA - tB;
  });

  const unique = [];
  for (let i = 0; i < sorted.length; i++) {
    const item = sorted[i];
    if (!item || item.time === undefined || item.time === null) continue;
    if (unique.length === 0) {
      unique.push(item);
    } else {
      const prev = unique[unique.length - 1];
      const prevTime = typeof prev.time === 'number' ? prev.time : (new Date(prev.time).getTime() / 1000);
      const currTime = typeof item.time === 'number' ? item.time : (new Date(item.time).getTime() / 1000);
      if (currTime > prevTime) {
        unique.push(item);
      } else {
        // Same timestamp: overwrite with latest bar values to guarantee uniqueness
        unique[unique.length - 1] = item;
      }
    }
  }
  return unique;
}

/**
 * Compute Heikin-Ashi candles from standard OHLCV candle array.
 * Formula:
 * - Close_HA = (Open + High + Low + Close) / 4
 * - Open_HA = (Open_HA_prev + Close_HA_prev) / 2  (for first bar: (Open + Close) / 2)
 * - High_HA = max(High, Open_HA, Close_HA)
 * - Low_HA = min(Low, Open_HA, Close_HA)
 */
export function computeHeikinAshi(rawCandles) {
  const candles = sanitizeSeriesData(rawCandles);
  if (!candles || candles.length === 0) return [];

  const haCandles = [];
  let prevHaOpen = null;
  let prevHaClose = null;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const haClose = (c.open + c.high + c.low + c.close) / 4;
    const haOpen = i === 0 ? (c.open + c.close) / 2 : (prevHaOpen + prevHaClose) / 2;
    const haHigh = Math.max(c.high, haOpen, haClose);
    const haLow = Math.min(c.low, haOpen, haClose);

    haCandles.push({
      time: c.time,
      open: Number(haOpen.toFixed(4)),
      high: Number(haHigh.toFixed(4)),
      low: Number(haLow.toFixed(4)),
      close: Number(haClose.toFixed(4)),
      // Maintain color hints for up / down
      color: haClose >= haOpen ? '#10b981' : '#ef4444',
      borderColor: haClose >= haOpen ? '#10b981' : '#ef4444',
      wickColor: haClose >= haOpen ? '#10b981' : '#ef4444',
    });

    prevHaOpen = haOpen;
    prevHaClose = haClose;
  }

  return haCandles;
}

/**
 * Format Hollow Candlesticks from standard candle array.
 * Trading logic:
 * - Up vs Previous Close (Close >= prevClose): Green
 * - Down vs Previous Close (Close < prevClose): Red
 * - Hollow Body (Close >= Open): Body matches background (hollow), border & wicks colored
 * - Solid Body (Close < Open): Body filled solid with color
 */
export function computeHollowCandles(rawCandles, backgroundColor = '#ffffff') {
  const candles = sanitizeSeriesData(rawCandles);
  if (!candles || candles.length === 0) return [];

  return candles.map((c, i) => {
    const prevClose = i > 0 ? candles[i - 1].close : c.open;
    const isUpVsPrev = c.close >= prevClose;
    const isHollow = c.close >= c.open; // Hollow when intraday close is higher than open

    const strokeColor = isUpVsPrev ? '#10b981' : '#ef4444';
    const fillColor = isHollow ? backgroundColor : strokeColor;

    return {
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      color: fillColor,
      borderColor: strokeColor,
      wickColor: strokeColor,
    };
  });
}

/**
 * Format OHLC Bars for Lightweight Charts BarSeries.
 */
export function computeOHLCBars(rawCandles) {
  const candles = sanitizeSeriesData(rawCandles);
  if (!candles || candles.length === 0) return [];

  return candles.map((c) => ({
    time: c.time,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
    color: c.close >= c.open ? '#10b981' : '#ef4444',
  }));
}

/**
 * Extract clean Line series data ({ time, value }).
 */
export function computeLineSeries(rawCandles) {
  const candles = sanitizeSeriesData(rawCandles);
  if (!candles || candles.length === 0) return [];
  return candles.map((c) => ({
    time: c.time,
    value: c.close,
  }));
}

/**
 * Extract clean Area series data with optional color styling.
 */
export function computeAreaSeries(rawCandles) {
  const candles = sanitizeSeriesData(rawCandles);
  if (!candles || candles.length === 0) return [];
  return candles.map((c) => ({
    time: c.time,
    value: c.close,
  }));
}

/**
 * Format Baseline series data relative to a baseline price.
 */
export function computeBaselineSeries(rawCandles, baselinePrice = null) {
  const candles = sanitizeSeriesData(rawCandles);
  if (!candles || candles.length === 0) return { data: [], baseValue: 0 };
  const base = baselinePrice ?? candles[0].close;

  return {
    data: candles.map((c) => ({
      time: c.time,
      value: c.close,
    })),
    baseValue: base,
  };
}
