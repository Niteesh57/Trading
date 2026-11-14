/**
 * Built-in strategies, authored as rule objects. The text shown to users is generated from these
 * objects by describeStrategy(), so what is described is exactly what runs.
 *
 * Indicators other than sma/ema/rsi/roc/cmf/donchian use the library defaults (MACD 12/26/9,
 * Bollinger 20/2, Keltner, Supertrend, PSAR, Stochastic); the exact values appear in indicatorLines.
 */
const DEFAULTS = { initialCapital: 10000, positionPct: 100, feePct: 0.05, slippagePct: 0.05 };

const s = (series, offset) => (offset ? { series, offset } : { series });
const p = (price, offset) => (offset ? { price, offset } : { price });
const v = (value) => ({ value });
const cmp = (op, left, right) => ({ op, left, right });
const ind = (alias, id, params = {}) => ({ alias, id, params });

function def(fields) {
  return { author: 'QuantPulse', supports: null, defaults: { ...DEFAULTS }, ...fields };
}

export const BUILTIN_STRATEGIES = [
  def({
    id: 'ema_cross_9_21',
    name: 'EMA 9/21 Cross',
    category: 'Trend following',
    description: 'Long-only trend follower: buy when the 9-period EMA crosses above the 21-period EMA, sell when it crosses back below.',
    indicators: [ind('fast', 'ema', { period: 9 }), ind('slow', 'ema', { period: 21 })],
    entry: cmp('crossover', s('fast.value'), s('slow.value')),
    exit: cmp('crossunder', s('fast.value'), s('slow.value')),
  }),
  def({
    id: 'sma_cross_50_200',
    name: 'SMA 50/200 Golden Cross',
    category: 'Trend following',
    description: 'Buy when the 50-period SMA crosses above the 200-period SMA (golden cross), sell on the death cross. Slow signal: needs 200 bars of history.',
    indicators: [ind('fast', 'sma', { period: 50 }), ind('slow', 'sma', { period: 200 })],
    entry: cmp('crossover', s('fast.value'), s('slow.value')),
    exit: cmp('crossunder', s('fast.value'), s('slow.value')),
    supports: { minBars: 200, note: 'SMA(200) needs at least 200 bars of history' },
  }),
  def({
    id: 'macd_signal_cross',
    name: 'MACD Signal Cross (below zero)',
    category: 'Momentum',
    description: 'Buy when the MACD line crosses above its signal line while MACD is below zero (turnaround setup); sell when it crosses back below the signal line.',
    indicators: [ind('m', 'macd')],
    entry: { all: [cmp('crossover', s('m.macd'), s('m.signal')), cmp('lt', s('m.macd'), v(0))] },
    exit: cmp('crossunder', s('m.macd'), s('m.signal')),
  }),
  def({
    id: 'rsi_oversold_reversion',
    name: 'RSI 14 Mean Reversion',
    category: 'Mean reversion',
    description: 'Buy while RSI(14) is below 30 (oversold) and sell once it recovers above 50. An 8% protective stop limits losses in a persistent downtrend.',
    indicators: [ind('rsi', 'rsi', { period: 14 })],
    entry: cmp('lt', s('rsi.value'), v(30)),
    exit: cmp('gt', s('rsi.value'), v(50)),
    stop: { type: 'pct', value: 8 },
  }),
  def({
    id: 'rsi_30_70',
    name: 'RSI 14 Oversold Recovery (30/70)',
    category: 'Mean reversion',
    description: 'Buy when RSI(14) crosses back above 30 after being oversold; sell when RSI reaches 70 (overbought).',
    indicators: [ind('rsi', 'rsi', { period: 14 })],
    entry: cmp('crossover', s('rsi.value'), v(30)),
    exit: cmp('gte', s('rsi.value'), v(70)),
  }),
  def({
    id: 'greedy_contrarian',
    name: 'Capitulation Dip Buyer',
    category: 'Mean reversion',
    description: 'Buy severe sell-offs: RSI(14) below 25 and the close below the lower Bollinger band. Sell when RSI(14) rises above 55. 10% protective stop.',
    indicators: [ind('rsi', 'rsi', { period: 14 }), ind('bb', 'bollinger')],
    entry: { all: [cmp('lt', s('rsi.value'), v(25)), cmp('lt', p('close'), s('bb.lower'))] },
    exit: cmp('gt', s('rsi.value'), v(55)),
    stop: { type: 'pct', value: 10 },
  }),
  def({
    id: 'bollinger_breakout',
    name: 'Bollinger Band Breakout',
    category: 'Breakout',
    description: 'Buy when the close is above the upper Bollinger band and RSI(14) is above 50; sell when the close falls below the middle band.',
    indicators: [ind('bb', 'bollinger'), ind('rsi', 'rsi', { period: 14 })],
    entry: { all: [cmp('gt', p('close'), s('bb.upper')), cmp('gt', s('rsi.value'), v(50))] },
    exit: cmp('lt', p('close'), s('bb.basis')),
  }),
  def({
    id: 'bollinger_reversion',
    name: 'Bollinger Band Reversion',
    category: 'Mean reversion',
    description: 'Buy when the close is below the lower Bollinger band; sell when the close is back above the middle band. 8% protective stop.',
    indicators: [ind('bb', 'bollinger')],
    entry: cmp('lt', p('close'), s('bb.lower')),
    exit: cmp('gt', p('close'), s('bb.basis')),
    stop: { type: 'pct', value: 8 },
  }),
  def({
    id: 'donchian_turtle_20_10',
    name: 'Donchian 20/10 Channel Breakout (Turtle)',
    category: 'Breakout',
    description: 'Turtle-style system: buy when the close is above the previous bar\'s 20-bar Donchian upper band; sell when the close is below the previous bar\'s 10-bar Donchian lower band.',
    indicators: [ind('entryCh', 'donchian', { period: 20 }), ind('exitCh', 'donchian', { period: 10 })],
    entry: cmp('gt', p('close'), s('entryCh.upper', 1)),
    exit: cmp('lt', p('close'), s('exitCh.lower', 1)),
  }),
  def({
    id: 'supertrend_flip',
    name: 'Supertrend Flip',
    category: 'Trend following',
    description: 'Buy when Supertrend flips from down to up, sell when it flips from up to down. Always uses the library default ATR period and multiplier.',
    indicators: [ind('st', 'supertrend')],
    entry: cmp('crossover', s('st.direction'), v(0)),
    exit: cmp('crossunder', s('st.direction'), v(0)),
  }),
  def({
    id: 'psar_flip',
    name: 'Parabolic SAR Flip',
    category: 'Trend following',
    description: 'Buy when the close crosses above the Parabolic SAR dots, sell when it crosses below them.',
    indicators: [ind('sar', 'psar')],
    entry: cmp('crossover', p('close'), s('sar.value')),
    exit: cmp('crossunder', p('close'), s('sar.value')),
  }),
  def({
    id: 'stochastic_oversold_cross',
    name: 'Stochastic Oversold Cross',
    category: 'Mean reversion',
    description: 'Buy when %K crosses above %D while %K is below 20 (oversold); sell when %K reaches 80. 8% protective stop.',
    indicators: [ind('stoch', 'stochastic')],
    entry: { all: [cmp('crossover', s('stoch.k'), s('stoch.d')), cmp('lt', s('stoch.k'), v(20))] },
    exit: cmp('gte', s('stoch.k'), v(80)),
    stop: { type: 'pct', value: 8 },
  }),
  def({
    id: 'keltner_pullback',
    name: 'Keltner Pullback in Uptrend',
    category: 'Trend following',
    description: 'In an uptrend (close above the 50-period SMA) buy when a bar dips to the Keltner middle line and closes back above it. Sell at the upper band, or if the close falls below the lower band.',
    indicators: [ind('kc', 'keltner'), ind('trend', 'sma', { period: 50 })],
    entry: { all: [cmp('lte', p('low'), s('kc.basis')), cmp('gt', p('close'), s('kc.basis')), cmp('gt', p('close'), s('trend.value'))] },
    exit: { any: [cmp('gte', p('close'), s('kc.upper')), cmp('lt', p('close'), s('kc.lower'))] },
  }),
  def({
    id: 'consecutive_down_bars',
    name: '3 Down Closes Reversion',
    category: 'Mean reversion',
    description: 'Buy after three consecutive lower closes while RSI(14) is below 40; sell after three consecutive higher closes. 8% protective stop.',
    indicators: [ind('rsi', 'rsi', { period: 14 })],
    entry: {
      all: [
        cmp('lt', p('close'), p('close', 1)),
        cmp('lt', p('close', 1), p('close', 2)),
        cmp('lt', p('close', 2), p('close', 3)),
        cmp('lt', s('rsi.value'), v(40)),
      ],
    },
    exit: {
      all: [
        cmp('gt', p('close'), p('close', 1)),
        cmp('gt', p('close', 1), p('close', 2)),
        cmp('gt', p('close', 2), p('close', 3)),
      ],
    },
    stop: { type: 'pct', value: 8 },
  }),
  def({
    id: 'inside_bar_breakout',
    name: 'Inside Bar Breakout',
    category: 'Breakout',
    description: 'Two bars ago is the mother bar, the previous bar is entirely inside its range, and the current close breaks above the mother bar high: buy. Sell when the close drops below the previous bar low.',
    indicators: [],
    entry: {
      all: [
        cmp('lt', p('high', 1), p('high', 2)),
        cmp('gt', p('low', 1), p('low', 2)),
        cmp('gt', p('close'), p('high', 2)),
      ],
    },
    exit: cmp('lt', p('close'), p('low', 1)),
  }),
  def({
    id: 'bar_up_dn',
    name: 'Bar Up/Down Breakout',
    category: 'Breakout',
    description: 'Buy when the close is above the previous bar high; sell when the close is below the previous bar low.',
    indicators: [],
    entry: cmp('gt', p('close'), p('high', 1)),
    exit: cmp('lt', p('close'), p('low', 1)),
  }),
  def({
    id: 'vwap_reversion',
    name: 'VWAP Mean Reversion (intraday)',
    category: 'Mean reversion',
    description: 'Intraday only. Buy when the close is below both the session VWAP and the lower Bollinger band; sell when the close is back at or above VWAP. 3% protective stop.',
    indicators: [ind('vw', 'vwap'), ind('bb', 'bollinger')],
    entry: { all: [cmp('lt', p('close'), s('vw.value')), cmp('lt', p('close'), s('bb.lower'))] },
    exit: cmp('gte', p('close'), s('vw.value')),
    stop: { type: 'pct', value: 3 },
  }),
  def({
    id: 'roc_momentum',
    name: 'Momentum (ROC 10) Zero Cross',
    category: 'Momentum',
    description: 'Buy when the 10-period rate of change crosses above zero; sell when it crosses below zero.',
    indicators: [ind('roc', 'roc', { period: 10 })],
    entry: cmp('crossover', s('roc.value'), v(0)),
    exit: cmp('crossunder', s('roc.value'), v(0)),
  }),
  def({
    id: 'obv_cmf_trend',
    name: 'Volume-Confirmed OBV Trend',
    category: 'Volume',
    description: 'Buy when Chaikin Money Flow(20) is above zero and On-Balance Volume is higher than 20 bars ago; sell when Chaikin Money Flow turns negative.',
    indicators: [ind('cmf', 'cmf', { period: 20 }), ind('obv', 'obv')],
    entry: { all: [cmp('gt', s('cmf.value'), v(0)), cmp('gt', s('obv.value'), s('obv.value', 20))] },
    exit: cmp('lt', s('cmf.value'), v(0)),
  }),
];
