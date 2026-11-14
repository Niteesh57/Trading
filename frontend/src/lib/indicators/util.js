/** Candle accessors, param builders and small formatting helpers shared by the indicator groups. */

export const SOURCES = ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'];

export const intParam = (key, label, def, min, max, step = 1) => ({ key, label, default: def, min, max, step, type: 'int' });
export const floatParam = (key, label, def, min, max, step) => ({ key, label, default: def, min, max, step, type: 'float' });
export const sourceParam = () => ({ key: 'source', label: 'Source', default: 'close', type: 'select', options: SOURCES });

export const col = (candles, key) => candles.map((c) => c[key]);

export function getSource(candles, name = 'close') {
  switch (name) {
    case 'hl2':
      return candles.map((c) => (c.high + c.low) / 2);
    case 'hlc3':
      return candles.map((c) => (c.high + c.low + c.close) / 3);
    case 'ohlc4':
      return candles.map((c) => (c.open + c.high + c.low + c.close) / 4);
    case 'open':
    case 'high':
    case 'low':
    case 'close':
      return col(candles, name);
    default:
      throw new Error(`Unknown price source "${name}"`);
  }
}

/** 2 -> "2.0", 0.02 -> "0.02" */
export const fmtNum = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
