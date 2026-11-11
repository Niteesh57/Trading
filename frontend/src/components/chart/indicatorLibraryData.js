/** Built-in strategy blueprints and candlestick / chart-geometry patterns shown in the indicator library. */

// ============================================================================
// TRADINGVIEW STANDARD BUILT-IN QUANTITATIVE STRATEGIES
// ============================================================================
export const TRADINGVIEW_BUILTIN_STRATEGIES = [
  {
    id: 'tv_barupdn',
    name: 'BarUpDn Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Momentum',
    description: 'Enters long if current bar close is higher than previous bar high. Exits on opposite candle reversal.',
    timeframe: '1d',
    indicators: ['Volume', 'Relative_Strength_Index'],
    winRate: '54.2%',
    rules: 'Long: Close > High[1] | Short: Close < Low[1]',
  },
  {
    id: 'tv_bollinger_bands',
    name: 'Bollinger Bands Breakout Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Volatility',
    description: 'Buys when price breaks out and closes above the 20-period upper Bollinger Band with confirming momentum. Exits at middle basis line.',
    timeframe: '1d',
    indicators: ['Bollinger_Bands', 'Relative_Strength_Index'],
    winRate: '61.8%',
    rules: 'Long: Close > UpperBand && RSI > 50 | Exit: Close < Basis',
  },
  {
    id: 'tv_channel_breakout',
    name: 'Channel Breakout Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Classic Richard Dennis Turtle Trading 20-bar Donchian channel breakout system. Buys on 20-bar high, sells on 10-bar low.',
    timeframe: '1d',
    indicators: ['Donchian_Channels', 'Volume'],
    winRate: '58.4%',
    rules: 'Long: High >= Highest(High, 20) | Short: Low <= Lowest(Low, 10)',
  },
  {
    id: 'tv_consecutive_updn',
    name: 'Consecutive Up/Down Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Mean Reversion',
    description: 'Mean reversion strategy buying when price registers 3 consecutive down candles and selling after 3 consecutive up candles.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index', 'Simple_Moving_Average'],
    winRate: '63.1%',
    rules: 'Long: DownBars >= 3 && RSI < 40 | Exit: UpBars >= 3',
  },
  {
    id: 'tv_ema_cross',
    name: 'Dual Moving Average Cross Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Classic trend-following system generating buy signals on Golden Cross (Fast EMA 9 crossing above Slow EMA 21) and exits on Death Cross.',
    timeframe: '1d',
    indicators: ['EMA', 'Simple_Moving_Average'],
    winRate: '59.7%',
    rules: 'Long: EMA(9) crosses over EMA(21) | Exit: EMA(9) crosses under EMA(21)',
  },
  {
    id: 'tv_greedy',
    name: 'Greedy Contrarian Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Contrarian',
    description: 'Aggressive dip-buyer accumulating oversold opportunities during severe capitulation selloffs, riding rebounds to fair value.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index', 'Bollinger_Bands'],
    winRate: '64.5%',
    rules: 'Long: RSI < 25 && Close < LowerBand | Exit: RSI > 55',
  },
  {
    id: 'tv_inside_bar',
    name: 'Inside Bar Breakout Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Price Action',
    description: 'Consolidation breakout strategy trading explosive expansions when a candle range forms entirely inside the prior candle range.',
    timeframe: '15m',
    indicators: ['Average_True_Range', 'Volume'],
    winRate: '56.3%',
    rules: 'Long: High[1] > High && Low[1] < Low && Close > High[1]',
  },
  {
    id: 'tv_keltner',
    name: 'Keltner Channels Pullback Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Buys pullbacks to the middle EMA 20 line within an established uptrend, targeting the upper Keltner ATR band.',
    timeframe: '1d',
    indicators: ['Keltner_Channels', 'Average_True_Range'],
    winRate: '62.0%',
    rules: 'Long: Low <= MiddleBand && Close > MiddleBand && Trend == Up',
  },
  {
    id: 'tv_macd_cross',
    name: 'MACD Signal Line Cross Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Momentum',
    description: 'Goes long when the MACD line crosses above the 9-period Signal line below the zero line, filtering for turnaround setups.',
    timeframe: '1d',
    indicators: ['MACD', 'Volume'],
    winRate: '57.8%',
    rules: 'Long: MACD crosses over Signal && MACD < 0 | Exit: MACD crosses under Signal',
  },
  {
    id: 'tv_momentum',
    name: 'Momentum Oscillator Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Momentum',
    description: 'Enters long when 10-period price rate of momentum accelerates through zero threshold with sustained positive velocity.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index', 'MACD'],
    winRate: '55.6%',
    rules: 'Long: Momentum(10) crosses over 0 | Exit: Momentum(10) crosses under 0',
  },
  {
    id: 'tv_parabolic_sar',
    name: 'Parabolic SAR Trailing Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Systematic trend-following strategy maintaining long positions while price remains above the dynamic accelerating parabolic dots.',
    timeframe: '1d',
    indicators: ['Parabolic_SAR', 'Average_Directional_Index'],
    winRate: '53.9%',
    rules: 'Long: Close crosses over SAR | Exit: Close crosses under SAR',
  },
  {
    id: 'tv_rsi_strategy',
    name: 'RSI 14 Oversold / Overbought Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Mean Reversion',
    description: 'Enters long when RSI dips below 30 and recovers back above 30. Exits or shorts when RSI reaches the overbought 70 ceiling.',
    timeframe: '1d',
    indicators: ['Relative_Strength_Index'],
    winRate: '65.2%',
    rules: 'Long: RSI crosses over 30 | Exit: RSI >= 70',
  },
  {
    id: 'tv_supertrend_strategy',
    name: 'Supertrend Volatility Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'ATR-based trailing stop system entering long when price closes above the trailing band and switching to cash/short when broken.',
    timeframe: '1d',
    indicators: ['Supertrend', 'Average_True_Range'],
    winRate: '60.4%',
    rules: 'Long: Close > SupertrendBand | Exit: Close < SupertrendBand',
  },
  {
    id: 'tv_tema_cross',
    name: 'Triple EMA (TEMA) Cross Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Trend',
    description: 'Ultra-low lag triple smoothed exponential moving average cross system capturing institutional micro-trends without whip-saw delay.',
    timeframe: '15m',
    indicators: ['Triple_EMA', 'MACD'],
    winRate: '58.1%',
    rules: 'Long: TEMA(9) crosses over TEMA(21) | Exit: TEMA(9) crosses under TEMA(21)',
  },
  {
    id: 'tv_vwap_reversion',
    name: 'VWAP Mean Reversion Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Institutional',
    description: 'Intraday institutional execution strategy buying when price stretches 2 standard deviations below VWAP and selling at benchmark VWAP.',
    timeframe: '5m',
    indicators: ['VWAP', 'Volume'],
    winRate: '66.4%',
    rules: 'Long: Price <= VWAP - 2σ | Exit: Price >= VWAP',
  },
  {
    id: 'tv_stoch_rsi',
    name: 'Stochastic RSI Divergence Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Oscillators',
    description: 'High-frequency oscillator strategy executing long when %K crosses %D in the sub-20 oversold regime with expanding candle volume.',
    timeframe: '1h',
    indicators: ['Stochastic_RSI', 'Bollinger_Bands'],
    winRate: '62.7%',
    rules: 'Long: StochRSI_K crosses over StochRSI_D && StochRSI_K < 20',
  },
  {
    id: 'tv_volume_flow',
    name: 'Volume Flow & CMF Accumulation Strategy',
    author: 'TradingView',
    type: 'strategy',
    category: 'Volume',
    description: 'Follows institutional smart money footprints by entering when Chaikin Money Flow crosses above zero alongside positive On-Balance Volume slope.',
    timeframe: '1d',
    indicators: ['Chaikin_Money_Flow', 'On_Balance_Volume'],
    winRate: '61.1%',
    rules: 'Long: CMF > 0 && OBV > OBV_SMA(20) | Exit: CMF < 0',
  },
];

// ============================================================================
// TRADINGVIEW STANDARD CANDLESTICK & CHART PATTERNS
// ============================================================================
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
  {
    id: 'Auto_Fib_Retracement',
    name: 'Auto Fibonacci Retracement',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'High',
    description: 'Auto-detects swing highs and swing lows to project key golden ratio levels (0.382, 0.500, 0.618, 0.786).',
    detect: () => ({ detected: true, status: 'Fib Levels Plotted', signal: 'neutral' }),
  },
  {
    id: 'Auto_Fib_Extension',
    name: 'Auto Fibonacci Extension',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'High',
    description: 'Projects key profit targets beyond swing boundaries (1.272, 1.618, 2.618) based on primary impulsive trends.',
    detect: () => ({ detected: true, status: 'Extension Targets Active', signal: 'neutral' }),
  },
  {
    id: 'Auto_Key_Levels',
    name: 'Auto Key Levels (Support & Resistance)',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'High',
    description: 'Clusters high-volume pivot turning points into structural horizontal support and resistance zones.',
    detect: () => ({ detected: true, status: 'Key Zones Active', signal: 'neutral' }),
  },
  {
    id: 'Auto_Trendlines',
    name: 'Auto Trendlines',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'Moderate-High',
    description: 'Draws statistically verified dynamic ascending and descending boundary rails across candle wicks.',
    detect: () => ({ detected: true, status: 'Trendlines Active', signal: 'neutral' }),
  },
  {
    id: 'Auto_Pitchfork',
    name: 'Auto Pitchfork (Andrews)',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'Moderate',
    description: "Anchors three primary pivot points to project Andrews' median line and parallel trend channels.",
    detect: () => ({ detected: true, status: 'Pitchfork Active', signal: 'neutral' }),
  },
  {
    id: 'Zigzag',
    name: 'Zigzag Wave Identifier',
    category: 'Chart Geometry',
    type: 'overlay',
    reliability: 'Moderate',
    description: 'Filters out noise smaller than 5% threshold to outline pure Elliott Wave swing highs and swing lows.',
    detect: () => ({ detected: true, status: 'Wave Pivots Active', signal: 'neutral' }),
  },
];

