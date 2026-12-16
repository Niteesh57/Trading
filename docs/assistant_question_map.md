# Analyst chat: question map

The questions users are likely to ask the analyst chat, the tool that answers each one, and what data is still missing.
Tools live in `backend/app/assistant/tools/` (registry in `base.py`) and are listed for the model by `chat_stream.SYSTEM`.

Status: **exists** = built before this pass, **new** = added in this pass, **missing data** = the site has no source for it yet.

## Data the site has

| Source | Where | Used by |
|---|---|---|
| Daily OHLCV bars (stored by the worker, adjusted) | `daily_bars` table, `prices.get_bars` / `get_closes` (falls back to Yahoo downloads) | every returns / indicator / scan tool |
| Stored daily RSI(14) for all US stocks | `indicator_daily` table | indicator_screen |
| Index members (S&P 500, Nasdaq-100, Dow) | `index_constituents` | all universe tools |
| Company profiles: sector, industry, market cap, name | `company_profiles` | sector filter, compare_stocks |
| Live quotes, movers | `screener_service.get_market_movers` | market_movers |
| Morning scanner (gap, RVOL, VWAP, ORB, momentum) | `scanner_service` | gap_scan |
| Sector & theme ETF quotes | `screener_service.get_sectors_and_themes_overview` | sector_performance |
| Fundamentals, 52w range, analyst target/rating | `yfinance_service.get_ticker_overview` | stock_snapshot |
| Stock news / market news | `yfinance_service.get_ticker_news`, `news_service` (Finnhub) | market_news, stock_snapshot |
| Earnings, dividends, splits, IPOs, economic calendar | `calendar_service` | market_events, stock_snapshot |
| User watchlists (per user) | `user_watchlists` | my_watchlist, `universe=watchlist` |
| Famous investors' holdings and trades (13F / Form 4) | `investor_profiles`, `investor_holdings`, `investor_activity` | investor_holdings |
| Strategy library + backtester | strategy-lib (`backtest.py`) | list_strategies, backtest_strategy |
| Premium strategy rankings (earlier vs recent half) | `premium_stock_rankings` | strategy_rankings (premium) |
| User strategy presets | `user_strategy_presets` | not exposed yet |
| Option chains (expiries, strikes, bid/ask, volume, OI, IV) | `yfinance_service.get_ticker_options` | options_chain, best_options |
| User trades (per user, new) | `portfolio_trades` table, `/api/user/portfolio/*`, Portfolio page | my_positions, my_pnl, portfolio_performance |

Not on the site: a brokerage connection (positions come only from trades the user enters or imports), option greeks from the data source (delta is estimated), intraday minute bars for scans, insider-trade screens across all stocks, short interest history, economic data series.

## Questions → tools

| Theme | Example questions | Tool | Status | Missing / notes |
|---|---|---|---|---|
| Movers | top gainers today; biggest losers; stocks going badly down | market_movers | exists | |
| Gap-ups | which stocks gapped up at the open; gap downs over 5% | gap_scan | exists | market hours only (scanner data) |
| Best picks today | best stock today; what looks strongest; what should I look at | best_picks | **new** | transparent score: 25% 1M momentum rank, 25% 3M rank, 20% trend vs SMA50/200, 15% RSI 45-65 zone, 15% volume 5d/50d; components and formula shown; research only |
| Period returns | which stock made the most profit this year; best performers this month; worst S&P 500 stocks YTD; top performers since 2024-01-01 | period_returns | **new** | 1d…5y, YTD, custom dates; drawdown and volatility per stock |
| Sector leaders | best tech stocks over 6 months; top energy stocks YTD | period_returns (`sector`) | **new** | sector/industry from stored profiles |
| Sector performance | which sector is doing best; how is tech doing this month | sector_performance | **new** | measured by sector ETFs |
| One stock | tell me about NVDA; is TSLA overbought; how is AAPL doing | stock_snapshot | **new** | price, returns, RSI, SMA/EMA, crosses, 52w, RVOL, volatility, valuation, analyst target, events, headlines, 6-month chart |
| Compare | compare AAPL and MSFT; NVDA vs AMD this year | compare_stocks | **new** | growth-of-100 chart, 2-10 stocks |
| Indicator values | last 15 RSI values of AAPL; SMA50 of MSFT | indicator_values | exists | RSI, SMA, EMA |
| RSI over a window | stocks with 60-day average RSI below 40; RSI above 70 on 15 of 30 days | rsi_scan | exists | any window 1-400 days |
| RSI ranking now | lowest RSI stocks; S&P 500 stocks with RSI under 30 | indicator_screen | exists | needs the worker to have run |
| 52-week highs/lows | stocks at new highs; near 52-week lows | price_scan (`new_52w_*`, `near_52w_*`) | **new** | |
| Volume | unusual volume today | price_scan (`unusual_volume`) | **new** | daily bars; no intraday RVOL outside the morning scanner |
| Trend / MAs | stocks below the 200-day; golden cross this week | price_scan (`above_sma`, `below_sma`, `golden_cross`, `death_cross`) | **new** | |
| MACD | MACD bullish crossover stocks; MACD turned negative this week; histogram rising | macd_scan | **new** | 12/26/9 by default; crosses within N days, histogram sign or direction; same formula as the chart (tested) |
| Bollinger Bands | Bollinger squeeze; stocks above the upper band; touched the lower band | bollinger_scan | **new** | 20/2 by default; squeeze = bandwidth in the lowest X% of the lookback; %B and bandwidth; matches the chart (tested) |
| ADX / trend strength | stocks in a strong uptrend; ADX above 30; trendless stocks; DI crossover | adx_scan | **new** | 14 by default, Wilder smoothing, threshold 25; matches the chart (tested) |
| Other indicators | Stochastic, CCI, Supertrend scans | none | missing tool | the chart computes them per stock; the same scan pattern can be added |
| Strategies | which strategies exist; which strategy works best on NVDA | list_strategies, backtest_strategy (`all`) | exists | |
| Backtests | backtest RSI on AAPL for 2 years; compare MACD and RSI on these | backtest_strategy | exists | equity curves, trades, summary tables |
| Strategy consistency | which stocks show continuous profitability with a strategy | strategy_rankings | **new** (premium) | uses the published premium ranking; free strategies need backtest_strategy per stock |
| Watchlist | how is my watchlist doing; which of my stocks is oversold; best in my watchlist this year | my_watchlist; any universe tool with `universe=watchlist` | **new** | current user's rows only |
| Positions | what do I own; how much NVDA do I have; my biggest holding | my_positions | **new** | from the user's own trades (Portfolio page or CSV import); average cost method |
| P&L | what is my P&L; how much did I make this year; best and worst holdings; did I make money on TSLA | my_pnl | **new** | realised, unrealised, total, today's change, allocation; period filters realised P&L |
| Portfolio performance | how has my portfolio done; am I beating SPY | portfolio_performance | **new** | time-weighted return vs SPY (or another benchmark); adjusted closes, so dividends count as growth |
| Changing trades | add/delete a trade for me | none (by design) | read-only | the assistant never writes trades; the user edits them on the Portfolio page |
| News | news on TSLA; why is NVDA moving; market news today | market_news | **new** | headlines only, no sentiment score |
| Earnings & events | who reports earnings this week; when does AAPL report; economic events | market_events | **new** | |
| Investors | what does Warren Buffett own; who holds NVDA | investor_holdings | **new** | tracked investors only |
| Option chain | AAPL options chain; NVDA calls expiring next month; implied volatility on TSLA | options_chain | **new** | expiry by date or nearest to N days; calls/puts/both; strike-distance filter; delta estimated with Black-Scholes (no greeks from Yahoo) |
| Best options | best option on NVDA; most liquid AAPL calls next month; cheapest puts on SPY | best_options | **new** | score = 30% liquidity (volume, OI) + 25% tight spread + 20% lower IV + 15% near spot + 10% time fit; every component shown; ranks tradability, not profit |
| "Best stock option today" | best stock option today | best_picks | exists | read as "best stock"; options tools are used when the question mentions options, calls, puts, strikes, expiry or IV |
| Intraday | 5-minute RSI; today's VWAP breakouts across stocks | gap_scan (VWAP/ORB) | partly | scope is daily bars first |

## Portfolio storage and endpoints

Trades live in `portfolio_trades` (user_id, symbol, side, quantity, price, fees, traded_at, note), created by `auto_migrate`. Positions are derived, never stored. Endpoints (signed-in user only): `GET/POST /api/user/portfolio/trades`, `PUT/DELETE /api/user/portfolio/trades/{id}`, `POST /api/user/portfolio/trades/import` (CSV text, all or nothing), `GET /api/user/portfolio/positions`. A change that would sell more shares than were held at that date is refused.

## How the model picks a tool

`chat_stream.SYSTEM` lists the routing above. For open-ended questions it must state the ranking method; it asks a clarifying question only when two readings need different tools and no default fits. Defaults: S&P 500, RSI 14, YTD, 2-year backtests.

## Demo mode

`ASSISTANT_DEMO=1` routes by keyword to scripted cards: my P&L/portfolio → my_pnl, options/calls/puts → best_options, MACD → macd_scan, backtest/strategy, RSI, gaps, profit/this year/returns → period_returns, best/strongest → best_picks, movers. Anything else gets a short text reply saying demo mode cannot answer it.
