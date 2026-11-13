/** Tooltips for premium strategies, the premium chart and the admin plan control. */
export default {
  /* Controls */
  premium_strategy: { title: 'Strategy', body: 'Switch between the premium strategies. The symbol, timeframe and range stay as they are.' },
  premium_symbol: { title: 'Symbol', body: 'The ticker to analyse, for example AAPL or ^GSPC. US stocks and indices.' },
  premium_load: { title: 'Load symbol', body: 'Analyse the ticker you typed. You can also press Enter.' },
  premium_interval: { title: 'Candle interval', body: 'Length of each candle. Greyed-out intervals are not supported by this strategy; hover one to see why.' },
  premium_period: { title: 'Visible range', body: 'How much history is drawn. The strategy always studies the full history, so zones at the left edge are real.' },
  premium_settings: { title: 'Settings', body: 'Adjust the rules. The defaults are the values taught in the course.' },
  premium_win_ratio: {
    title: 'Know the win ratio',
    body: 'Runs this strategy over the symbol’s whole history and reports how often it won, how big wins and losses were, and whether recent trades still work.',
  },
  premium_show_unused: { title: 'Unused zones', body: 'Also draw zones that price never entered. Off keeps the chart readable.' },

  /* Chart key */
  premium_key_long: { title: 'Long entry', body: 'The strategy bought here, expecting price to rise.' },
  premium_key_short: { title: 'Short entry', body: 'The strategy sold short here, expecting price to fall.' },
  premium_key_exit: { title: 'Exit', body: 'A trade closed here (green = target or profit, red = stop). T1 is the first target, where half is sold. T2 is the second exit. Flip means the trend structure reversed.' },
  premium_zone_sell: { title: 'Sell zone', body: 'Red box: the area price retraced into during a downtrend, where the strategy looks to sell short.' },
  premium_zone_buy: { title: 'Buy zone', body: 'Blue box: the area price retraced into during an uptrend, where the strategy looks to buy.' },
  premium_zone_smz: { title: 'Smart money zone', body: 'The darker band, 0.786 to 0.826 of the last swing. The course’s best entry area.' },
  premium_levels: { title: 'Course levels', body: 'BOS - Stop Loss is the swing extreme (the stop). Target is the equal high or low. Golden Pocket and Optimal Trade Entry are the entry area between them.' },
  premium_bx: { title: 'B-Xtrender', body: 'Momentum indicator in the lower pane. Green bars mean buying pressure, red bars selling pressure. The line is a smoothed signal and its dots mark turns.' },
  premium_poc: { title: 'Point of control (POC)', body: 'The red line: the price with the most traded volume in the last 150 bars. Often acts as support or resistance.' },
  premium_profile: { title: 'Volume profile', body: 'The grey bars at the right edge: how much volume traded at each price. Wide bars are thick blocks, narrow gaps are thin air that price crosses quickly.' },

  /* Summary and results */
  premium_trades_all: { title: 'Trades', body: 'How many trades the strategy took over the whole history, not only the visible range.' },
  premium_win_rate: { title: 'Win rate', body: 'Share of trades that closed with a profit after fees. A low win rate can still make money when winners are bigger than losers.' },
  premium_payoff: { title: 'Payoff ratio', body: 'Average winning trade divided by average losing trade, both measured in R.' },
  premium_breakeven: { title: 'Break-even win rate', body: 'The win rate this payoff needs just to cover losses. Winning more often than this means profit.' },
  premium_expectancy: { title: 'Average per trade', body: 'The average result of one trade in R after costs. Above zero means the rules made money.' },
  premium_profit_factor: { title: 'Profit factor', body: 'Total profits divided by total losses. Above 1 is profitable.' },
  premium_return: { title: 'Account return', body: 'Result of risking 2% of the account per trade with no leverage, fees and slippage included.' },
  premium_drawdown: { title: 'Max drawdown', body: 'The largest fall from a peak in account value during the history.' },
  premium_buy_hold: { title: 'Buy & hold', body: 'What simply holding the symbol over the same history would have returned.' },
  premium_exposure: { title: 'Time in market', body: 'Share of bars where the strategy held a position.' },
  premium_recent: { title: 'Most recent 30%', body: 'The last part of the history. If it is much worse than the full history, the edge may have faded.' },
  premium_first70: { title: 'First 70%', body: 'The older part of the history, used as the baseline to compare with the recent part.' },
  premium_verdict: { title: 'Verdict', body: 'A plain summary of the numbers: favourable, mixed, weakening, unfavourable, or not enough trades to judge.' },
  premium_confirmations: { title: 'Confirmations', body: 'Extra checks scored on each trade: volume block, point of control, thin air to the target, and B-Xtrender direction. Shows how trades with and without each check performed.' },

  /* Trades table */
  premium_col_side: { title: 'Setup', body: 'Long or short, or for the volume strategy whether it was a bounce or a breakout.' },
  premium_col_entry: { title: 'Entry', body: 'When the trade was opened.' },
  premium_col_price: { title: 'Entry price', body: 'The price the trade was filled at.' },
  premium_col_exit: { title: 'Exit', body: 'When the trade was fully closed.' },
  premium_col_result: { title: 'Result', body: 'Result in R after fees and slippage.' },
  premium_col_pnl: { title: 'P&L', body: 'Profit or loss in dollars with 2% of the account risked per trade.' },
  premium_col_end: { title: 'How it ended', body: 'Stop, target, second exit, or a flip when the trend structure reversed.' },

  /* Plans */
  premium_plan: { title: 'Plan', body: 'Premium strategies need the premium plan. An administrator switches plans from the Users page.' },
  premium_needs_volume: { title: 'Needs volume data', body: 'This strategy reads trading volume. It switches itself off for symbols whose data source reports no volume.' },
  users_plan: { title: 'Plan', body: 'Free users see locked premium strategies. Premium users can run them. Admins always have premium. Changes apply immediately.' },
};
