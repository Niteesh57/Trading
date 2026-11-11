/** Extra tooltip entries for the chart area. Same shape as TOOLTIPS in ../tooltips.js. */
export default {
  ohlc_open: { title: 'Open', body: 'First traded price of the candle.' },
  ohlc_high: { title: 'High', body: 'Highest traded price of the candle.' },
  ohlc_low: { title: 'Low', body: 'Lowest traded price of the candle.' },
  ohlc_close: { title: 'Close', body: 'Last traded price of the candle. Green when above the open, red when below.' },
  chart_volume_toggle: { title: 'Volume bars', body: 'Show or hide traded volume at the bottom of the chart.' },
  indicator_preview: { title: 'Latest reading', body: 'Indicator value on the most recent 60 candles, coloured by its bullish or bearish signal.' },
  strategy_win_rate: { title: 'Win rate', body: 'Share of historical trades that closed in profit. Past results do not guarantee future ones.' },
  pattern_reliability: { title: 'Reliability', body: 'How often this pattern has historically led to the expected move.' },
  pattern_status: { title: 'Pattern status', body: 'Whether the pattern appears on the latest candles of this symbol.' },
};
