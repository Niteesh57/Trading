/** Extra tooltip entries for the chart area. Same shape as TOOLTIPS in ../tooltips.js. */
export default {
  ohlc_open: { title: 'Open', body: 'First traded price of the candle.' },
  ohlc_high: { title: 'High', body: 'Highest traded price of the candle.' },
  ohlc_low: { title: 'Low', body: 'Lowest traded price of the candle.' },
  ohlc_close: { title: 'Close', body: 'Last traded price of the candle. Green when above the open, red when below.' },
  chart_volume_toggle: { title: 'Volume bars', body: 'Show or hide traded volume at the bottom of the chart.' },
  indicator_preview: { title: 'Latest reading', body: 'Indicator value on the most recent 60 candles, coloured by its bullish or bearish signal.' },
  pattern_reliability: { title: 'Reliability', body: 'How often this pattern has historically led to the expected move.' },
  pattern_status: { title: 'Pattern status', body: 'Whether the pattern appears on the latest candles of this symbol.' },

  chart_fullscreen: { title: 'Full screen chart', body: 'Open this chart on its own page with a larger canvas and a side panel. The link can be shared.' },
  chart_browser_fullscreen: { title: 'Browser full screen', body: 'Hide the browser chrome and use the whole screen for the chart.' },
  chart_back: { title: 'Back', body: 'Return to the previous page.' },
  chart_search_symbol: { title: 'Change symbol', body: 'Search for another ticker. Shortcut: Ctrl+K.' },
  chart_adjusted: {
    title: 'Adjusted or raw prices',
    body: 'Adjusted prices are corrected for stock splits and dividends so past candles line up with today. Raw prices are what actually traded on the day.',
  },
  chart_restriction_why: {
    title: 'Why are some ranges disabled?',
    body: 'An applied indicator or strategy only works on certain intervals or ranges. Remove it to unlock them again.',
  },
  chart_data_source: { title: 'Data source', body: 'Shows whether prices are adjusted and the candle interval the provider actually returned.' },
  chart_stale: { title: 'Delayed data', body: 'The provider returned cached or older data. Candles may not include the latest trades.' },
  chart_seconds_live: { title: 'Seconds candles', body: 'Seconds candles are built from live ticks while the market is open. They start empty and fill in as trades arrive.' },

  indicator_hide: { title: 'Hide indicator', body: 'Hide this indicator without removing it. Hidden indicators do not restrict the timeframe.' },
  indicator_show: { title: 'Show indicator', body: 'Draw this indicator on the chart again.' },
  indicator_settings: { title: 'Indicator settings', body: 'Change the parameters of this indicator, for example the period.' },
  indicator_remove: { title: 'Remove indicator', body: 'Remove this indicator from the chart.' },
  indicator_reset_params: { title: 'Reset to default', body: 'Restore the default parameters of this indicator.' },
  indicator_beta: { title: 'Beta', body: 'Uses the older calculation engine. It has not been verified against reference values yet.' },
  indicator_verified: { title: 'Verified', body: 'Calculated by the tested indicator library: results are checked against reference values.' },
  indicator_from_strategy: { title: 'Added by strategy', body: 'This indicator was added by the applied strategy and is removed with it.' },
  indicator_blocked: { title: 'Not available on this timeframe', body: 'Change the interval or range first, then add this indicator.' },
  indicator_panel_toggle: { title: 'Side panel', body: 'Show or hide the panel with indicators, the strategy report and chart data.' },

  strategy_badge_remove: { title: 'Remove strategy', body: 'Remove the strategy, its signals and the indicators it added. Indicators you added yourself stay.' },
  strategy_reset_all: { title: 'Reset all', body: 'Remove every indicator and the applied strategy from the chart.' },
  strategy_open: { title: 'Strategies', body: 'Apply a rule-based strategy to see its buy and sell signals and a backtest on the loaded candles.' },
  strategy_win_rate: { title: 'Win rate', body: 'Share of closed trades in this backtest that made money. It describes only the loaded candles.' },
  strategy_trades: { title: 'Trades', body: 'Number of completed round trips (entry and exit) in the backtest, plus one if a trade is still open.' },
  strategy_profit_factor: { title: 'Profit factor', body: 'Total profit of winning trades divided by total loss of losing trades. Above 1 means the winners outweighed the losers.' },
  strategy_net_profit: { title: 'Net profit', body: 'Final equity compared with the starting capital, after fees and slippage.' },
  strategy_max_drawdown: { title: 'Max drawdown', body: 'Largest fall of the equity curve from a peak to the next low.' },
  strategy_buy_hold: { title: 'Buy & hold', body: 'Return from buying at the first candle and holding to the last, for comparison.' },
  strategy_exposure: { title: 'Exposure', body: 'Share of candles in which the strategy held a position.' },
  strategy_trade_row: { title: 'Trade', body: 'Click a trade to zoom the chart to it and highlight its entry and exit.' },

  chart_data_panel: { title: 'Chart data', body: 'Open, high, low, close, volume and every indicator value at the crosshair.' },

  /* Compare mode */
  compare_button: { title: 'Compare', body: 'Overlay up to 4 other symbols as % return, add a benchmark, and show relative strength.' },
  compare_symbols: { title: 'Compare with', body: 'Search a ticker or company to overlay. Lines show % return from the first bar of the range, so stocks at different prices are comparable.' },
  compare_benchmark: { title: 'Benchmark', body: 'The index or fund to measure this stock against: the market (SPY, QQQ), a sector fund, or any ticker you search for.' },
  compare_show_benchmark: { title: 'Show benchmark', body: 'Draw the benchmark\u2019s % return line on the chart next to your stock.' },
  relative_strength: { title: 'Relative strength', body: 'Stock % return minus benchmark % return, in points. Green above 0 means it is beating the benchmark; red means lagging. A rising line means it is gaining on the benchmark.' },

  /* Range growth chip */
  range_return: { title: 'Growth over the range', body: 'Change from the price at the start of the selected range to the latest price. It follows the range buttons (1M, 6M, 1Y, 5Y, Max) and the adjusted or raw price setting.' },
};
