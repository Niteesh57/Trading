"""P5 RSI(2) pullback (Larry Connors): buy a short, sharp dip inside a long-term uptrend; sell on the first bounce.

Rules (Connors and Alvarez, "Short Term Trading Strategies That Work", 2008; as tested by StockCharts and others):
    trend    close above its 200-bar simple average
    dip      2-bar RSI below 10 and close below its 5-bar average
    entry    next open
    exit     first close above the 5-bar average, sold at the next open; optional time stop
    stop     the published rules use none. `stop_mode=atr` adds a price stop `stop_atr` x ATR(14) below the entry;
             `none` keeps that distance only as the risk unit for sizing and R.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Optional

import numpy as np
import pandas as pd

from .indicators import rsi
from .p1 import size_and_stats
from .simple import RiskParams, atr_fn, simulate_long, sma


@dataclass
class P5Params(RiskParams):
    trend_len: int = 200
    rsi_len: int = 2
    rsi_entry: float = 5.0
    exit_len: int = 5
    stop_mode: str = "none"        # none | atr
    stop_atr: float = 3.0
    max_hold_bars: int = 10        # 0 = off


def run_p5(df: pd.DataFrame, interval: str = "1d", params: Optional[P5Params] = None, cache=None, **_) -> Dict[str, Any]:
    p = params or P5Params()
    o, h, l, c = (df[k].values.astype(float) for k in ("Open", "High", "Low", "Close"))
    n = len(c)
    base = {"params": p.to_dict()}
    if n < p.trend_len + 20:
        return {**base, "trades": [], "stats": size_and_stats([], df, p), "disabled_reason": f"needs at least {p.trend_len + 20} bars"}
    trend, exit_ma = sma(c, p.trend_len), sma(c, p.exit_len)
    r = rsi(c, p.rsi_len)
    a = atr_fn(h, l, c, 14)
    with np.errstate(invalid="ignore"):
        signal = (c > trend) & (r < p.rsi_entry) & (c < exit_ma) & np.isfinite(a)

    def stop(i, entry):
        return entry - p.stop_atr * a[i]

    def exit_rule(i, pos):
        if c[i] > exit_ma[i]:
            return "average_exit"
        if p.max_hold_bars and i - pos["entry_idx"] + 1 >= p.max_hold_bars:
            return "time"
        return None

    trades = simulate_long(o, h, l, c, start=p.trend_len, entry_signal=signal, initial_stop=stop, exit_rule=exit_rule,
                           p=p, kind="pullback", stop_intrabar=p.stop_mode == "atr",
                           info=lambda i: {"rsi": float(r[i]), "trend": float(trend[i])})
    last = n - 1
    if signal[last]:
        status = f"Buy signal: RSI({p.rsi_len}) is {r[last]:.1f} with price above the {p.trend_len}-bar average. Entry at the next open."
    elif c[last] > trend[last]:
        status = f"Uptrend, waiting for a dip: RSI({p.rsi_len}) is {r[last]:.1f}; a buy needs below {p.rsi_entry:g}."
    else:
        status = f"No trades: price is below its {p.trend_len}-bar average, so the long-term trend is down."
    return {**base, "trades": trades, "stats": size_and_stats(trades, df, p), "disabled_reason": None,
            "lines": {f"SMA {p.trend_len}": trend, f"SMA {p.exit_len}": exit_ma},
            "pane": {"title": f"RSI({p.rsi_len})", "series": {f"RSI({p.rsi_len})": r}, "levels": [p.rsi_entry], "min": 0, "max": 100},
            "status": status}
