"""P2 THT Volume Profile Levels (lesson 02). Long only: "we are only looking to buy under very strict criteria" (02 @0:58).

Profile: trailing 150 bars, 35 rows, 70% value area (THT Volume Pro defaults, read from the settings dialog).
Rows are classified against the median row volume:
    thick  = at least `thick_mult` x median   -> support / resistance blocks, price consolidates or reverses there
    thin   = at most `thin_mult` x median     -> "air pockets" price crosses quickly ("hot knife through butter")
A block is a run of adjacent thick rows. The POC (highest-volume row) is always the centre of attention.

Setup A, bounce (02 @5:21-6:15, 11:06-12:47): price above the POC block pulls back to the POC. Buy at the POC, stop on a
close below the block, target the bottom of the next thick block above, provided an air pocket separates them.
Setup B, breakout (02 @6:37-7:30): price closes above a thick block into thin volume. Buy the next open, stop on a close
back below the block, target the bottom of the next thick block above the air pocket.

All decisions at bar i use the profile through bar i-1. Stops are close-based (exit at the next open), as in the lesson
("stop loss at price closing below 160"), so a gap through the stop costs more than 1R and is counted that way.
Volume-based: requires real volume. Check `volume_ok` before using the result.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

from .indicators import atr as atr_fn, bxtrender, profile_table, volume_profile
from .p1 import size_and_stats


@dataclass
class P2Params:
    # profile (THT Volume Pro defaults)
    bars_back: int = 150
    rows: int = 35
    value_area: float = 0.70
    thick_mult: float = 2.0
    thin_mult: float = 0.5
    gap_rows: int = 2                  # rows of air needed between the entry block and the next thick block
    # setups
    setups: str = "both"               # bounce | breakout | both
    entry: str = "poc"                 # poc | block_top (bounce entry level)
    require_bx: str = "off"            # off | rising: B-Xtrender short histogram rising on the last closed bar
    stop_buffer_atr: float = 2.0       # stop = block edge - this many ATR(14); tested 0.25-2.0 (tight stops lose)
    min_rr: float = 2.0
    max_hold_bars: int = 0             # 0 = no time stop
    max_zero_volume_pct: float = 10.0  # volume features are switched off above this share of zero-volume bars
    # b-xtrender
    bx_short_l1: int = 5
    bx_short_l2: int = 20
    bx_short_l3: int = 5
    bx_long_l1: int = 20
    bx_long_l2: int = 5
    # risk
    initial_capital: float = 5000.0
    risk_pct: float = 2.0
    fee_pct: float = 0.05
    slippage_pct: float = 0.05

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def zero_volume_pct(volume: np.ndarray) -> float:
    values = np.asarray(volume, dtype=float)
    return float((~np.isfinite(values) | (values <= 0)).mean() * 100.0) if len(values) else 100.0


def classify(vols: np.ndarray, p: P2Params) -> Dict[str, Any]:
    vols = np.asarray(vols, dtype=float)
    positive = vols[np.isfinite(vols) & (vols > 0)]
    # Empty bins are thin, never simultaneously thick because the median is zero.
    med = float(np.median(positive)) if len(positive) else 0.0
    thick = np.isfinite(vols) & (vols > 0) & (vols >= p.thick_mult * med)
    thin = np.isfinite(vols) & (vols <= p.thin_mult * med) & ~thick
    blocks: List[Tuple[int, int]] = []
    r = 0
    n = len(vols)
    while r < n:
        if thick[r]:
            r0 = r
            while r + 1 < n and thick[r + 1]:
                r += 1
            blocks.append((r0, r))
        r += 1
    return {"median": med, "thick": thick, "thin": thin, "blocks": blocks, "poc_row": int(np.argmax(vols))}


def air_pocket_target(cls: Dict[str, Any], start_row: int, lo: float, row_h: float, gap_rows: int) -> Optional[float]:
    """Scans upward from `start_row`. Returns the bottom edge of the first thick row reached after at least `gap_rows`
    consecutive thin rows; None when a thick row comes first (no air pocket) or the pocket never ends in a block.
    A pocket that runs to the top of the profile targets the top of the profile range."""
    thick, thin = cls["thick"], cls["thin"]
    n = len(thick)
    run = 0
    for r in range(start_row, n):
        if thick[r]:
            return (lo + r * row_h) if run >= gap_rows else None
        run = run + 1 if thin[r] else 0
    return (lo + n * row_h) if run >= gap_rows else None


def _block_of(cls: Dict[str, Any], row: int) -> Tuple[int, int]:
    for b0, b1 in cls["blocks"]:
        if b0 <= row <= b1:
            return b0, b1
    return row, row


def run_p2(df: pd.DataFrame, interval: str = "1d", params: Optional[P2Params] = None,
           cache: Optional[Dict[Any, Any]] = None) -> Dict[str, Any]:
    p = params or P2Params()
    o, h, l, c, v = (df[k].values.astype(float) for k in ("Open", "High", "Low", "Close", "Volume"))
    n = len(c)
    zv = zero_volume_pct(v)
    # Eligibility is evaluated at each decision using that decision's trailing window.
    # Later missing volume must not erase trades that were valid in an earlier prefix.
    eligible = np.zeros(n, dtype=bool)
    for i in range(p.bars_back, n):
        eligible[i] = zero_volume_pct(v[i - p.bars_back:i]) <= p.max_zero_volume_pct
    volume_ok = bool(eligible.any())
    base = {"params": p.to_dict(), "zero_volume_pct": zv, "volume_ok": volume_ok}
    if not volume_ok or n < p.bars_back + 20:
        reason = (f"{zv:.0f}% of bars have no volume data" if not volume_ok else f"needs at least {p.bars_back + 20} bars")
        return {**base, "trades": [], "stats": size_and_stats([], df, p), "disabled_reason": reason, "latest": None}
    store = cache if cache is not None else {}
    pt_key = ("pt", p.bars_back, p.rows, p.value_area)
    if pt_key not in store:
        store[pt_key] = profile_table(h, l, v, p.bars_back, p.rows, p.value_area)
    if "atr" not in store:
        store["atr"] = atr_fn(h, l, c, 14)
    bx_key = ("bx", p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
    if bx_key not in store:
        store[bx_key] = bxtrender(c, p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
    tab, atr, bx = store[pt_key], store["atr"], store[bx_key]
    cost_pct = 2.0 * (p.fee_pct + p.slippage_pct) / 100.0
    do_bounce, do_break = p.setups in ("bounce", "both"), p.setups in ("breakout", "both")

    trades: List[Dict[str, Any]] = []
    pos: Optional[Dict[str, Any]] = None

    def open_pos(kind, i, px, stop, target, rr, info):
        return {"side": "long", "kind": kind, "entry_idx": i, "entry_px": px, "stop": stop, "target": target, "planned_rr": rr,
                "risk0": px - stop, "exits": [], "pending_exit": None, "info": info}

    def close_pos(pos_, i, px, reason):
        pos_["exits"].append({"idx": i, "px": px, "frac": 1.0, "reason": reason})
        trades.append(pos_)

    for i in range(p.bars_back + 1, n):
        if pos is not None:
            if pos["pending_exit"]:
                close_pos(pos, i, o[i], pos["pending_exit"])
                pos = None
            elif h[i] >= pos["target"]:
                close_pos(pos, i, max(pos["target"], o[i]) if o[i] >= pos["target"] else pos["target"], "target")
                pos = None
            else:
                if c[i] < pos["stop"] and i + 1 < n:
                    pos["pending_exit"] = "stop"
                elif p.max_hold_bars and i - pos["entry_idx"] >= p.max_hold_bars and i + 1 < n:
                    pos["pending_exit"] = "time"
            if pos is not None or (trades and trades[-1]["exits"][-1]["idx"] == i):
                continue  # one position at a time; no re-entry on the exit bar
        j = i - 1
        if not eligible[i]:
            continue
        lo_, hi_ = tab["lo"][j], tab["hi"][j]
        if not np.isfinite(lo_) or hi_ <= lo_:
            continue
        vols = tab["vols"][j]
        row_h = (hi_ - lo_) / p.rows
        cls = classify(vols, p)
        a14 = atr[j] if np.isfinite(atr[j]) else 0.0
        bx_ok = p.require_bx == "off" or (np.isfinite(bx["short"][j]) and np.isfinite(bx["short"][j - 1]) and bx["short"][j] > bx["short"][j - 1])
        # ---- A: bounce at the POC ----
        if do_bounce and bx_ok:
            b0, b1 = _block_of(cls, cls["poc_row"])
            blo, bhi = lo_ + b0 * row_h, lo_ + (b1 + 1) * row_h
            poc_mid = lo_ + (cls["poc_row"] + 0.5) * row_h
            entry = poc_mid if p.entry == "poc" else bhi
            if c[j] > bhi and l[i] <= entry and o[i] >= entry:
                stop = blo - p.stop_buffer_atr * a14
                tgt = air_pocket_target(cls, b1 + 1, lo_, row_h, p.gap_rows)
                if tgt is not None and entry > stop and tgt > entry:
                    rr = (tgt - entry) / (entry - stop)
                    if rr >= p.min_rr:
                        pos = open_pos("bounce", i, entry, stop, tgt, rr, {"poc": poc_mid, "block": [blo, bhi]})
                        if (o[i] == entry and h[i] >= tgt) or c[i] >= tgt:
                            close_pos(pos, i, tgt, "target")
                            pos = None
                        elif c[i] < stop and i + 1 < n:
                            pos["pending_exit"] = "stop"
                        continue
        # ---- B: close above a thick block into thin volume ----
        if do_break and bx_ok and i >= 2:
            for b0, b1 in cls["blocks"]:
                top = lo_ + (b1 + 1) * row_h
                if c[j] > top >= c[j - 1] and o[i] > top - row_h:
                    tgt = air_pocket_target(cls, b1 + 1, lo_, row_h, p.gap_rows)
                    stop = top - p.stop_buffer_atr * a14
                    entry = o[i]
                    if tgt is not None and entry > stop and tgt > entry:
                        rr = (tgt - entry) / (entry - stop)
                        if rr >= p.min_rr:
                            pos = open_pos("breakout", i, entry, stop, tgt, rr, {"block": [lo_ + b0 * row_h, top]})
                            # Entry is at the open, so the target order is active for this entire bar.
                            if h[i] >= tgt:
                                close_pos(pos, i, tgt, "target")
                                pos = None
                            elif c[i] < stop and i + 1 < n:
                                pos["pending_exit"] = "stop"
                            break
            if pos is not None:
                continue
    if pos is not None:
        close_pos(pos, n - 1, c[n - 1], "open_at_end")

    out_trades = []
    for t in trades:
        risk = t["risk0"]
        r_gross = sum(x["frac"] * (x["px"] - t["entry_px"]) / risk for x in t["exits"])
        exit_notional = sum(x["frac"] * abs(x["px"]) for x in t["exits"])
        cost_r = (cost_pct / 2.0) * (abs(t["entry_px"]) + exit_notional) / risk
        r_net = r_gross - cost_r
        out_trades.append({
            "side": "long", "kind": t["kind"], "entry_idx": t["entry_idx"], "exit_idx": t["exits"][-1]["idx"],
            "decision_idx": t["entry_idx"] - 1, "status": "open" if t["exits"][-1]["reason"] == "open_at_end" else "closed",
            "entry_px": t["entry_px"], "stop_px": t["stop"], "target_px": t["target"], "planned_rr": t["planned_rr"],
            "exits": t["exits"], "r_gross": r_gross, "r_net": r_net, "cost_r": cost_r, "risk_per_share": risk, "info": t["info"],
        })
    stats = size_and_stats(out_trades, df, p)
    latest_ok = zero_volume_pct(v[-p.bars_back:]) <= p.max_zero_volume_pct
    return {**base, "trades": out_trades, "stats": stats, "disabled_reason": None,
            "latest_volume_ok": latest_ok, "latest": latest_profile(h, l, v, p) if latest_ok else None}


def latest_profile(h: np.ndarray, l: np.ndarray, v: np.ndarray, p: P2Params) -> Optional[Dict[str, Any]]:
    """The profile as it looks at the last bar, for drawing: rows, POC, value area, blocks and air pockets."""
    if len(h) < p.bars_back:
        return None
    prof = volume_profile(h[-p.bars_back:], l[-p.bars_back:], v[-p.bars_back:], p.rows, p.value_area)
    if not prof:
        return None
    cls = classify(prof["volumes"], p)
    e = prof["edges"]
    return {
        "edges": [float(x) for x in e], "volumes": [float(x) for x in prof["volumes"]], "poc": prof["poc"],
        "vah": prof["vah"], "val": prof["val"],
        "blocks": [{"low": float(e[b0]), "high": float(e[b1 + 1]), "rows": [b0, b1]} for b0, b1 in cls["blocks"]],
        "thick": [bool(x) for x in cls["thick"]], "thin": [bool(x) for x in cls["thin"]],
    }
