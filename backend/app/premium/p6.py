"""P6 Momentum leaders: hold a stock while its 6- and 12-month momentum is strong; review once a month.

Rules (Jegadeesh and Titman 1993; the NSE Nifty200 Momentum 30 method of volatility-adjusted 6- and 12-month returns):
    score    the average of the 6-month and the 12-month return, each divided by the annualised volatility of
             daily returns over the past year. The most recent month is skipped for the 12-month return (12-1).
    review   on the last bar of each month: buy at the next open when the score is at least `min_score` and the
             12-1 month return is positive; sell at the next open when the score falls below `exit_score`.
    stop     the published method uses none. `stop_mode=atr` adds a price stop `stop_atr` x ATR(20) below the entry;
             `none` keeps that distance only as the risk unit for sizing and R.
The premium rankings list applies the same rules to every stock, so its top entries are the current momentum leaders.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Optional

import numpy as np
import pandas as pd

from .p1 import size_and_stats
from .simple import RiskParams, atr_fn, returns_vol, simulate_long


@dataclass
class P6Params(RiskParams):
    min_score: float = 1.0
    exit_score: float = 0.3
    stop_mode: str = "none"       # none | atr
    stop_atr: float = 4.0


def momentum_score(c: np.ndarray, bars_per_year: int = 252) -> Dict[str, np.ndarray]:
    n = len(c)
    m6, m12, skip = bars_per_year // 2, bars_per_year, max(1, bars_per_year // 12)
    r6 = np.full(n, np.nan)
    r12 = np.full(n, np.nan)
    r6[m6:] = c[m6:] / c[:-m6] - 1
    r12[m12:] = c[m12 - skip:n - skip] / c[:n - m12] - 1
    vol = returns_vol(c, bars_per_year, bars_per_year)
    with np.errstate(invalid="ignore", divide="ignore"):
        score = (r6 / vol + r12 / vol) / 2.0
    return {"score": score, "r6": r6, "r12": r12, "vol": vol}


def run_p6(df: pd.DataFrame, interval: str = "1d", params: Optional[P6Params] = None, cache=None, **_) -> Dict[str, Any]:
    p = params or P6Params()
    o, h, l, c = (df[k].values.astype(float) for k in ("Open", "High", "Low", "Close"))
    n = len(c)
    per_year = 52 if interval == "1wk" else 252
    base = {"params": p.to_dict()}
    if n < per_year + 30:
        return {**base, "trades": [], "stats": size_and_stats([], df, p), "disabled_reason": f"needs at least {per_year + 30} bars"}
    m = momentum_score(c, per_year)
    score = m["score"]
    idx = df.index.tz_localize(None) if df.index.tz is not None else df.index
    month = idx.year * 12 + idx.month
    month_end = np.append(month[1:] != month[:-1], False)  # the last bar's month is not finished
    a = atr_fn(h, l, c, 20)
    with np.errstate(invalid="ignore"):
        signal = month_end & (score >= p.min_score) & (m["r12"] > 0) & np.isfinite(a)

    def stop(i, entry):
        return entry - p.stop_atr * a[i]

    def exit_rule(i, pos):
        return "momentum_exit" if month_end[i] and not (score[i] >= p.exit_score) else None

    trades = simulate_long(o, h, l, c, start=per_year, entry_signal=signal, initial_stop=stop, exit_rule=exit_rule,
                           p=p, kind="momentum", stop_intrabar=p.stop_mode == "atr",
                           info=lambda i: {"score": float(score[i]), "r6_pct": float(m["r6"][i] * 100), "r12_pct": float(m["r12"][i] * 100)})
    last = n - 1
    s = score[last]
    leader = bool(np.isfinite(s) and s >= p.min_score and m["r12"][last] > 0)
    if not np.isfinite(s):
        status = "Not enough history for a momentum score yet."
    elif leader:
        status = f"Momentum leader: score {s:.2f} (6-month {m['r6'][last] * 100:+.1f}%, 12-1 month {m['r12'][last] * 100:+.1f}%). Qualifies at the month-end review."
    elif s >= p.exit_score:
        status = f"Score {s:.2f}: strong enough to keep holding, below {p.min_score:g} needed for a new buy."
    else:
        status = f"Weak momentum: score {s:.2f}, below the {p.exit_score:g} hold level."
    return {**base, "trades": trades, "stats": size_and_stats(trades, df, p), "disabled_reason": None,
            "pane": {"title": "Momentum score", "series": {"Momentum score": score}, "levels": [p.min_score, p.exit_score]},
            "status": status, "score": None if not np.isfinite(s) else float(s), "leader": leader}
