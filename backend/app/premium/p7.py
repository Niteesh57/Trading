"""P7 Trend following with Supertrend and the 200-bar average: stay long while the trend is up, step aside when it turns.

Rules (Supertrend by Olivier Seban; 200-day trend filter, Faber 2007; time-series momentum, Hurst, Ooi and Pedersen 2017):
    entry   Supertrend(`st_len`, `st_mult`) turns up, or is already up when the trend filter turns on; with the
            filter on, price must also close above its `filter_len`-bar average. Buy the next open.
    exit    a close below the Supertrend line, sold at the next open. The line trails up as the trend runs.
    risk    the distance from the entry to the Supertrend line at entry is the risk unit (1R).
Works on stocks and on indices (for example ^NSEI, ^GSPC, ^NDX).
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Optional

import numpy as np
import pandas as pd

from .p1 import size_and_stats
from .simple import RiskParams, simulate_long, sma, supertrend


@dataclass
class P7Params(RiskParams):
    st_len: int = 10
    st_mult: float = 3.0
    trend_filter: str = "on"    # on | off
    filter_len: int = 200


def run_p7(df: pd.DataFrame, interval: str = "1d", params: Optional[P7Params] = None, cache=None, **_) -> Dict[str, Any]:
    p = params or P7Params()
    o, h, l, c = (df[k].values.astype(float) for k in ("Open", "High", "Low", "Close"))
    n = len(c)
    need = (p.filter_len if p.trend_filter == "on" else p.st_len) + 20
    base = {"params": p.to_dict()}
    if n < need:
        return {**base, "trades": [], "stats": size_and_stats([], df, p), "disabled_reason": f"needs at least {need} bars"}
    st = supertrend(h, l, c, p.st_len, p.st_mult)
    line, up = st["line"], st["up"]
    flt = sma(c, p.filter_len)
    with np.errstate(invalid="ignore"):
        ok = up & np.isfinite(line) & ((c > flt) if p.trend_filter == "on" else True)
    prev = np.concatenate(([False], ok[:-1]))
    signal = ok & ~prev

    def stop(i, entry):
        return line[i]

    def exit_rule(i, pos):
        return "trend_exit" if (not up[i]) or c[i] < line[i] else None

    trades = simulate_long(o, h, l, c, start=need - 20, entry_signal=signal, initial_stop=stop, exit_rule=exit_rule,
                           p=p, kind="trend", stop_intrabar=False, info=lambda i: {"supertrend": float(line[i])})
    last = n - 1
    if signal[last]:
        status = f"Trend just turned up. Buy at the next open; exit on a close below the Supertrend, now {line[last]:.2f}."
    elif ok[last]:
        status = f"In an uptrend. Stay long while price closes above the Supertrend, now {line[last]:.2f}."
    elif up[last]:
        status = f"Supertrend is up but price is below its {p.filter_len}-bar average ({flt[last]:.2f}). Waiting."
    else:
        status = f"Downtrend: stay out until price closes above the Supertrend, now {line[last]:.2f}."
    lines = {"Supertrend": line}
    if p.trend_filter == "on":
        lines[f"SMA {p.filter_len}"] = flt
    return {**base, "trades": trades, "stats": size_and_stats(trades, df, p), "disabled_reason": None,
            "lines": lines, "line_trend": {"Supertrend": up}, "status": status}
