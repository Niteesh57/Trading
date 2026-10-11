/**
 * Core mathematical and statistical primitives for technical analysis.
 */

// Simple Moving Average
export function calcSMA(values, period) {
  const result = new Array(values.length).fill(null);
  if (!values || values.length < period) return result;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) result[i] = sum / period;
  }
  return result;
}

// Exponential Moving Average
export function calcEMA(values, period) {
  const result = new Array(values.length).fill(null);
  if (!values || values.length < period) return result;
  const k = 2 / (period + 1);
  let ema = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  result[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

// Weighted Moving Average
export function calcWMA(values, period) {
  const result = new Array(values.length).fill(null);
  if (!values || values.length < period) return result;
  const weightSum = (period * (period + 1)) / 2;
  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    for (let j = 0; j < period; j++) {
      sum += values[i - period + 1 + j] * (j + 1);
    }
    result[i] = sum / weightSum;
  }
  return result;
}

// Standard Deviation
export function calcStdDev(values, period, smaArr) {
  const result = new Array(values.length).fill(null);
  if (!values || values.length < period) return result;
  const sma = smaArr || calcSMA(values, period);
  for (let i = period - 1; i < values.length; i++) {
    const mean = sma[i];
    let variance = 0;
    for (let j = i - period + 1; j <= i; j++) {
      variance += Math.pow(values[j] - mean, 2);
    }
    result[i] = Math.sqrt(variance / period);
  }
  return result;
}

// True Range (TR)
export function calcTR(candles) {
  return candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const prevClose = candles[i - 1].close;
    return Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
  });
}

// Average True Range (ATR)
export function calcATR(candles, period = 14) {
  const tr = calcTR(candles);
  return calcEMA(tr, period);
}
