/** Indicators that can be included in a strategy preset. */
export const AVAILABLE_INDICATORS_CATALOG = [
  { id: 'sma20', name: 'SMA 20', category: 'Moving averages', desc: 'Simple moving average, 20 periods' },
  { id: 'sma50', name: 'SMA 50', category: 'Moving averages', desc: 'Simple moving average, 50 periods' },
  { id: 'sma200', name: 'SMA 200', category: 'Moving averages', desc: 'Long-term trend baseline' },
  { id: 'ema9', name: 'EMA 9', category: 'Moving averages', desc: 'Fast exponential moving average' },
  { id: 'ema20', name: 'EMA 20', category: 'Moving averages', desc: 'Exponential moving average, 20 periods' },
  { id: 'ema50', name: 'EMA 50', category: 'Moving averages', desc: 'Exponential moving average, 50 periods' },
  { id: 'wma20', name: 'WMA 20', category: 'Moving averages', desc: 'Weighted moving average' },
  { id: 'dema20', name: 'DEMA 20', category: 'Moving averages', desc: 'Double exponential moving average' },
  { id: 'tema20', name: 'TEMA 20', category: 'Moving averages', desc: 'Triple exponential moving average' },
  { id: 'hull_ma', name: 'Hull MA', category: 'Moving averages', desc: 'Low-lag moving average' },
  { id: 'vwap', name: 'VWAP', category: 'Volume', desc: 'Volume-weighted average price' },
  { id: 'obv', name: 'On-balance volume', category: 'Volume', desc: 'Cumulative volume flow' },
  { id: 'mfi', name: 'Money flow index', category: 'Volume', desc: 'Volume-weighted RSI' },
  { id: 'rsi', name: 'RSI (14)', category: 'Oscillators', desc: 'Relative strength index' },
  { id: 'stoch', name: 'Stochastic', category: 'Oscillators', desc: '%K and %D lines' },
  { id: 'stoch_rsi', name: 'Stochastic RSI', category: 'Oscillators', desc: 'Stochastic applied to RSI' },
  { id: 'cci', name: 'CCI', category: 'Oscillators', desc: 'Commodity channel index' },
  { id: 'williams_r', name: 'Williams %R', category: 'Oscillators', desc: 'Overbought / oversold range' },
  { id: 'macd', name: 'MACD (12, 26, 9)', category: 'Momentum', desc: 'Moving average convergence divergence' },
  { id: 'bollinger', name: 'Bollinger Bands', category: 'Volatility', desc: '20-period, 2 std dev envelope' },
  { id: 'keltner', name: 'Keltner Channels', category: 'Volatility', desc: 'EMA 20 with ATR bands' },
  { id: 'donchian', name: 'Donchian Channels', category: 'Volatility', desc: '20-period high / low' },
  { id: 'atr', name: 'ATR (14)', category: 'Volatility', desc: 'Average true range' },
  { id: 'supertrend', name: 'Supertrend', category: 'Trend', desc: 'Volatility trailing stop' },
  { id: 'adx', name: 'ADX', category: 'Trend', desc: 'Trend strength with +DI / -DI' },
  { id: 'ichimoku', name: 'Ichimoku Cloud', category: 'Trend', desc: 'Tenkan, Kijun and Senkou spans' },
];

export const TIMEFRAMES = [
  { value: '1m', label: '1 minute' },
  { value: '5m', label: '5 minutes' },
  { value: '15m', label: '15 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '1d', label: 'Daily' },
  { value: '1wk', label: 'Weekly' },
];

export const indicatorId = (ind) => (typeof ind === 'string' ? ind : ind?.id);
export const indicatorName = (ind) => (typeof ind === 'string' ? ind : ind?.name || ind?.id);
export const isTemplateId = (id) => typeof id === 'string' && id.startsWith('tpl_');

/** Indicator list → { [id]: true } map expected by onApplyToChart. */
export function toActiveMap(indicators = []) {
  const map = {};
  indicators.forEach((ind) => {
    const key = indicatorId(ind);
    if (key) map[key] = true;
  });
  return map;
}
