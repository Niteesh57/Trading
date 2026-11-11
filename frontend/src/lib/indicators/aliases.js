/**
 * Maps legacy indicator ids (indicators/registry.js, saved settings, strategy metadata, lowercase aliases)
 * to ids of the new library. Ids not listed here stay on the legacy engine ("Beta").
 */
const group = (target, ids) => Object.fromEntries(ids.map((id) => [id, target]));

export const LEGACY_TO_NEW = Object.freeze({
  ...group('sma', ['Simple_Moving_Average', 'sma', 'sma20', 'sma50', 'sma200', 'SMA']),
  ...group('ema', ['EMA', 'ema', 'ema9', 'ema20', 'ema21', 'ema50', 'ema200']),
  ...group('wma', ['WMA', 'wma']),
  ...group('rsi', ['Relative_Strength_Index', 'rsi', 'RSI']),
  ...group('macd', ['MACD', 'macd']),
  ...group('bollinger', ['Bollinger_Bands', 'bollinger', 'bb']),
  ...group('adx', ['Average%1Directional%1Index', 'Average_Directional_Index', 'adx', 'ADX']),
  ...group('supertrend', ['Supertrend', 'supertrend']),
  ...group('atr', ['Average_True_Range', 'atr', 'ATR']),
  ...group('vwap', ['VWAP', 'vwap']),
  ...group('keltner', ['Keltner_Channels', 'keltner']),
  ...group('donchian', ['Donchian_Channels', 'donchian']),
  ...group('stochastic', ['Stochastic', 'stochastic']),
  ...group('stoch_rsi', ['Stochastic_RSI', 'stoch_rsi']),
  ...group('obv', ['On_Balance_Volume', 'obv', 'OBV']),
  // 'Money_Flow' was a fake constant labelled MFI; saved selections migrate to the real MFI.
  ...group('mfi', ['Money_Flow', 'Money_Flow_Index', 'mfi', 'MFI']),
  ...group('cci', ['CCI', 'Commodity_Channel_Index', 'cci']),
  ...group('williams_r', ['Williams_Percent_Range', 'Williams_R', 'williams_r']),
  ...group('ichimoku', ['Ichimoku%1Cloud', 'Ichimoku_Cloud', 'ichimoku']),
  ...group('psar', ['Parabolic_SAR', 'psar']),
  ...group('aroon', ['Aroon', 'aroon']),
  ...group('awesome_oscillator', ['Awesome_Oscillator', 'awesome_oscillator']),
  ...group('cmf', ['Chaikin_Money_Flow', 'cmf']),
  ...group('momentum', ['Momentum', 'momentum']),
  ...group('roc', ['Rate_of_Change', 'roc']),
});

/** Params implied by an alias id (e.g. 'sma50' means SMA with period 50). */
export const LEGACY_SEED_PARAMS = Object.freeze({
  sma20: { period: 20 },
  sma50: { period: 50 },
  sma200: { period: 200 },
  ema9: { period: 9 },
  ema20: { period: 20 },
  ema21: { period: 21 },
  ema50: { period: 50 },
  ema200: { period: 200 },
});
