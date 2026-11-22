/** Tooltips for premium strategies, the premium chart and the admin plan control. */
export default {
  /* Controls */
  premium_strategy: { title: 'Strategy', body: 'Switch between the premium strategies. The symbol, timeframe and range stay as they are.' },
  premium_symbol: { title: 'Search symbol', body: 'Type a ticker or company name and pick a result. The chart loads as soon as you choose. Press Enter to load exactly what you typed (for example ^GSPC).' },
  premium_interval: { title: 'Candle interval', body: 'Length of each candle. Greyed-out intervals are not supported by this strategy; hover one to see why.' },
  premium_period: { title: 'Visible range', body: 'How much loaded history is drawn; calculations and statistics still use the full fetched history, with its warm-up and confirmation delays.' },
  premium_settings: { title: 'Settings', body: 'Adjust entry, exit, indicator and risk rules; effective values for the run are listed in How this strategy works.' },
  premium_win_ratio: {
    title: 'Performance report',
    body: 'Summarises simulated closed trades over the available history, including costs, observed payoffs, sample size and a descriptive recent-period split.',
  },
  premium_show_unused: { title: 'Unused zones', body: 'Also draw zones that price never entered. Off keeps the chart readable.' },

  /* Chart key */
  premium_key_long: { title: 'Long entry', body: 'A simulated buy fill under the selected rules; select the trade row to inspect its entry, stop, target and confirmations.' },
  premium_key_short: { title: 'Short entry', body: 'A simulated short fill; real execution also depends on borrow availability and borrowing costs.' },
  premium_key_exit: { title: 'Trade exits', body: 'T1 exits the configured fraction, T2 exits the remainder, and Flip follows a structure reversal.' },
  premium_zone_sell: { title: 'Sell zone', body: 'Red box: the area price retraced into during a downtrend, where the strategy looks to sell short.' },
  premium_zone_buy: { title: 'Buy zone', body: 'Blue box: the area price retraced into during an uptrend, where the strategy looks to buy.' },
  premium_zone_smz: { title: 'Smart money zone', body: 'The darker band uses the active golden-pocket end and deep-zone fractions (defaults 0.786 and 0.826); its name does not establish institutional activity.' },
  premium_levels: { title: 'Strategy levels', body: 'Labels show the configured Fibonacci fractions; the swing extreme differs from the actual stop when buffers or close-based exits apply.' },
  premium_bx: { title: 'B-Xtrender', body: 'The bars show price momentum and its direction. The line is the smoothed momentum signal.' },
  premium_poc: { title: 'Point of control (POC)', body: 'The highest estimated volume row over the configured lookback; it is calculated from candle ranges, not exchange trade-by-trade volume.' },
  premium_profile: { title: 'Estimated volume profile', body: 'Each candle’s volume is distributed across its high–low range; row widths show that estimate, not guaranteed support, resistance or speed of future price movement.' },

  /* Summary and results */
  premium_trades_all: { title: 'Closed trades', body: 'Completed simulated trades over all loaded history; positions still open at the final bar are shown separately and excluded from win statistics.' },
  premium_win_rate: { title: 'Win rate', body: 'Share of trades that closed with a profit after fees. A low win rate can still make money when winners are bigger than losers.' },
  premium_payoff: { title: 'Payoff ratio', body: 'Average winning trade divided by average losing trade, both measured in R.' },
  premium_breakeven: { title: 'Break-even win rate', body: 'A descriptive break-even rate from the observed average win and loss; future payoffs can differ.' },
  premium_expectancy: { title: 'Average per trade', body: 'Mean simulated net result in units of initial price risk (R); historical positive values do not establish a future edge.' },
  premium_profit_factor: { title: 'Profit factor', body: 'Sum of positive net R divided by absolute negative net R; this is a trade-normalised historical measure.' },
  premium_return: { title: 'Simulated account return', body: 'Uses the configured capital and risk, an account-equity position cap and modelled costs; any remaining position is valued at the final data price.' },
  premium_drawdown: { title: 'Closed/terminal drawdown', body: 'Drawdown from closed-trade and terminal-mark account values; it does not include every intra-trade mark-to-market loss.' },
  premium_buy_hold: { title: 'Buy & hold', body: 'What simply holding the symbol over the same history would have returned.' },
  premium_exposure: { title: 'Time in market', body: 'Share of bars where the strategy held a position.' },
  premium_recent: { title: 'Most recent 30%', body: 'A descriptive chronological slice; it is not an untouched out-of-sample test when settings or strategies are selected after inspecting it.' },
  premium_first70: { title: 'First 70%', body: 'The older chronological slice, for comparison with recent results; no training or parameter freeze is performed here.' },
  premium_verdict: { title: 'Historical summary', body: 'Summarises the observed sample; it is not a production approval, a forecast or a recommendation for this stock.' },
  premium_confirmations: { title: 'Confirmations', body: 'Extra checks scored on each trade: volume block, point of control, thin air to the target, and B-Xtrender direction. Shows how trades with and without each check performed.' },

  /* Trades table */
  premium_col_side: { title: 'Setup', body: 'Long or short, or for the volume strategy whether it was a bounce or a breakout.' },
  premium_col_entry: { title: 'Entry', body: 'When the trade was opened.' },
  premium_col_price: { title: 'Entry price', body: 'The price the trade was filled at.' },
  premium_col_exit: { title: 'Exit', body: 'When the trade was fully closed.' },
  premium_col_result: { title: 'Result', body: 'Result in R after fees and slippage.' },
  premium_col_pnl: { title: 'P&L', body: 'Simulated dollar result using the configured capital, risk limit, position cap and costs; open positions are terminal marks.' },
  premium_col_end: { title: 'How it ended', body: 'Stop, target, second exit, or a flip when the trend structure reversed.' },

  /* Plans */
  premium_plan: { title: 'Plan', body: 'Premium strategies need the premium plan. An administrator switches plans from the Users page.' },
  premium_needs_volume: { title: 'Needs volume data', body: 'This strategy reads trading volume. It switches itself off for symbols whose data source reports no volume.' },
  users_plan: { title: 'Plan', body: 'Free users see locked premium strategies. Premium users can run them. Admins always have premium. Changes apply immediately.' },
};
