/** Candlestick patterns with real detectors (checked against the latest candles). Strategy lists and always-on geometry entries were removed. */
export const TRADINGVIEW_PATTERNS = [
  {
    id: 'pat_bullish_engulfing',
    name: 'Bullish Engulfing Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'High',
    description: 'Two-candle bullish reversal where a large green candle body completely engulfs the prior red candle body.',
    detect: (candles) => {
      if (!candles || candles.length < 2) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const p = candles[candles.length - 2];
      const isEngulf = p.close < p.open && c.close > c.open && c.close > p.open && c.open < p.close;
      return { detected: isEngulf, status: isEngulf ? 'Bullish Engulfing Active' : 'No Pattern', signal: isEngulf ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_bearish_engulfing',
    name: 'Bearish Engulfing Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'High',
    description: 'Two-candle bearish reversal where a large red candle body completely engulfs the prior green candle body.',
    detect: (candles) => {
      if (!candles || candles.length < 2) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const p = candles[candles.length - 2];
      const isEngulf = p.close > p.open && c.close < c.open && c.close < p.open && c.open > p.close;
      return { detected: isEngulf, status: isEngulf ? 'Bearish Engulfing Active' : 'No Pattern', signal: isEngulf ? 'bearish' : 'neutral' };
    },
  },
  {
    id: 'pat_hammer',
    name: 'Hammer / Bullish Pin Bar',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Moderate-High',
    description: 'Small body at upper range with lower shadow at least twice the real body, rejecting lower lows.',
    detect: (candles) => {
      if (!candles || candles.length < 1) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const range = c.high - c.low;
      const body = Math.abs(c.close - c.open);
      const lowerShadow = Math.min(c.open, c.close) - c.low;
      const upperShadow = c.high - Math.max(c.open, c.close);
      const isHammer = range > 0 && body < range * 0.35 && lowerShadow >= body * 2 && upperShadow < range * 0.15;
      return { detected: isHammer, status: isHammer ? 'Hammer Formed' : 'No Hammer', signal: isHammer ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_shooting_star',
    name: 'Shooting Star / Bearish Pin Bar',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Moderate-High',
    description: 'Small body at lower range with long upper wick at least twice the body size, showing rejection of highs.',
    detect: (candles) => {
      if (!candles || candles.length < 1) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const range = c.high - c.low;
      const body = Math.abs(c.close - c.open);
      const upperShadow = c.high - Math.max(c.open, c.close);
      const lowerShadow = Math.min(c.open, c.close) - c.low;
      const isStar = range > 0 && body < range * 0.35 && upperShadow >= body * 2 && lowerShadow < range * 0.15;
      return { detected: isStar, status: isStar ? 'Shooting Star Formed' : 'No Shooting Star', signal: isStar ? 'bearish' : 'neutral' };
    },
  },
  {
    id: 'pat_morning_star',
    name: 'Morning Star Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Very High',
    description: 'Three-candle bullish turnaround: long red candle, small gapped indecision candle, followed by strong green candle.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const isMorning = c1.close < c1.open && Math.abs(c2.close - c2.open) < (c1.high - c1.low) * 0.3 && c3.close > c3.open && c3.close > (c1.open + c1.close) / 2;
      return { detected: isMorning, status: isMorning ? 'Morning Star Confirmed' : 'No Pattern', signal: isMorning ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_evening_star',
    name: 'Evening Star Pattern',
    category: 'Candlestick Pattern',
    type: 'reversal',
    reliability: 'Very High',
    description: 'Three-candle top reversal: long green candle, small gapped indecision candle, followed by strong red candle.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const isEvening = c1.close > c1.open && Math.abs(c2.close - c2.open) < (c1.high - c1.low) * 0.3 && c3.close < c3.open && c3.close < (c1.open + c1.close) / 2;
      return { detected: isEvening, status: isEvening ? 'Evening Star Confirmed' : 'No Pattern', signal: isEvening ? 'bearish' : 'neutral' };
    },
  },
  {
    id: 'pat_doji',
    name: 'Doji Indecision Pattern',
    category: 'Candlestick Pattern',
    type: 'indecision',
    reliability: 'Moderate',
    description: 'Open and close are virtually identical with shadows representing a stalemate between buyers and sellers.',
    detect: (candles) => {
      if (!candles || candles.length < 1) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c = candles[candles.length - 1];
      const range = c.high - c.low;
      const body = Math.abs(c.close - c.open);
      const isDoji = range > 0 && body <= range * 0.08;
      return { detected: isDoji, status: isDoji ? 'Doji Stalemate' : 'Normal Candle', signal: 'neutral' };
    },
  },
  {
    id: 'pat_three_white_soldiers',
    name: 'Three White Soldiers',
    category: 'Candlestick Pattern',
    type: 'continuation',
    reliability: 'High',
    description: 'Three consecutive long green candles closing near their highs, signaling relentless bullish accumulation.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const is3White = c1.close > c1.open && c2.close > c2.open && c3.close > c3.open && c2.close > c1.close && c3.close > c2.close;
      return { detected: is3White, status: is3White ? 'Three White Soldiers Active' : 'No Pattern', signal: is3White ? 'bullish' : 'neutral' };
    },
  },
  {
    id: 'pat_three_black_crows',
    name: 'Three Black Crows',
    category: 'Candlestick Pattern',
    type: 'continuation',
    reliability: 'High',
    description: 'Three consecutive long red candles closing near their lows, indicating aggressive institutional distribution.',
    detect: (candles) => {
      if (!candles || candles.length < 3) return { detected: false, status: 'Scanning...', signal: 'neutral' };
      const c1 = candles[candles.length - 3];
      const c2 = candles[candles.length - 2];
      const c3 = candles[candles.length - 1];
      const is3Crows = c1.close < c1.open && c2.close < c2.open && c3.close < c3.open && c2.close < c1.close && c3.close < c2.close;
      return { detected: is3Crows, status: is3Crows ? 'Three Black Crows Active' : 'No Pattern', signal: is3Crows ? 'bearish' : 'neutral' };
    },
  },
];
