"""Scripted chat for building and testing the chat screen without a model (ASSISTANT_DEMO=1).

It emits the same events as the real loop in chat_stream.run_chat: reasoning, a tool call, progress ticks,
heartbeats, a tool result in the ToolResult shape (rows, tables, series, facts, notes), the answer text and done.
Every number is made up and every card says so in its source line.
"""
import math
import os
import re
import time
from datetime import date, datetime, timedelta, timezone
from typing import Callable, Iterator

SOURCE = "Demo data (ASSISTANT_DEMO=1), not real prices"


def enabled() -> bool:
    return os.getenv("ASSISTANT_DEMO", "").strip().lower() in ("1", "true", "yes", "on")


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _col(key, label, unit=None):
    return {"key": key, "label": label, "unit": unit}


def _curve(seed: int, days: int = 120, drift: float = 0.0012) -> list[dict]:
    """A smooth made-up equity curve starting at 10,000."""
    start, value, points = date.today() - timedelta(days=days), 10_000.0, []
    for i in range(0, days, 2):
        value *= 1 + drift + 0.012 * math.sin((i + seed * 7) / 9) * math.cos(i / 23)
        points.append({"date": (start + timedelta(days=i)).isoformat(), "value": round(value)})
    return points


def _backtest() -> dict:
    rows = [
        {"symbol": "AAPL", "strategy": "RSI mean reversion", "trades": 14, "win_rate": 64.3, "net_pct": 21.8, "buy_hold_pct": 15.2, "vs_hold_pct": 6.6, "max_dd_pct": -8.4, "profit_factor": 1.92},
        {"symbol": "MSFT", "strategy": "RSI mean reversion", "trades": 11, "win_rate": 54.5, "net_pct": 9.4, "buy_hold_pct": 12.9, "vs_hold_pct": -3.5, "max_dd_pct": -11.2, "profit_factor": 1.31},
        {"symbol": "NVDA", "strategy": "RSI mean reversion", "trades": 17, "win_rate": 58.8, "net_pct": 34.6, "buy_hold_pct": 41.0, "vs_hold_pct": -6.4, "max_dd_pct": -14.9, "profit_factor": 1.74},
    ]
    return {
        "tool": "backtest_strategy", "title": "Backtest results", "inputs": {"symbols": ["AAPL", "MSFT", "NVDA"], "strategy": "rsi_mean_reversion", "period": "2y"},
        "columns": [_col("symbol", "Symbol"), _col("strategy", "Strategy"), _col("trades", "Trades"), _col("win_rate", "Win rate", "%"),
                    _col("net_pct", "Net return", "%"), _col("buy_hold_pct", "Buy & hold", "%"), _col("vs_hold_pct", "Vs hold", "%"),
                    _col("max_dd_pct", "Max drawdown", "%"), _col("profit_factor", "Profit factor")],
        "rows": rows,
        "series": [{"name": "AAPL · RSI mean reversion", "points": _curve(1)}, {"name": "NVDA · RSI mean reversion", "points": _curve(3, drift=0.0018)}],
        "tables": [
            {"title": "Strategies compared across these stocks", "columns": [_col("strategy", "Strategy"), _col("stocks", "Stocks"), _col("avg_net_pct", "Avg net return", "%"), _col("profitable", "Profitable on"), _col("avg_win_rate", "Avg win rate", "%")],
             "rows": [{"strategy": "RSI mean reversion", "stocks": 3, "avg_net_pct": 21.9, "profitable": "3 of 3", "avg_win_rate": 59.2},
                      {"strategy": "MACD trend", "stocks": 3, "avg_net_pct": 12.4, "profitable": "2 of 3", "avg_win_rate": 47.1}]},
            {"title": "Latest trades: AAPL · RSI mean reversion", "columns": [_col("entry", "Entered"), _col("exit", "Exited"), _col("entry_price", "Entry price", "USD"), _col("exit_price", "Exit price", "USD"), _col("return_pct", "Return", "%"), _col("reason", "Exit reason")],
             "rows": [{"entry": "2026-10-02", "exit": "2026-10-21", "entry_price": 221.4, "exit_price": 236.9, "return_pct": 7.0, "reason": "RSI above 70"},
                      {"entry": "2026-11-12", "exit": "2026-11-26", "entry_price": 229.8, "exit_price": 224.1, "return_pct": -2.48, "reason": "Stop loss"}]},
        ],
        "facts": ["Best: RSI mean reversion on NVDA, net +34.60% over 2y.", "Profitable on 3 of 3 stocks.", "Beat buy & hold on 1 of 3."],
        "notes": ["Demo backtest: fixed made-up trades, no commissions or slippage."],
        "source": SOURCE, "as_of": _now(),
    }


def _rsi_scan() -> dict:
    names = [("INTC", "Intel", 27.4), ("PFE", "Pfizer", 29.1), ("NKE", "Nike", 31.6), ("BA", "Boeing", 33.0), ("DIS", "Walt Disney", 34.8), ("CVS", "CVS Health", 35.2)]
    rows = [{"symbol": s, "name": n, "value": v, "rsi_latest": round(v + 2.1, 1), "rsi_average": v, "price": round(40 + i * 17.3, 2), "change_pct": round(-1.8 + i * 0.6, 2)}
            for i, (s, n, v) in enumerate(names)]
    return {
        "tool": "rsi_scan", "title": "RSI(14) scan: average RSI below 40 over 60 days", "inputs": {"universe": "sp500", "window_days": 60, "measure": "average", "threshold": 40, "comparison": "below"},
        "columns": [_col("symbol", "Symbol"), _col("name", "Name"), _col("value", "Avg RSI (60d)"), _col("rsi_latest", "Latest RSI"), _col("rsi_average", "Avg RSI (60d)"), _col("price", "Price", "USD"), _col("change_pct", "Day change", "%")],
        "rows": rows, "series": [], "tables": [],
        "facts": [f"{len(rows)} of 503 S&P 500 stocks matched (average RSI below 40 over 60 days).", "Lowest: INTC at 27.4."],
        "notes": ["RSI(14) uses Wilder smoothing on adjusted daily closes; a window is counted in trading days."],
        "source": SOURCE, "as_of": _now(),
    }


def _movers() -> dict:
    data = [("SMCI", "Super Micro Computer", "gainer", 48.2, 11.6), ("PLTR", "Palantir", "gainer", 31.7, 7.9), ("TSLA", "Tesla", "gainer", 412.5, 5.2),
            ("MRNA", "Moderna", "loser", 38.4, -9.3), ("WBA", "Walgreens", "loser", 9.1, -6.8), ("LULU", "Lululemon", "loser", 301.2, -5.5)]
    rows = [{"symbol": s, "name": n, "side": side, "price": p, "change_pct": c, "volume": 12_000_000 + i * 3_100_000, "market_cap": 2.1e10 * (i + 1)} for i, (s, n, side, p, c) in enumerate(data)]
    return {
        "tool": "market_movers", "title": "Top movers today", "inputs": {"direction": "both", "universe": "sp500", "count": 3},
        "columns": [_col("symbol", "Symbol"), _col("name", "Name"), _col("side", "Side"), _col("price", "Price", "USD"), _col("change_pct", "Change", "%"), _col("volume", "Volume"), _col("market_cap", "Market cap", "USD")],
        "rows": rows, "series": [], "tables": [],
        "facts": ["Biggest gainer: SMCI +11.60%.", "Biggest loser: MRNA -9.30%."], "notes": [],
        "source": SOURCE, "as_of": _now(),
    }


def _gaps() -> dict:
    data = [("RIVN", "Rivian", 8.4, 14.2, 9.1, 3.4), ("AMD", "Advanced Micro Devices", 5.1, 158.3, 4.6, 2.1), ("SHOP", "Shopify", 4.3, 96.7, 3.8, 1.9),
            ("UBER", "Uber", 3.6, 71.4, 2.9, 1.6)]
    rows = [{"symbol": s, "name": n, "gap_pct": g, "price": p, "change_pct": c, "rvol": v, "vwap_position_pct": round(g / 4, 2),
             "orb_status": "above range" if i < 2 else "inside range", "momentum_score": 82 - i * 7} for i, (s, n, g, p, c, v) in enumerate(data)]
    return {
        "tool": "gap_scan", "title": "Gap-ups at the open", "inputs": {"direction": "up", "min_gap_pct": 3, "universe": "sp500"},
        "columns": [_col("symbol", "Symbol"), _col("name", "Name"), _col("gap_pct", "Gap", "%"), _col("price", "Price", "USD"),
                    _col("change_pct", "Change", "%"), _col("rvol", "Relative volume", "x"), _col("vwap_position_pct", "Vs VWAP", "%"),
                    _col("orb_status", "Opening range"), _col("momentum_score", "Momentum score")],
        "rows": rows, "series": [], "tables": [],
        "facts": [f"{len(rows)} stocks gapped up 3% or more.", "Largest gap: RIVN +8.40%."], "notes": [],
        "source": SOURCE, "as_of": _now(),
    }


def _picks() -> dict:
    data = [("NVDA", "NVIDIA", 91.5, 12.4, 28.9, 100, 58.2, 100, 1.42, 89), ("AVGO", "Broadcom", 84.0, 9.1, 22.3, 100, 61.0, 100, 1.21, 59),
            ("META", "Meta Platforms", 77.2, 6.3, 18.7, 100, 63.9, 100, 0.95, 21)]
    rows = [{"rank": i + 1, "symbol": s, "name": n, "score": sc, "return_1m": r1, "return_3m": r3, "trend": tr, "rsi": rsi,
             "rsi_score": rs, "rvol": rv, "volume_score": vs} for i, (s, n, sc, r1, r3, tr, rsi, rs, rv, vs) in enumerate(data)]
    return {
        "tool": "best_picks", "title": "Strongest by composite score · S&P 500", "inputs": {"universe": "sp500", "limit": 3},
        "columns": [_col("rank", "#"), _col("symbol", "Symbol"), _col("name", "Name"), _col("score", "Score"), _col("return_1m", "1M return", "%"),
                    _col("return_3m", "3M return", "%"), _col("trend", "Trend score"), _col("rsi", "RSI(14)"), _col("rsi_score", "RSI score"),
                    _col("rvol", "Volume 5d/50d", "x"), _col("volume_score", "Volume score")],
        "rows": rows, "series": [], "tables": [],
        "facts": ["Top score: NVDA at 91.5 of 100.", "Scored 497 S&P 500 stocks.", "Method: momentum 50%, trend 20%, RSI zone 15%, volume 15%."],
        "notes": ["Score = 25% 1-month rank + 25% 3-month rank + 20% trend + 15% RSI zone + 15% volume.",
                  "Research and education only, not investment advice."],
        "source": SOURCE, "as_of": _now(),
    }


def _returns() -> dict:
    data = [("PLTR", "Palantir", 148.2, 24.1, 59.8), ("APP", "AppLovin", 121.7, 71.3, 158.1), ("VST", "Vistra", 96.4, 62.0, 121.8)]
    rows = [{"symbol": s, "name": n, "return_pct": r, "start_price": a, "end_price": b, "max_dd_pct": -18.5, "volatility_pct": 48.2, "sector": ""}
            for s, n, r, a, b in data]
    return {
        "tool": "period_returns", "title": "Top performers, year to date · S&P 500", "inputs": {"period": "ytd", "universe": "sp500"},
        "columns": [_col("symbol", "Symbol"), _col("name", "Name"), _col("return_pct", "Return", "%"), _col("start_price", "Start", "USD"),
                    _col("end_price", "Last", "USD"), _col("max_dd_pct", "Max drawdown", "%"), _col("volatility_pct", "Volatility (ann.)")],
        "rows": rows, "series": [{"name": "PLTR", "points": _curve(5, drift=0.006)}], "tables": [],
        "facts": ["Best: PLTR +148.20% (year to date).", "Up: 341 of 503 stocks.", "Average return: +11.40%."], "notes": [],
        "source": SOURCE, "as_of": _now(),
    }


def _options() -> dict:
    exp = (date.today() + timedelta(days=30)).isoformat()
    data = [("NVDA", "call", 140, 4.85, 1.0, 48210, 182400, 44.1, 0.52, 1.4, 88.2), ("NVDA", "call", 145, 2.92, 1.4, 35120, 120900, 43.0, 0.38, 4.9, 81.7),
            ("NVDA", "call", 135, 7.60, 0.8, 12400, 98100, 45.6, 0.66, -2.2, 79.5)]
    rows = [{"symbol": s, "type": t, "expiration": exp, "days": 30, "strike": k, "mid": m, "spread_pct": sp, "volume": v, "open_interest": oi,
             "iv_pct": iv, "delta": d, "distance_pct": dist, "score": sc, "contract": f"{s}{exp.replace('-', '')[2:]}C{k:05d}000"}
            for s, t, k, m, sp, v, oi, iv, d, dist, sc in data]
    return {
        "tool": "best_options", "title": "Most tradable calls · NVDA", "inputs": {"symbols": ["NVDA"], "side": "calls", "min_days": 7, "max_days": 60},
        "columns": [_col("symbol", "Symbol"), _col("type", "Type"), _col("expiration", "Expiry"), _col("days", "Days"), _col("strike", "Strike", "USD"),
                    _col("mid", "Mid", "USD"), _col("spread_pct", "Spread", "%"), _col("volume", "Volume"), _col("open_interest", "Open int."),
                    _col("iv_pct", "IV", "%"), _col("delta", "Delta (est.)"), _col("distance_pct", "From spot", "%"), _col("score", "Score")],
        "rows": rows, "series": [], "tables": [],
        "facts": [f"Top contract: NVDA call 140 exp {exp} (score 88.2)", "Contracts scored: 64", "Expiry window: 7-60 days"],
        "notes": ["score = 30% liquidity + 25% tight spread + 20% lower IV + 15% closeness to spot + 10% time fit.",
                  "Research and education only, not investment advice. The score ranks liquidity and cost, not the chance of profit."],
        "source": SOURCE, "as_of": _now(),
    }


def _macd() -> dict:
    data = [("AMZN", "Amazon", 2.41, 1.88, 0.53, 1), ("JPM", "JPMorgan Chase", 1.12, 0.79, 0.33, 2), ("COST", "Costco", 3.05, 2.86, 0.19, 4)]
    rows = [{"symbol": s, "name": n, "price": round(150 + i * 120.5, 2), "change_pct": round(0.8 + i * 0.3, 2), "macd": m, "signal": g, "histogram": h,
             "hist_change": round(h * 1.6, 2), "cross": "bullish", "cross_days_ago": ago} for i, (s, n, m, g, h, ago) in enumerate(data)]
    return {
        "tool": "macd_scan", "title": "MACD bullish crosses · S&P 500", "inputs": {"universe": "sp500", "condition": "bullish_cross", "within_days": 5},
        "columns": [_col("symbol", "Symbol"), _col("name", "Name"), _col("price", "Price", "USD"), _col("change_pct", "Day change", "%"), _col("macd", "MACD"),
                    _col("signal", "Signal"), _col("histogram", "Histogram"), _col("cross", "Last cross"), _col("cross_days_ago", "Sessions ago")],
        "rows": rows, "series": [], "tables": [], "facts": ["3 of 503 stocks matched."],
        "notes": ["MACD(12,26,9) on adjusted daily closes, same as the chart."], "source": SOURCE, "as_of": _now(),
    }


def _pnl() -> dict:
    data = [("NVDA", "open", 20, 0.0, 1184.0, 1184.0, 42.6, 96.0, 48.1), ("MSFT", "open", 5, 120.5, 210.0, 330.5, 10.4, -12.5, 35.7),
            ("TSLA", "closed", 0, -310.0, None, -310.0, None, None, None)]
    rows = [{"symbol": s, "status": st, "quantity": q, "realized_pnl": r, "unrealized_pnl": u, "total_pnl": t, "unrealized_pct": up, "day_change": dc, "allocation_pct": al}
            for s, st, q, r, u, t, up, dc, al in data]
    return {
        "tool": "my_pnl", "title": "My P&L · all time", "inputs": {"period": "all"},
        "columns": [_col("symbol", "Symbol"), _col("status", "Status"), _col("quantity", "Shares"), _col("realized_pnl", "Realised", "USD"),
                    _col("unrealized_pnl", "Unrealised", "USD"), _col("total_pnl", "Total P&L", "USD"), _col("unrealized_pct", "Open return", "%"),
                    _col("day_change", "Today", "USD"), _col("allocation_pct", "Allocation", "%")],
        "rows": rows, "series": [], "tables": [],
        "facts": ["Realised P&L (all time): -$189.50", "Unrealised P&L (now): $1,394.00", "Total: $1,204.50", "Today's change: $83.50",
                  "Best: NVDA ($1,184.00)", "Worst: TSLA (-$310.00)"],
        "notes": ["Average cost method: buys add to the cost basis (including fees); a sell realises quantity x (sell price - average cost) - fees."],
        "source": SOURCE, "as_of": _now(),
    }


FALLBACK = ("Demo mode can only show scripted examples (movers, gaps, RSI scan, MACD scan, backtest, best picks, period returns, "
            "best options, my P&L). "
            "Turn off ASSISTANT_DEMO and configure a model provider to get real answers.")

SCENARIOS = {
    "options": {
        "think": "An options question. I will rank NVDA calls 7 to 60 days out by the transparent tradability score and show each component.",
        "intro": "I'll rank NVDA calls by liquidity, spread, IV, distance from the price and time to expiry.\n\n",
        "tool": "best_options", "input": {"symbols": ["NVDA"], "side": "calls", "min_days": 7, "max_days": 60},
        "ticks": [(0, 1, "Loading NVDA option chains"), (1, 1, "Scoring contracts")],
        "result": _options,
        "answer": "The **NVDA 140 call** about 30 days out scores highest (88.2): the most volume and open interest and a 1% spread, close to the money. The score ranks how tradable a contract is, not whether it will make money, and options can lose their whole value.\n\nSource: demo data, as of today.",
    },
    "macd": {
        "think": "The user wants MACD crossovers. I will scan the S&P 500 for bullish signal-line crosses in the last 5 sessions.",
        "intro": "",
        "tool": "macd_scan", "input": {"universe": "sp500", "condition": "bullish_cross", "within_days": 5},
        "ticks": [(i, 503, f"Loaded {i} of 503 stocks") for i in (200, 503)],
        "result": _macd,
        "answer": "3 S&P 500 stocks had a bullish MACD cross in the last 5 sessions. **AMZN** crossed most recently, then **JPM** and **COST**.\n\nSource: demo data, as of today.",
    },
    "pnl": {
        "think": "The user asks about their own P&L. I will read their recorded trades and price the open positions.",
        "intro": "",
        "tool": "my_pnl", "input": {"period": "all"},
        "ticks": [(1, 1, "Pricing your positions")],
        "result": _pnl,
        "answer": "You are up **$1,204.50** in total: **$1,394.00** unrealised on open positions and **-$189.50** realised. **NVDA** is your best holding and **TSLA** (closed) your worst.\n\nSource: demo data, as of today.",
    },
    "backtest": {
        "think": "The user wants a backtest. I will run the RSI mean reversion strategy on AAPL, MSFT and NVDA over two years, then compare each with buy and hold. This replays every bar, so it takes a moment.",
        "intro": "I'll backtest RSI mean reversion on AAPL, MSFT and NVDA over 2 years.\n\n",
        "tool": "backtest_strategy", "input": {"symbols": ["AAPL", "MSFT", "NVDA"], "strategy": "rsi_mean_reversion", "period": "2y"},
        "ticks": [(1, 3, "Backtesting AAPL"), (2, 3, "Backtesting MSFT"), (3, 3, "Backtesting NVDA")],
        "result": _backtest,
        "answer": ("**NVDA** had the highest net return at **+34.60%**, but it trailed buy and hold; **AAPL** is the only stock where the strategy beat holding (+21.80% against +15.20%).\n\n"
                   "- Profitable on all 3 stocks, with win rates from 54.50% to 64.30%\n"
                   "- Best risk-adjusted: AAPL, profit factor 1.92 and the smallest drawdown (-8.40%)\n"
                   "- MSFT made money but lagged buy and hold by -3.50%\n\n"
                   "| Symbol | Net return | Buy & hold | vs hold | Max drawdown |\n"
                   "|---|---:|---:|---:|---:|\n"
                   "| AAPL | **+21.80%** | +15.20% | +6.60% | -8.40% |\n"
                   "| MSFT | +9.40% | +12.90% | -3.50% | -11.20% |\n"
                   "| NVDA | +34.60% | +41.00% | -6.40% | -14.90% |\n\n"
                   "**Caveat:** each stock has fewer than 20 trades, so these results are not statistically reliable. Research only, not a recommendation.\n\n"
                   "*Source: demo data (ASSISTANT_DEMO=1), as of today.*"),
    },
    "rsi": {
        "think": "This asks for stocks whose RSI stayed low across a window. I will scan the S&P 500 for average RSI(14) below 40 over the last 60 trading days, lowest first.",
        "intro": "Scanning the S&P 500 for average RSI below 40 over the last 60 days.\n\n",
        "tool": "rsi_scan", "input": {"universe": "sp500", "window_days": 60, "measure": "average", "threshold": 40, "comparison": "below", "sort": "lowest"},
        "ticks": [(i, 503, f"Calculated RSI for {i} of 503 stocks") for i in (60, 140, 230, 320, 410, 503)],
        "result": _rsi_scan,
        "answer": "6 stocks averaged an RSI below 40 over the last 60 days. **INTC** is the weakest at 27.4, followed by **PFE** (29.1) and **NKE** (31.6). Click any symbol to open its chart.\n\nSource: demo data, as of today.",
    },
    "gaps": {
        "think": "The user wants stocks that gapped up at the open. I will scan the S&P 500 for opening gaps of 3% or more.",
        "intro": "",
        "tool": "gap_scan", "input": {"direction": "up", "min_gap_pct": 3, "universe": "sp500"},
        "ticks": [(1, 2, "Fetching opening prices"), (2, 2, "Ranking by gap size")],
        "result": _gaps,
        "answer": "**RIVN** has the largest gap at **+8.4%** on 3.4x normal volume, followed by **AMD** (+5.1%) and **SHOP** (+4.3%).\n\nSource: demo data, as of today.",
    },
    "picks": {
        "think": "An open-ended 'best stock' question. I will rank the S&P 500 with the fixed composite score and show every component.",
        "intro": "I'll rank the S&P 500 by momentum, trend, RSI zone and volume.\n\n",
        "tool": "best_picks", "input": {"universe": "sp500", "limit": 3},
        "ticks": [(i, 503, f"Scored {i} of 503 stocks") for i in (120, 300, 503)],
        "result": _picks,
        "answer": "**NVDA** scores highest (91.5): top-decile 1- and 3-month momentum, price above its 50- and 200-day averages, RSI 58 and rising volume. **AVGO** and **META** follow. This ranks strength, not value, and it is not a recommendation.\n\nSource: demo data, as of today.",
    },
    "returns": {
        "think": "The user wants the biggest gains this year. I will rank the S&P 500 by year-to-date return.",
        "intro": "",
        "tool": "period_returns", "input": {"period": "ytd", "universe": "sp500"},
        "ticks": [(1, 2, "Loading daily closes"), (2, 2, "Measuring returns")],
        "result": _returns,
        "answer": "**PLTR** has the largest gain this year at **+148.2%**, ahead of **APP** (+121.7%) and **VST** (+96.4%).\n\nSource: demo data, as of today.",
    },
    "movers": {
        "think": "The user wants today's movers. I will fetch the top gainers and losers in the S&P 500.",
        "intro": "",
        "tool": "market_movers", "input": {"direction": "both", "universe": "sp500", "count": 3},
        "ticks": [(1, 2, "Fetching quotes"), (2, 2, "Ranking by change")],
        "result": _movers,
        "answer": "**SMCI** leads the gainers at **+11.6%**, with **PLTR** and **TSLA** behind it. **MRNA** is the biggest loser at **-9.3%**.\n\nSource: demo data, as of today.",
    },
}


def scenario_for(message: str) -> str | None:
    """The scripted example that matches the question, or None when demo mode has no answer for it."""
    text = message.lower()
    if any(w in text for w in ("my p&l", "my pnl", "my portfolio", "my positions", "my profit", "my holdings", "did i make")):
        return "pnl"
    if "stock option" not in text and re.search(r"\boptions?\b|\bcalls?\b|\bputs?\b|\bstrikes?\b|\bexpir", text):
        return "options"
    if "macd" in text:
        return "macd"
    if "backtest" in text or "strateg" in text:
        return "backtest"
    if "rsi" in text or "oversold" in text or "overbought" in text:
        return "rsi"
    if "gap" in text:
        return "gaps"
    if any(w in text for w in ("profit", "this year", "ytd", "year to date", "perform", "return")):
        return "returns"
    if any(w in text for w in ("best", "strongest", "top pick", "what should i")):
        return "picks"
    if any(w in text for w in ("mover", "gainer", "loser", "moving")):
        return "movers"
    return None


def _words(text: str, size: int = 3) -> Iterator[str]:
    words = text.split(" ")
    for i in range(0, len(words), size):
        yield " ".join(words[i:i + size]) + (" " if i + size < len(words) else "")


def run_demo(message: str, delay: float = 0.05, sleep: Callable[[float], None] = time.sleep) -> Iterator[dict]:
    """Yield the scripted events for one question. delay=0 runs instantly (tests)."""
    pause = (lambda k=1.0: sleep(delay * k)) if delay else (lambda k=1.0: None)
    name = scenario_for(message)
    if name is None:  # no scripted example: say so instead of showing an unrelated card
        yield {"type": "step", "n": 1}
        for piece in _words(FALLBACK):
            pause()
            yield {"type": "text-delta", "text": piece}
        yield {"type": "done"}
        return
    s = SCENARIOS[name]
    call_id = f"demo_{s['tool']}"
    yield {"type": "step", "n": 1}
    for piece in _words(s["think"]):
        pause()
        yield {"type": "reasoning-delta", "text": piece}
    for piece in _words(s["intro"]):
        pause()
        yield {"type": "text-delta", "text": piece}
    yield {"type": "tool-call", "id": call_id, "name": s["tool"], "input": s["input"]}
    for done, total, note in s["ticks"]:
        pause(12)
        yield {"type": "heartbeat"}
        yield {"type": "tool-progress", "id": call_id, "done": done, "total": total, "message": note}
    pause(6)
    yield {"type": "tool-result", "id": call_id, "name": s["tool"], "output": s["result"]()}
    yield {"type": "step", "n": 2}
    for piece in _words(s["answer"]):
        pause()
        yield {"type": "text-delta", "text": piece}
    yield {"type": "done"}
