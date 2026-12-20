/**
 * Every tooltip definition in the app lives here, so wording can be edited in one place.
 * Keys are stable IDs used by <Hint id="..."> and <Metric hint="...">.
 * Keep each entry to one or two plain-language sentences.
 */
export const TOOLTIPS = {
  /* ── Navigation & chrome ─────────────────────────────────────────────── */
  nav_assistant: { title: 'Super Formula', body: 'Chat with the market assistant. It checks live data, shows its steps and puts results in tables. Your past chats are saved in the sidebar.' },
  nav_indices: { title: 'Indices', body: 'Market overview for the S&P 500, Nasdaq, Dow and other benchmarks.' },
  nav_scanner: { title: 'Scanner', body: 'Intraday momentum scanner: gappers, volume spikes and breakouts.' },
  nav_calendar: { title: 'Events & News', body: 'Earnings, economic releases and market-moving headlines.' },
  nav_universe: { title: 'Universe', body: 'Browse every tracked stock by market-cap tier and sector.' },
  nav_investors: { title: 'Profiles', body: 'Well-known investors and the stocks they hold.' },
  nav_portfolio: { title: 'Portfolio', body: 'Your own trades, positions and P&L. Only you can see them.' },
  search: { title: 'Search', body: 'Find any US ticker or company. Shortcut: Ctrl/⌘ + K.' },
  sidebar_toggle: { title: 'Sidebar', body: 'Show or hide the watchlist sidebar.' },
  theme_toggle: { title: 'Theme', body: 'Switch between the light and dark appearance.' },
  live_badge: { title: 'Live', body: 'Prices are streaming in real time over a live market connection.' },
  delayed_badge: { title: 'Delayed', body: 'The market is closed or the live feed is unavailable; showing the last known price.' },

  /* ── Quote ───────────────────────────────────────────────────────────── */
  price: { title: 'Last price', body: 'Most recent traded price.' },
  change: { title: 'Change', body: 'Difference between the last price and the previous close.' },
  change_pct: { title: 'Change %', body: 'Price change as a percentage of the previous close.' },
  open: { title: 'Open', body: 'First traded price of the current session.' },
  prev_close: { title: 'Previous close', body: 'Closing price of the previous trading session.' },
  day_range: { title: 'Day range', body: 'Lowest and highest price traded today.' },
  day_high: { title: 'Day high', body: 'Highest price traded today.' },
  day_low: { title: 'Day low', body: 'Lowest price traded today.' },
  week52_range: { title: '52-week range', body: 'Lowest and highest price over the past year.' },
  volume: { title: 'Volume', body: 'Number of shares traded in the current session.' },
  avg_volume: { title: 'Average volume', body: 'Average daily shares traded, usually over the last 3 months.' },
  rel_volume: { title: 'Relative volume', body: "Today's volume divided by average volume. Above 1 means busier than usual." },
  vwap: { title: 'VWAP', body: 'Volume-weighted average price: the average price paid per share today, weighted by volume.' },
  bid_ask: { title: 'Bid / Ask', body: 'Best price buyers are offering and sellers are asking right now.' },
  pre_market: { title: 'Pre-market', body: 'Price trading before the regular session opens (4:00–9:30 ET).' },
  after_hours: { title: 'After hours', body: 'Price trading after the regular session closes (16:00–20:00 ET).' },

  /* ── Fundamentals ────────────────────────────────────────────────────── */
  market_cap: { title: 'Market cap', body: 'Share price × shares outstanding: the total market value of the company.' },
  enterprise_value: { title: 'Enterprise value', body: 'Market cap plus debt minus cash: the cost to buy the whole business.' },
  pe_ratio: { title: 'P/E ratio', body: 'Price divided by the last 12 months of earnings per share. Higher means investors pay more per dollar of profit.' },
  forward_pe: { title: 'Forward P/E', body: 'Price divided by expected earnings per share for the next 12 months.' },
  peg_ratio: { title: 'PEG ratio', body: 'P/E divided by expected earnings growth. Around 1 is often considered fairly valued.' },
  ps_ratio: { title: 'P/S ratio', body: 'Market cap divided by annual revenue.' },
  pb_ratio: { title: 'P/B ratio', body: 'Price divided by book value (assets minus liabilities) per share.' },
  ev_ebitda: { title: 'EV / EBITDA', body: 'Enterprise value divided by earnings before interest, taxes, depreciation and amortization.' },
  eps: { title: 'EPS', body: 'Earnings per share: net profit divided by shares outstanding.' },
  revenue: { title: 'Revenue', body: 'Total sales before any costs are subtracted.' },
  gross_margin: { title: 'Gross margin', body: 'Share of revenue left after the direct cost of goods sold.' },
  operating_margin: { title: 'Operating margin', body: 'Share of revenue left after operating costs, before interest and taxes.' },
  net_margin: { title: 'Net margin', body: 'Share of revenue kept as profit after all expenses.' },
  roe: { title: 'Return on equity', body: "Net income as a share of shareholders' equity." },
  roa: { title: 'Return on assets', body: 'Net income as a share of total assets.' },
  debt_equity: { title: 'Debt / Equity', body: "Total debt divided by shareholders' equity. Higher means more leverage." },
  current_ratio: { title: 'Current ratio', body: 'Current assets divided by current liabilities. Above 1 means short-term bills are covered.' },
  free_cash_flow: { title: 'Free cash flow', body: 'Cash from operations minus capital spending: cash the business can return or reinvest.' },
  dividend_yield: { title: 'Dividend yield', body: 'Annual dividend per share divided by share price.' },
  payout_ratio: { title: 'Payout ratio', body: 'Share of earnings paid out as dividends.' },
  beta: { title: 'Beta', body: 'How much the stock moves relative to the market. 1 moves with the market; above 1 is more volatile.' },
  shares_outstanding: { title: 'Shares outstanding', body: 'Total shares currently held by all shareholders.' },
  float: { title: 'Float', body: 'Shares available for public trading, excluding insider-held shares.' },
  short_interest: { title: 'Short interest', body: 'Share of the float currently sold short. High values can fuel short squeezes.' },
  sector: { title: 'Sector', body: 'Broad industry group the company belongs to.' },
  income_statement: { title: 'Income statement', body: 'Revenue, costs and profit over a period.' },
  balance_sheet: { title: 'Balance sheet', body: 'What the company owns (assets) and owes (liabilities) at a point in time.' },
  cash_flow: { title: 'Cash flow statement', body: 'Cash moving in and out from operations, investing and financing.' },

  /* ── Options ─────────────────────────────────────────────────────────── */
  expiration: { title: 'Expiration', body: 'Date the option contract expires.' },
  strike: { title: 'Strike', body: 'Price at which the option holder can buy (call) or sell (put) the stock.' },
  call: { title: 'Call', body: 'Right to buy the stock at the strike price before expiration.' },
  put: { title: 'Put', body: 'Right to sell the stock at the strike price before expiration.' },
  iv: { title: 'Implied volatility', body: 'Market-implied expected yearly move, derived from option prices. Higher IV means pricier options.' },
  iv_rank: { title: 'IV rank', body: 'Where current IV sits between its 1-year low (0) and high (100).' },
  iv_smile: { title: 'Volatility smile', body: 'Implied volatility plotted across strikes. Skew shows whether puts or calls are priced richer.' },
  open_interest: { title: 'Open interest', body: 'Number of option contracts currently open (not yet closed or exercised).' },
  option_volume: { title: 'Option volume', body: 'Contracts traded today.' },
  put_call_ratio: { title: 'Put/Call ratio', body: 'Put volume or open interest divided by calls. Above 1 leans bearish, below 1 leans bullish.' },
  max_pain: { title: 'Max pain', body: 'Strike at which the most options would expire worthless.' },
  delta: { title: 'Delta', body: 'How much the option price changes for a $1 move in the stock. Also a rough probability of finishing in the money.' },
  gamma: { title: 'Gamma', body: 'How fast delta changes as the stock moves.' },
  theta: { title: 'Theta', body: 'Value the option loses per day from the passage of time.' },
  vega: { title: 'Vega', body: 'How much the option price changes for a 1-point change in implied volatility.' },
  itm: { title: 'In the money', body: 'Option that would have value if exercised now.' },
  breakeven: { title: 'Breakeven', body: 'Stock price at expiration where the trade neither makes nor loses money.' },
  payoff: { title: 'Payoff diagram', body: 'Profit or loss of the position at expiration across stock prices.' },
  expected_move: { title: 'Expected move', body: 'Range the options market prices in by expiration, based on implied volatility.' },

  /* ── Technicals ──────────────────────────────────────────────────────── */
  indicators: { title: 'Indicators', body: 'Add technical overlays and oscillators to the chart.' },
  candle_style: { title: 'Chart type', body: 'Change how price is drawn: candles, bars, line, area and more.' },
  interval: { title: 'Interval', body: 'Time covered by each candle.' },
  period: { title: 'Range', body: 'How much history the chart shows.' },
  sma: { title: 'SMA', body: 'Simple moving average: the average closing price over the chosen number of periods.' },
  ema: { title: 'EMA', body: 'Exponential moving average: like SMA but weights recent prices more.' },
  rsi: { title: 'RSI', body: 'Relative Strength Index (0–100). Above 70 is often called overbought, below 30 oversold.' },
  macd: { title: 'MACD', body: 'Difference between a fast and slow EMA. Crossovers of its signal line hint at momentum shifts.' },
  bollinger: { title: 'Bollinger Bands', body: 'A moving average with bands two standard deviations above and below it.' },
  atr: { title: 'ATR', body: 'Average True Range: typical daily price movement, a volatility gauge.' },
  support_resistance: { title: 'Support / Resistance', body: 'Price levels where buying or selling has repeatedly stepped in.' },
  trend: { title: 'Trend', body: 'Overall direction of price based on moving averages.' },

  /* ── Breadth & indices ───────────────────────────────────────────────── */
  advancers: { title: 'Advancers', body: 'Number of index members trading higher today.' },
  decliners: { title: 'Decliners', body: 'Number of index members trading lower today.' },
  adv_dec: { title: 'Advance / Decline', body: 'Advancers versus decliners. Shows how broad a move is.' },
  above_sma50: { title: '% above 50-day', body: 'Share of index members trading above their 50-day moving average.' },
  above_sma200: { title: '% above 200-day', body: 'Share of index members trading above their 200-day moving average.' },
  new_highs_lows: { title: 'New highs / lows', body: 'Members hitting new 52-week highs versus new 52-week lows.' },
  top_movers: { title: 'Top movers', body: 'Biggest percentage gainers and losers in the index today.' },
  sector_heatmap: { title: 'Sector heatmap', body: 'Tile size is market cap; colour is today\u2019s percentage change.' },
  constituents: { title: 'Constituents', body: 'Companies that make up the index.' },
  weight: { title: 'Weight', body: "Company's share of the index, based on market cap." },
  cap_tier: { title: 'Market-cap tier', body: 'Mega > $200B, Large $10–200B, Mid $2–10B, Small $300M–2B, Micro < $300M.' },

  /* ── Analysts & estimates ────────────────────────────────────────────── */
  analyst_rating: { title: 'Analyst rating', body: 'Consensus recommendation across covering analysts, from Strong Sell to Strong Buy.' },
  price_target: { title: 'Price target', body: "Analysts' average 12-month price forecast." },
  target_upside: { title: 'Upside', body: 'Distance from the current price to the average price target.' },
  target_range: { title: 'Target range', body: 'Lowest and highest analyst price targets.' },
  num_analysts: { title: 'Analysts', body: 'Number of analysts covering the stock.' },
  eps_estimate: { title: 'EPS estimate', body: 'Consensus forecast for earnings per share in the period.' },
  revenue_estimate: { title: 'Revenue estimate', body: 'Consensus forecast for revenue in the period.' },
  eps_surprise: { title: 'Surprise', body: 'How far reported EPS beat or missed the consensus estimate.' },
  revisions: { title: 'Estimate revisions', body: 'How many analysts raised or lowered their estimates recently. Upward revisions are a positive sign.' },
  growth_estimate: { title: 'Growth estimate', body: 'Expected percentage change in earnings versus the prior period.' },

  /* ── Holders ─────────────────────────────────────────────────────────── */
  institutional: { title: 'Institutional ownership', body: 'Share of stock held by funds, banks and other institutions.' },
  insider: { title: 'Insider ownership', body: 'Share of stock held by executives, directors and large owners.' },
  holder_change: { title: 'Change', body: 'Change in shares held since the previous filing.' },

  /* ── Scanner ─────────────────────────────────────────────────────────── */
  gap_pct: { title: 'Gap %', body: "Difference between today's open and yesterday's close." },
  momentum_score: { title: 'Momentum score', body: 'Combined score of price change, relative volume and trend strength.' },
  float_rotation: { title: 'Float rotation', body: 'Volume divided by float. Above 1 means the whole float has traded today.' },

  /* ── Calendar ────────────────────────────────────────────────────────── */
  earnings_time: { title: 'Report time', body: 'BMO = before market open, AMC = after market close.' },
  impact: { title: 'Impact', body: 'How strongly this event has historically moved markets.' },
  actual_forecast: { title: 'Actual vs forecast', body: 'Released figure compared with the consensus forecast.' },

  /* ── Watchlists & account ────────────────────────────────────────────── */
  watchlist_add: { title: 'Add to watchlist', body: 'Save this symbol to one of your watchlists.' },
  strategy_preset: { title: 'Strategy preset', body: 'Saved set of indicators and chart settings you can apply in one click.' },
};

import chart from './tooltips/chart';
import options from './tooltips/options';
import ticker from './tooltips/ticker';
import indices from './tooltips/indices';
import universe from './tooltips/universe';
import calendar from './tooltips/calendar';
import scanner from './tooltips/scanner';
import account from './tooltips/account';
import premium from './tooltips/premium';

// Area files may add new IDs; the core entries above win on conflict.
const ALL = { ...chart, ...options, ...ticker, ...indices, ...universe, ...calendar, ...scanner, ...account, ...premium, ...TOOLTIPS };

export function getTooltip(id) {
  return ALL[id] || null;
}
