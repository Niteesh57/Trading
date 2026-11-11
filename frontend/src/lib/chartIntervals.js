/** Chart interval / period configuration shared by TradingChart and IndexStudio. */

export const PERIODS = [
  { id: '1d', label: '1D' },
  { id: '5d', label: '5D' },
  { id: '1mo', label: '1M' },
  { id: '3mo', label: '3M' },
  { id: '6mo', label: '6M' },
  { id: '1y', label: '1Y' },
  { id: '2y', label: '2Y' },
  { id: '5y', label: '5Y' },
  { id: 'max', label: 'Max' },
];

export const INTERVAL_GROUPS = [
  {
    title: 'Seconds',
    requiresLive: true,
    items: [
      { id: '1s', label: '1s', sub: '1 second' },
      { id: '2s', label: '2s', sub: '2 seconds' },
      { id: '3s', label: '3s', sub: '3 seconds' },
      { id: '5s', label: '5s', sub: '5 seconds' },
      { id: '15s', label: '15s', sub: '15 seconds' },
      { id: '30s', label: '30s', sub: '30 seconds' },
    ],
  },
  {
    title: 'Minutes',
    requiresLive: false,
    items: [
      { id: '1m', label: '1m', sub: '1 minute' },
      { id: '2m', label: '2m', sub: '2 minutes' },
      { id: '3m', label: '3m', sub: '3 minutes' },
      { id: '5m', label: '5m', sub: '5 minutes' },
      { id: '15m', label: '15m', sub: '15 minutes' },
      { id: '30m', label: '30m', sub: '30 minutes' },
    ],
  },
  {
    title: 'Hours',
    requiresLive: false,
    items: [
      { id: '1h', label: '1H', sub: '1 hour' },
      { id: '4h', label: '4H', sub: '4 hours' },
    ],
  },
  {
    title: 'Days & weeks',
    requiresLive: false,
    items: [
      { id: '1d', label: '1D', sub: '1 day' },
      { id: '1wk', label: '1W', sub: '1 week' },
      { id: '1mo', label: '1M', sub: '1 month' },
    ],
  },
];

/**
 * Period → supported intervals, following data-provider limits:
 * 1m up to ~7 days, 2m–30m up to 60 days, 1h–4h up to ~2 years, longer ranges daily+.
 */
export const PERIOD_INTERVAL_RULES = {
  '1d': { pinned: ['1m', '5m', '15m', '30m'], defaultInterval: '5m', allowedIntervals: ['1s', '2s', '3s', '5s', '15s', '30s', '1m', '2m', '3m', '5m', '15m', '30m'], allowSeconds: true },
  '5d': { pinned: ['5m', '15m', '30m', '1h'], defaultInterval: '15m', allowedIntervals: ['5m', '15m', '30m', '1h'], allowSeconds: false },
  '1mo': { pinned: ['30m', '1h', '4h', '1d'], defaultInterval: '1d', allowedIntervals: ['15m', '30m', '1h', '4h', '1d'], allowSeconds: false },
  '3mo': { pinned: ['1h', '4h', '1d', '1wk'], defaultInterval: '1d', allowedIntervals: ['1h', '4h', '1d', '1wk'], allowSeconds: false },
  '6mo': { pinned: ['1d', '1wk'], defaultInterval: '1d', allowedIntervals: ['1d', '1wk'], allowSeconds: false },
  '1y': { pinned: ['1d', '1wk', '1mo'], defaultInterval: '1d', allowedIntervals: ['1d', '1wk', '1mo'], allowSeconds: false },
  '2y': { pinned: ['1d', '1wk', '1mo'], defaultInterval: '1wk', allowedIntervals: ['1d', '1wk', '1mo'], allowSeconds: false },
  '5y': { pinned: ['1wk', '1mo'], defaultInterval: '1wk', allowedIntervals: ['1wk', '1mo'], allowSeconds: false },
  max: { pinned: ['1mo'], defaultInterval: '1mo', allowedIntervals: ['1mo'], allowSeconds: false },
};

export function getDisplayLabel(id) {
  const norm = String(id || '').toLowerCase();
  if (norm === '1wk') return '1W';
  if (norm === '1mo') return '1M';
  if (norm.endsWith('d') || norm.endsWith('h')) return norm.toUpperCase();
  return norm || id;
}

export function getPeriodRule(period) {
  return PERIOD_INTERVAL_RULES[String(period || '').toLowerCase()] || PERIOD_INTERVAL_RULES['6mo'];
}

export const CANDLE_STYLES = [
  { id: 'candles', label: 'Candles', description: 'Solid bodies with wicks' },
  { id: 'hollow', label: 'Hollow candles', description: 'Hollow when the close is above the open' },
  { id: 'heikin_ashi', label: 'Heikin-Ashi', description: 'Smoothed, averaged candles that show trend' },
  { id: 'bars', label: 'OHLC bars', description: 'Open-high-low-close bars' },
  { id: 'line', label: 'Line', description: 'Closing price line' },
  { id: 'area', label: 'Area', description: 'Filled area under the close' },
  { id: 'baseline', label: 'Baseline', description: 'Coloured above and below a base level' },
];
