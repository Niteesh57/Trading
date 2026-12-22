"""Shared engine for the rule-based premium strategies P4-P7 (long only, daily or weekly bars).

Every rule is decided on a completed bar and acted on at the NEXT bar's open, so nothing looks ahead:
    entry signal at the close of bar i  -> buy at the open of bar i+1
    exit signal at the close of bar i   -> sell at the open of bar i+1
    a price stop (when `stop_intrabar`) -> sells as soon as a low reaches it, at the stop or the open if it gapped below
R is the distance from the entry to the initial stop. Strategies whose published rules use no price stop still define
that distance (the "risk unit") so results are comparable with P1 and P2 and position sizing works the same way.
Costs: fee and slippage on both sides, charged in R.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Callable, Dict, List, Optional

import numpy as np
import pandas as pd

from .indicators import atr as atr_fn, rma


@dataclass
class RiskParams:
    initial_capital: float = 5000.0
    risk_pct: float = 2.0
    fee_pct: float = 0.05
    slippage_pct: float = 0.05

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def sma(x: np.ndarray, n: int) -> np.ndarray:
    x = np.asarray(x, dtype=float)
    out = np.full(len(x), np.nan)
    if n <= 0 or len(x) < n:
        return out
    cs = np.cumsum(np.insert(x, 0, 0.0))
    out[n - 1:] = (cs[n:] - cs[:-n]) / n
    return out


def rolling_max(x: np.ndarray, n: int) -> np.ndarray:
    return pd.Series(x).rolling(n, min_periods=n).max().to_numpy()


def rolling_min(x: np.ndarray, n: int) -> np.ndarray:
    return pd.Series(x).rolling(n, min_periods=n).min().to_numpy()


def supertrend(h: np.ndarray, l: np.ndarray, c: np.ndarray, length: int = 10, mult: float = 3.0) -> Dict[str, np.ndarray]:
    """TradingView-style Supertrend. `line` is the active band; `up` is True while the trend is up."""
    n = len(c)
    a = atr_fn(h, l, c, length)
    mid = (h + l) / 2.0
    upper, lower = mid + mult * a, mid - mult * a
    fu, fl = np.full(n, np.nan), np.full(n, np.nan)
    up = np.zeros(n, dtype=bool)
    line = np.full(n, np.nan)
    for i in range(n):
        if not np.isfinite(a[i]):
            continue
        if i == 0 or not np.isfinite(fu[i - 1]):
            fu[i], fl[i], up[i] = upper[i], lower[i], True
        else:
            fu[i] = upper[i] if (upper[i] < fu[i - 1] or c[i - 1] > fu[i - 1]) else fu[i - 1]
            fl[i] = lower[i] if (lower[i] > fl[i - 1] or c[i - 1] < fl[i - 1]) else fl[i - 1]
            if up[i - 1]:
                up[i] = not (c[i] < fl[i])
            else:
                up[i] = c[i] > fu[i]
        line[i] = fl[i] if up[i] else fu[i]
    return {"line": line, "up": up, "atr": a}


def returns_vol(c: np.ndarray, n: int, per_year: int = 252) -> np.ndarray:
    """Annualised standard deviation of log returns over n bars."""
    lr = np.full(len(c), np.nan)
    lr[1:] = np.diff(np.log(c))
    return pd.Series(lr).rolling(n, min_periods=max(20, n // 2)).std().to_numpy() * np.sqrt(float(per_year))


def simulate_long(
    o: np.ndarray, h: np.ndarray, l: np.ndarray, c: np.ndarray, *,
    start: int,
    entry_signal: np.ndarray,
    initial_stop: Callable[[int, float], Optional[float]],
    exit_rule: Callable[[int, Dict[str, Any]], Optional[str]],
    p: RiskParams,
    kind: str,
    stop_intrabar: bool = True,
    trail: Optional[Callable[[int, Dict[str, Any]], Optional[float]]] = None,
    target: Optional[Callable[[int, float, float], Optional[float]]] = None,
    info: Optional[Callable[[int], Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """One position at a time. Returns trades in the same shape as P2 (r_net, exits, risk_per_share...)."""
    n = len(c)
    trades: List[Dict[str, Any]] = []
    pos: Optional[Dict[str, Any]] = None

    def close(i: int, px: float, reason: str) -> None:
        pos["exits"].append({"idx": i, "px": float(px), "frac": 1.0, "reason": reason})
        trades.append(pos)

    for i in range(max(1, start), n):
        just_closed = False
        if pos is not None:
            if pos["pending"]:
                close(i, o[i], pos["pending"])
                pos, just_closed = None, True
            elif stop_intrabar and l[i] <= pos["stop"]:
                close(i, min(o[i], pos["stop"]), "stop")
                pos, just_closed = None, True
            elif pos["target"] is not None and h[i] >= pos["target"]:
                close(i, max(o[i], pos["target"]), "target")
                pos, just_closed = None, True
            else:
                reason = exit_rule(i, pos)
                if reason and i + 1 < n:
                    pos["pending"] = reason
                elif trail is not None:
                    new = trail(i, pos)
                    if new is not None and np.isfinite(new) and new > pos["stop"]:
                        pos["stop"] = float(new)
        if pos is not None or just_closed:
            continue
        if not entry_signal[i - 1]:
            continue
        entry = float(o[i])
        stop = initial_stop(i - 1, entry)
        if stop is None or not np.isfinite(stop) or stop >= entry:
            continue
        tgt = target(i - 1, entry, stop) if target else None
        pos = {"kind": kind, "entry_idx": i, "entry_px": entry, "stop": float(stop), "stop0": float(stop),
               "target": tgt, "exits": [], "pending": None, "info": info(i - 1) if info else {}}
        # the entry bar itself can stop out, reach the target or set up an exit
        if stop_intrabar and l[i] <= stop:
            close(i, min(o[i], stop), "stop")
            pos = None
            continue
        if tgt is not None and h[i] >= tgt:
            close(i, tgt, "target")
            pos = None
            continue
        reason = exit_rule(i, pos)
        if reason and i + 1 < n:
            pos["pending"] = reason
    if pos is not None:
        close(n - 1, c[n - 1], "open_at_end")

    cost = 2.0 * (p.fee_pct + p.slippage_pct) / 100.0
    out = []
    for t in trades:
        risk = t["entry_px"] - t["stop0"]
        r_gross = sum(x["frac"] * (x["px"] - t["entry_px"]) / risk for x in t["exits"])
        out.append({
            "side": "long", "kind": t["kind"], "entry_idx": t["entry_idx"], "exit_idx": t["exits"][-1]["idx"],
            "entry_px": t["entry_px"], "stop_px": t["stop0"], "target_px": t["target"],
            "planned_rr": ((t["target"] - t["entry_px"]) / risk) if t["target"] is not None else None,
            "exits": t["exits"], "r_gross": r_gross, "r_net": r_gross - cost * t["entry_px"] / risk,
            "risk_per_share": risk, "info": t["info"],
        })
    return out


__all__ = ["RiskParams", "sma", "rma", "rolling_max", "rolling_min", "supertrend", "returns_vol", "simulate_long", "atr_fn"]
