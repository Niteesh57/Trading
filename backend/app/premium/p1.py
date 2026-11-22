"""P1 THT Smart Money Zone: orchestration (data frame in, zones / trades / stats out)."""
from __future__ import annotations

from dataclasses import replace
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from .indicators import atr as atr_fn, bxtrender
from .smz import SmzParams, level_price, simulate_side, streak_block
from .structure import run_structure


def _local_dates(index: pd.DatetimeIndex) -> np.ndarray:
    idx = index.tz_localize(None) if index.tz is not None else index
    return idx.values.astype("datetime64[ns]")


def htf_map_and_hist(df: pd.DataFrame, interval: str, p: SmzParams) -> Dict[str, Any]:
    """Weekly B-Xtrender short histogram on COMPLETED weeks, mapped to every base bar (index -1 = none yet)."""
    if interval in ("1wk", "5d"):
        bx = bxtrender(df["Close"].values.astype(float), p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
        mapping = np.arange(len(df)) - 1  # the previous weekly bar is the last completed one
        return {"hist": bx["short"], "map": mapping}
    wk = df.resample("W-FRI").agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"}).dropna(subset=["Close"])
    bx = bxtrender(wk["Close"].values.astype(float), p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
    wk_end = _local_dates(wk.index).astype("datetime64[D]")
    base_day = _local_dates(df.index).astype("datetime64[D]")
    mapping = np.searchsorted(wk_end, base_day, side="left") - 1  # weeks that ended strictly before this day
    return {"hist": bx["short"], "map": mapping}


def block_array(htf: Dict[str, Any], weeks: int, side: str, n: int) -> Optional[np.ndarray]:
    if weeks <= 0:
        return None
    blocked_htf = streak_block(htf["hist"], weeks, side)
    m = htf["map"]
    out = np.zeros(n, dtype=bool)
    ok = m >= 0
    out[ok] = blocked_htf[m[ok]]
    return out


def run_p1(df: pd.DataFrame, interval: str = "1d", params: Optional[SmzParams] = None,
           cache: Optional[Dict[Any, Any]] = None, entry_check=None) -> Dict[str, Any]:
    """`cache` (optional dict, one per data frame) lets parameter sweeps reuse the expensive structure/indicator work."""
    p = params or SmzParams()
    o, h, l, c = (df[k].values.astype(float) for k in ("Open", "High", "Low", "Close"))
    n = len(c)
    bx_key = ("bx", p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
    st_key = ("st", p.pivot_left, p.pivot_right, p.bos_mode, p.anchor_mode, p.max_leg_bars, p.reanchor_frac)
    htf_key = ("htf", interval) + bx_key[1:]
    store = cache if cache is not None else {}
    if bx_key not in store:
        store[bx_key] = bxtrender(c, p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
    if "atr" not in store:
        store["atr"] = atr_fn(h, l, c, 14)
    if st_key not in store:
        store[st_key] = run_structure(o, h, l, c, p.pivot_left, p.pivot_right, p.bos_mode, p.anchor_mode, p.max_leg_bars, p.reanchor_frac)
    bx, atr, st = store[bx_key], store["atr"], store[st_key]
    events = st["events"]
    htf = None
    if p.counter_pressure_weeks > 0:
        if htf_key not in store:
            store[htf_key] = htf_map_and_hist(df, interval, p)
        htf = store[htf_key]

    zones: List[Dict[str, Any]] = []
    trades: List[Dict[str, Any]] = []
    for side, d in (("short", -1), ("long", 1)):
        if p.direction not in ("both", side):
            continue
        pers = [per for per in st["periods"] if per["dir"] == d]
        block = block_array(htf, p.counter_pressure_weeks, side, n) if htf else None
        res = simulate_side(side, o, h, l, c, bx["short"], bx["signal"], atr, pers, p, block, entry_check)
        zones += res["zones"]
        trades += res["trades"]

    # one position at a time, in time order
    trades.sort(key=lambda t: t["entry_idx"])
    kept: List[Dict[str, Any]] = []
    last_exit = -1
    for t in trades:
        if t["entry_idx"] > last_exit:
            kept.append(t)
            last_exit = t["exit_idx"]
    skipped = len(trades) - len(kept)
    stats = size_and_stats(kept, df, p)
    kept_ids = {t["zone_id"] for t in kept}
    for z in zones:
        if z.get("entry_idx") is not None and z["id"] not in kept_ids:
            z.update({"entry_idx": None, "outcome": None, "state": "skipped_overlap"})
        z["levels"] = {k: level_price(z["low_price"], z["anchor_price"], r) if z["side"] == "short" else
                       z["anchor_price"] - r * (z["anchor_price"] - z["low_price"])
                       for k, r in (("target", 0.0), ("gp_618", p.gp_low), ("gp_786", p.gp_high), ("ote", p.ote), ("bos", 1.0))}
    return {"params": p.to_dict(), "events": events, "zones": zones, "trades": kept, "stats": stats,
            "overlapping_trades_dropped": skipped, "trend": st["trend"], "pivots": st["pivots"],
            "unswept_highs": st["unswept_highs"], "unswept_lows": st["unswept_lows"], "bx": bx, "atr": atr}


def size_and_stats(trades: List[Dict[str, Any]], df: pd.DataFrame, p: SmzParams) -> Dict[str, Any]:
    eq = p.initial_capital
    peak, max_dd = eq, 0.0
    wins = losses = 0
    gross_win = gross_loss = 0.0
    held = 0
    executed = []
    for t in trades:
        if eq <= 0:
            break  # no new position can be financed after account depletion
        risk_amt = eq * p.risk_pct / 100.0
        shares = min(risk_amt / t["risk_per_share"], eq / t["entry_px"])  # no leverage
        pnl = shares * t["risk_per_share"] * t["r_net"]
        t.update({"shares": shares, "pnl": pnl, "equity_after": eq + pnl, "pnl_pct": pnl / eq * 100.0 if eq else 0.0})
        eq += pnl
        peak = max(peak, eq)
        max_dd = max(max_dd, (peak - eq) / peak * 100.0 if peak else 0.0)
        if t.get("status") != "open":
            if pnl > 0:
                wins += 1
                gross_win += pnl
            elif pnl < 0:
                losses += 1
                gross_loss += -pnl
        held += t["exit_idx"] - t["entry_idx"] + 1
        executed.append(t)
    trades[:] = executed
    closed = [t for t in trades if t.get("status") != "open"]
    n = len(closed)
    c = df["Close"].values.astype(float)
    r = np.array([t["r_net"] for t in closed]) if n else np.array([])
    return {
        "trades": n, "win_rate": wins / n * 100.0 if n else None, "avg_r": float(r.mean()) if n else None,
        "median_r": float(np.median(r)) if n else None, "total_r": float(r.sum()) if n else 0.0,
        "profit_factor": (gross_win / gross_loss) if gross_loss > 0 else None,
        "final_equity": eq, "return_pct": (eq / p.initial_capital - 1.0) * 100.0, "max_drawdown_pct": max_dd,
        "open_trades": len(trades) - n, "equity_basis": "Realized exits plus terminal liquidation estimate",
        "drawdown_basis": "closed_and_terminal_mark",
        "exposure_pct": held / len(df) * 100.0 if len(df) else 0.0,
        "avg_planned_rr": float(np.mean([t["planned_rr"] for t in closed])) if n else None,
        "buy_hold_pct": (c[-1] / c[0] - 1.0) * 100.0 if len(c) > 1 else None, "bars": len(df),
    }
