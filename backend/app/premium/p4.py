"""P4 52-week-high momentum breakout: a stock in a confirmed uptrend breaks out of a tight, quiet base near its high.

Rules (Minervini's trend template; George and Hwang 2004 on the 52-week high; O'Neil's base breakout):
    trend     close > 50-bar avg > 150-bar avg > 200-bar avg, the 200-bar avg higher than 20 bars ago,
              close within `max_from_high` of the 52-week high and at least `min_above_low` above the 52-week low
    base      the `base_bars` bars before the breakout span at most `max_depth` from high to low, and (when volume
              is available) their average volume is below the 50-bar average ("volume dry-up")
    breakout  a close above the base high on at least `vol_mult` x the 50-bar average volume; buy the next open
    stop      the base low, but never more than `max_stop_pct` below the entry (Minervini: 7-8%)
    exit      a close below the `exit_len`-bar average, sold at the next open
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, Optional

import numpy as np
import pandas as pd

from .p1 import size_and_stats
from .simple import RiskParams, rolling_max, rolling_min, simulate_long, sma

YEAR = {"1d": 252, "1wk": 52}


@dataclass
class P4Params(RiskParams):
    max_from_high: float = 25.0     # % below the 52-week high, at most
    min_above_low: float = 30.0     # % above the 52-week low, at least
    base_bars: int = 25
    max_depth: float = 15.0         # % from base high to base low
    vol_mult: float = 1.5
    require_dry_up: str = "on"      # on | off
    max_stop_pct: float = 8.0
    exit_len: int = 50


def run_p4(df: pd.DataFrame, interval: str = "1d", params: Optional[P4Params] = None, cache=None, **_) -> Dict[str, Any]:
    p = params or P4Params()
    o, h, l, c, v = (df[k].values.astype(float) for k in ("Open", "High", "Low", "Close", "Volume"))
    n = len(c)
    year = YEAR.get(interval, 252)
    scale = year / 252.0
    l50, l150, l200 = (max(5, int(round(x * scale))) for x in (50, 150, 200))
    base = {"params": p.to_dict()}
    if n < max(year, l200) + 30:
        return {**base, "trades": [], "stats": size_and_stats([], df, p), "disabled_reason": f"needs at least {max(year, l200) + 30} bars"}
    s50, s150, s200 = sma(c, l50), sma(c, l150), sma(c, l200)
    exit_ma = sma(c, max(5, int(round(p.exit_len * scale))))
    hi52, lo52 = rolling_max(h, year), rolling_min(l, year)
    has_volume = (v > 0).mean() > 0.9
    v50 = sma(v, l50)
    bh = np.concatenate(([np.nan], rolling_max(h, p.base_bars)[:-1]))   # base high over the bars BEFORE this one
    bl = np.concatenate(([np.nan], rolling_min(l, p.base_bars)[:-1]))
    bv = np.concatenate(([np.nan], sma(v, p.base_bars)[:-1]))
    rise = np.full(n, False)
    rise[20:] = s200[20:] > s200[:-20]
    with np.errstate(invalid="ignore", divide="ignore"):
        template = (c > s50) & (s50 > s150) & (s150 > s200) & rise & \
                   (c >= hi52 * (1 - p.max_from_high / 100)) & (c >= lo52 * (1 + p.min_above_low / 100))
        tight = (bh - bl) / bh <= p.max_depth / 100
        breakout = (c > bh) & (np.concatenate(([np.inf], c[:-1])) <= bh)
        if has_volume:
            vol_ok = v >= p.vol_mult * v50
            dry = (bv < v50) if p.require_dry_up == "on" else np.ones(n, dtype=bool)
        else:
            vol_ok = dry = np.ones(n, dtype=bool)
        signal = template & tight & breakout & vol_ok & dry & np.isfinite(bl)

    def stop(i, entry):
        return max(bl[i], entry * (1 - p.max_stop_pct / 100))

    def exit_rule(i, pos):
        return "trend_exit" if c[i] < exit_ma[i] else None

    trades = simulate_long(o, h, l, c, start=max(year, l200), entry_signal=signal, initial_stop=stop, exit_rule=exit_rule,
                           p=p, kind="breakout", info=lambda i: {"base_high": float(bh[i]), "base_low": float(bl[i])})
    last = n - 1
    depth = (bh[last] - bl[last]) / bh[last] * 100 if np.isfinite(bh[last]) else float("nan")
    if signal[last]:
        status = f"Breakout today above the base high {bh[last]:.2f}. Entry at the next open, stop near {max(bl[last], c[last] * (1 - p.max_stop_pct / 100)):.2f}."
    elif template[last] and tight[last]:
        status = f"In a tight base ({depth:.1f}% deep) inside an uptrend. A close above {bh[last]:.2f} on strong volume triggers a buy."
    elif template[last]:
        status = f"Uptrend passes the template, but the last {p.base_bars} bars are {depth:.1f}% deep, wider than {p.max_depth:g}%. Waiting for a tighter base."
    else:
        status = "Not in a qualifying uptrend near its 52-week high, so there is no setup."
    return {**base, "trades": trades, "stats": size_and_stats(trades, df, p), "disabled_reason": None,
            "lines": {f"SMA {l50}": s50, f"SMA {l200}": s200, "Base high": bh},
            "status": status, "volume_used": bool(has_volume)}
