"""Market structure (lessons 14, 07, 05, 09): swing pivots, unswept highs/lows, trend, legs and break of structure.

Causal: a swing pivot at bar j is only known at bar j + right, and the state after bar i only uses bars 0..i.
Pivot rule is the same as frontend/src/lib/indicators/batchDrawing.js (strict left, >= right, first bar of a plateau).

Model (lesson 05 @3:05, lesson 09 @4:22):
  * A regime is "bearish" or "bullish". A bearish regime has a LEG: anchor high H (the start of the fib) down to the
    lowest low L reached so far. A bullish regime is the mirror image.
  * A new low grows the leg. If a confirmed swing high formed in the bounce and the bounce retraced at least
    `reanchor_frac` of the leg, the next leg starts from that swing high; smaller pauses stay inside the same leg.
  * Structure breaks - the regime flips - when price closes beyond the START of the current leg (H for a bearish leg).
  * The first regime is set by the first close beyond the most recent confirmed swing high / low.
All arrays of a regime period are in "short space" (a bullish period is stored mirrored: prices negated, high/low swapped).
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import numpy as np

from .indicators import pivot_flags


def pivots(high: np.ndarray, low: np.ndarray, left: int, right: int) -> Dict[str, List[Dict[str, Any]]]:
    ph = np.flatnonzero(pivot_flags(high, left, right, "high"))
    pl = np.flatnonzero(pivot_flags(low, left, right, "low"))
    return {
        "highs": [{"idx": int(j), "price": float(high[j]), "conf": int(j + right)} for j in ph],
        "lows": [{"idx": int(j), "price": float(low[j]), "conf": int(j + right)} for j in pl],
    }


def unswept(piv: List[Dict[str, Any]], series: np.ndarray, kind: str) -> List[Dict[str, Any]]:
    """Lesson 14: only keep highs/lows that price has not traded through since (wick based)."""
    out = []
    for p in piv:
        after = series[p["idx"] + 1:]
        taken = bool(len(after) and (after.max() > p["price"] if kind == "high" else after.min() < p["price"]))
        out.append({**p, "swept": taken})
    return out


def trend_series(n: int, piv: Dict[str, List[Dict[str, Any]]]) -> np.ndarray:
    """+1 uptrend (HH and HL), -1 downtrend (LH and LL), 0 compression/unknown, from confirmed pivots only (lesson 14)."""
    out = np.zeros(n, dtype=np.int8)
    hs, ls = piv["highs"], piv["lows"]
    ih = il = 0
    for i in range(n):
        while ih < len(hs) and hs[ih]["conf"] <= i:
            ih += 1
        while il < len(ls) and ls[il]["conf"] <= i:
            il += 1
        if ih >= 2 and il >= 2:
            hh = hs[ih - 1]["price"] > hs[ih - 2]["price"]
            hl = ls[il - 1]["price"] > ls[il - 2]["price"]
            lh = hs[ih - 1]["price"] < hs[ih - 2]["price"]
            ll = ls[il - 1]["price"] < ls[il - 2]["price"]
            out[i] = 1 if (hh and hl) else -1 if (lh and ll) else 0
    return out


def _leg_period(o, h, l, c, s: int, a0: int, piv_high_flags: np.ndarray, right: int, bos_mode: str,
                reanchor_frac: float, anchor_mode: str = "extreme") -> Dict[str, Any]:
    """Runs one regime in short space from its first bar s. Returns the per-bar leg state and the flip bar (or None).

    Leg = anchor high H (start of the fib) to the lowest low L so far. A new low grows the leg. If a confirmed swing high
    formed during the bounce AND the bounce retraced at least `reanchor_frac` of the leg, the next leg starts from that
    swing high (lesson 09 @4:43: "most recent high to most recent low"); smaller pauses stay inside the same leg.
    The regime flips (break of structure) when price closes beyond the most recent confirmed swing high - the "equal high"
    of lesson 05 @0:41 - or beyond H, the start of the fib (lesson 05 @3:05), whichever comes first.
    """
    n = len(c)
    a = int(a0)
    H = float(h[a])
    lidx = a + int(np.argmin(l[a:s + 1]))
    L = float(l[lidx])
    A, HH, LI, LL = [], [], [], []
    end: Optional[int] = None
    flip_level = None
    wick = bos_mode == "wick"
    ref = None  # most recent confirmed swing high (short space)
    for j in range(s - right, -1, -1):
        if piv_high_flags[j]:
            ref = float(h[j])
            break
    for i in range(s, n):
        if i > s:
            lvl = H if ref is None else min(H, ref)
            if (h[i] > lvl) if wick else (c[i] > lvl):
                end, flip_level = i, lvl
                break
            if l[i] < L:
                cand = [j for j in range(lidx + 1, i) if piv_high_flags[j] and j + right <= i]
                if cand:
                    bi = cand[-1] if anchor_mode == "recent" else max(cand, key=lambda j: h[j])
                    if h[bi] < H and (h[bi] - L) >= reanchor_frac * (H - L):
                        a, H = int(bi), float(h[bi])
                lidx, L = i, float(l[i])
        A.append(a)
        HH.append(H)
        LI.append(lidx)
        LL.append(L)
        if i - right >= 0 and piv_high_flags[i - right]:
            ref = float(h[i - right])
    return {"start": s, "end": end, "flip_level": flip_level, "a": np.array(A), "H": np.array(HH), "lidx": np.array(LI), "L": np.array(LL)}

def run_structure(open_: np.ndarray, high: np.ndarray, low: np.ndarray, close: np.ndarray, left: int = 5, right: int = 5,
                  bos_mode: str = "close", anchor_mode: str = "extreme", max_leg_bars: int = 250,
                  reanchor_frac: float = 0.382) -> Dict[str, Any]:
    n = len(close)
    piv = pivots(high, low, left, right)
    flags_hi = pivot_flags(high, left, right, "high")
    flags_lo_m = pivot_flags(-low, left, right, "high")  # swing lows are highs of the mirrored series
    conf_h = {p["conf"]: p for p in piv["highs"]}
    conf_l = {p["conf"]: p for p in piv["lows"]}
    wick = bos_mode == "wick"

    # --- first regime: first close beyond the most recent confirmed swing high / low ---
    ref_h = ref_l = None
    first = None
    for i in range(n):
        up = ref_h is not None and ((high[i] > ref_h["price"]) if wick else (close[i] > ref_h["price"]))
        dn = ref_l is not None and ((low[i] < ref_l["price"]) if wick else (close[i] < ref_l["price"]))
        if up and dn:
            up, dn = close[i] >= open_[i], close[i] < open_[i]
        if up or dn:
            first = (i, -1 if dn else 1, ref_l if dn else ref_h)
            break
        if i in conf_h:
            ref_h = conf_h[i]
        if i in conf_l:
            ref_l = conf_l[i]

    periods: List[Dict[str, Any]] = []
    events: List[Dict[str, Any]] = []
    if first is not None:
        s, d, level = first
        start = max(0, s - max_leg_bars)
        a0 = start + int(np.argmax(high[start:s + 1])) if d == -1 else start + int(np.argmin(low[start:s + 1]))
        if anchor_mode == "recent":
            candidates = [p for p in piv["highs" if d == -1 else "lows"] if p["conf"] <= s and p["idx"] >= start]
            if candidates:
                a0 = candidates[-1]["idx"]
        while True:
            if d == -1:
                per = _leg_period(open_, high, low, close, s, a0, flags_hi, right, bos_mode, reanchor_frac, anchor_mode)
            else:
                per = _leg_period(-open_, -low, -high, -close, s, a0, flags_lo_m, right, bos_mode, reanchor_frac, anchor_mode)
            per["dir"] = d
            periods.append(per)
            events.append({"idx": s, "dir": d, "level": float(level["price"]) if isinstance(level, dict) else float(level),
                           "anchor_idx": int(a0), "end_idx": per["end"]})
            if per["end"] is None:
                break
            # flip: the new leg starts at the extreme of the old one (the regime's lowest low / highest high)
            s_new = per["end"]
            a0 = int(per["lidx"][-1])
            level = float(per["flip_level"]) * (1 if d == -1 else -1)
            s, d = s_new, -d
    return {
        "pivots": piv, "periods": periods, "events": events, "trend": trend_series(n, piv),
        "unswept_highs": [p for p in unswept(piv["highs"], high, "high") if not p["swept"]],
        "unswept_lows": [p for p in unswept(piv["lows"], low, "low") if not p["swept"]],
    }
