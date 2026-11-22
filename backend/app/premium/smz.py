"""P1 THT Smart Money Zone: legs, zones, entries and exits (lessons 14, 05, 09, 12, 11).

Everything runs in "short space". A long setup is the mirror image of a short one, so the long side runs on negated
series (high' = -low, low' = -high, close' = -close) and prices are converted back at the end. One implementation,
tested once, serves both directions.

Fib geometry (measured on the lesson-05 frame): the price at retracement r of a short leg is  low + r * (high - low).
Entering at 0.786 with the stop at the swing high gives 0.786 / 0.214 = 3.7 : 1, the figure quoted in lesson 12.

Causality: at bar i the leg and the decisions use bars < i; bar i is then used to update the leg. Within one bar the
stop is assumed to trade before the target (conservative).
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional

import numpy as np

from .indicators import pivot_flags

MIN_ZONE_BARS = 3  # an unentered zone replaced sooner than this is noise and is not kept


@dataclass
class SmzParams:
    # structure
    pivot_left: int = 5
    pivot_right: int = 5
    bos_mode: str = "close"            # close | wick
    anchor_mode: str = "extreme"       # extreme | recent
    max_leg_bars: int = 250
    min_leg_atr: float = 2.0           # ignore legs smaller than this many ATR(14)
    reanchor_frac: float = 0.382       # bounce (fraction of the leg) needed to start the next leg from a lower high
    # fib template (fractions of the leg, measured from the target end)
    gp_low: float = 0.618
    gp_high: float = 0.786
    ote: float = 0.826
    entry_level: float = 0.786         # near edge of the smart money zone
    # entry
    direction: str = "both"            # long | short | both
    fill_mode: str = "touch"           # touch | close_next_open
    min_rr: float = 3.0
    # stop / exits
    stop_mode: str = "bos"             # bos | smz_close
    stop_buffer_pct: float = 0.0
    t1_fraction: float = 0.5
    t2_rule: str = "bx_higher_low"     # bx_higher_low | bx_turn | bx_rise | none
    after_t1_stop: str = "original"    # original | breakeven
    bx_pivot: int = 2
    # filters
    counter_pressure_weeks: int = 0    # lesson 09 filter, 0 = off; requires new validation after engine changes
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


def level_price(low: float, high: float, r: float) -> float:
    return low + r * (high - low)


def streak_block(htf_hist: np.ndarray, weeks: int, side: str) -> np.ndarray:
    """Per higher-timeframe bar: True when the last `weeks` bars (including this one) all show pressure against the trade.

    A short is blocked by `weeks` positive (bullish accumulation) bars in a row; a long by `weeks` negative bars.
    """
    n = len(htf_hist)
    out = np.zeros(n, dtype=bool)
    if weeks <= 0:
        return out
    against = (htf_hist > 0) if side == "short" else (htf_hist < 0)
    run = 0
    for k in range(n):
        run = run + 1 if (np.isfinite(htf_hist[k]) and against[k]) else 0
        out[k] = run >= weeks
    return out


def simulate_side(side: str, o: np.ndarray, h: np.ndarray, l: np.ndarray, c: np.ndarray, bx_short: np.ndarray,
                  bx_signal: np.ndarray, atr: np.ndarray, periods: List[Dict[str, Any]], p: SmzParams,
                  block: Optional[np.ndarray] = None, entry_check=None) -> Dict[str, Any]:
    """Zones and trades for one direction. Inputs are in ORIGINAL prices; `periods` come from structure.run_structure
    (regimes of this direction, with the per-bar leg state in short space). Output prices are in original space."""
    n = len(c)
    if side == "long":  # mirror into short space (same mirroring as structure.run_structure)
        o, h, l, c = -o, -l, -h, -c
        bx_short, bx_signal = -bx_short, -bx_signal
        conv = lambda x: -x
    else:
        conv = lambda x: x
    piv_low = pivot_flags(bx_short, p.bx_pivot, p.bx_pivot, "low")
    zones: List[Dict[str, Any]] = []
    trades: List[Dict[str, Any]] = []
    cost_pct = 2.0 * (p.fee_pct + p.slippage_pct) / 100.0

    for per in periods:
        s = per["start"]
        e_end = per["end"] if per["end"] is not None else n
        zone: Optional[Dict[str, Any]] = None
        key = None
        used = False
        pend: Optional[Dict[str, Any]] = None
        pos: Optional[Dict[str, Any]] = None
        last_bx_low = None

        def end_zone(state: str, idx: int):
            nonlocal zone
            if zone is None:
                return
            zone["end_idx"] = int(idx)
            if zone["entry_idx"] is None:
                if state == "replaced" and idx - zone["start_idx"] < MIN_ZONE_BARS:
                    zones.remove(zone)
                else:
                    zone["state"] = state
            zone = None

        def manage_position(i: int, allow_target: bool = True):
            """Opening fills precede intrabar extremes; unknown intrabar order is stop-first."""
            nonlocal pos, used, last_bx_low
            if pos is None:
                return

            def close_remaining(px, reason):
                pos["exits"].append({"idx": i, "px": px, "frac": pos["remaining"], "reason": reason})
                pos["remaining"], pos["closed"] = 0.0, True

            def take_target(px):
                if p.t1_fraction > 0:
                    pos["exits"].append({"idx": i, "px": px, "frac": p.t1_fraction, "reason": "t1"})
                pos["remaining"] -= p.t1_fraction
                pos["t1_done"] = True
                if p.after_t1_stop == "breakeven":
                    pos["stop"] = min(pos["stop"], pos["entry_px"])
                pos["closed"] = pos["remaining"] <= 1e-9

            if pos.get("pending_exit"):
                close_remaining(o[i], pos["pending_exit"])
            elif o[i] >= pos["stop"]:
                close_remaining(o[i], "stop")
            else:
                # A target crossed by the opening gap occurs before later high/low extremes.
                if allow_target and pos["entry_idx"] < i and not pos["t1_done"] and o[i] <= pos["t1"]:
                    take_target(o[i])
                if not pos["closed"] and h[i] >= pos["stop"]:
                    close_remaining(pos["stop"], "stop")
                elif not pos["closed"] and allow_target and not pos["t1_done"] and l[i] <= pos["t1"]:
                    take_target(pos["t1"])
                    # OHLC does not establish whether the return to breakeven came before T1.
                    # Choose the adverse admissible order rather than silently granting a free runner.
                    if not pos["closed"] and p.after_t1_stop == "breakeven" and h[i] >= pos["stop"]:
                        close_remaining(pos["stop"], "stop_breakeven_ambiguous")

            if not pos["closed"]:
                if p.stop_mode == "smz_close" and c[i] > pos["smz_top"]:
                    pos["pending_exit"] = "stop_smz_close"
                elif pos["t1_done"] and p.t2_rule != "none":
                    fire = False
                    if p.t2_rule == "bx_higher_low":
                        j = i - p.bx_pivot
                        if j > pos["entry_idx"] and piv_low[j] and bx_short[j] < 0:
                            fire = last_bx_low is not None and bx_short[j] > last_bx_low
                            last_bx_low = bx_short[j]
                    elif p.t2_rule == "bx_turn" and i >= 2:
                        fire = bool(np.isfinite(bx_signal[i]) and bx_signal[i] < 0 and bx_signal[i] > bx_signal[i - 1] and bx_signal[i - 1] < bx_signal[i - 2])
                    elif p.t2_rule == "bx_rise" and i >= 1:
                        fire = bool(np.isfinite(bx_short[i]) and bx_short[i] < 0 and bx_short[i] > bx_short[i - 1])
                    if fire:
                        pos["pending_exit"] = "t2"
            if pos["closed"]:
                trades.append(pos)
                pos["zone"]["outcome"] = "stopped" if pos["exits"][-1]["reason"].startswith("stop") else "target"
                pos, used, last_bx_low = None, True, None

        # The flip bar is not known until its close. Existing orders still execute on it.
        for i in range(s + 1, min(e_end + 1, n)):
            k = i - 1 - s  # leg state after bar i-1
            a, H, lidx, L = int(per["a"][k]), float(per["H"][k]), int(per["lidx"][k]), float(per["L"][k])
            # ---- zone bookkeeping: a new (anchor, low) pair is a new fib ----
            if key != (a, lidx):
                if zone is not None:
                    end_zone("replaced", i - 1)
                key, used = (a, lidx), False
                kk = atr[i - 1]
                if np.isfinite(kk) and kk > 0 and H > L and (H - L) >= p.min_leg_atr * kk:
                    zone = {"id": f"{side}-{s}-{len(zones)}", "side": side, "bos_idx": int(s), "anchor_idx": a,
                            "anchor_price": conv(H), "low_idx": lidx, "low_price": conv(L), "start_idx": i, "end_idx": None,
                            "available_idx": i,
                            "state": "armed", "entry_idx": None, "outcome": None}
                    zones.append(zone)
            # ---- manage an open position with bar i ----
            if pos is not None:
                manage_position(i)
                if pos is None:
                    continue  # no same-bar re-entry after an exit
            # ---- pending "close inside the zone" entry fills at this open ----
            if pend is not None and pos is None:
                risk = pend["stop"] - o[i]
                if risk > 0 and (o[i] - pend["L"]) / risk >= p.min_rr:
                    pos = _open(pend, i, o[i])
                    pend["zone"]["entry_idx"], pend["zone"]["state"] = int(i), "entered"
                    manage_position(i)
                    pend = None
                    continue
                pend = None
            # ---- look for an entry using the leg known before bar i ----
            if pos is None and pend is None and zone is not None and not used and i > lidx:
                entry_px = level_price(L, H, p.entry_level)
                stop_px = H + abs(H) * p.stop_buffer_pct / 100.0
                rr = (entry_px - L) / (stop_px - entry_px) if stop_px > entry_px else 0.0
                ok = rr >= p.min_rr and not (block is not None and block[i])
                if ok and entry_check is not None:
                    # entry_check(bar, side, zone_low, zone_high, target) works in ORIGINAL prices
                    zl, zh = sorted((conv(entry_px), conv(level_price(L, H, p.ote))))
                    ok = bool(entry_check(i, side, zl, zh, conv(L)))
                setup = {"side": side, "H": H, "L": L, "entry": entry_px, "stop": stop_px, "smz_top": level_price(L, H, p.ote),
                         "anchor_idx": a, "low_idx": lidx, "bos_idx": s, "zone": zone, "decision_idx": i}
                if ok and p.fill_mode == "touch" and h[i] >= entry_px and o[i] < stop_px:
                    pos = _open(setup, i, max(entry_px, o[i]))
                    zone["entry_idx"], zone["state"] = int(i), "entered"
                    # A touched limit may fill after the bar's target extreme. Credit T1 only when
                    # entry occurred at the open or the closing price proves a subsequent target cross.
                    manage_position(i, allow_target=o[i] >= entry_px or c[i] <= L)
                elif ok and p.fill_mode == "close_next_open" and entry_px <= c[i] <= setup["smz_top"] and i + 1 < n:
                    pend = setup

        if pos is not None:  # regime ended or data ended with the position still open
            has_next_open = e_end + 1 < n
            j = e_end + 1 if has_next_open else n - 1
            pos["exits"].append({"idx": j, "px": o[j] if has_next_open else c[j], "frac": pos["remaining"],
                                 "reason": "regime_end" if has_next_open else "open_at_end"})
            pos["remaining"], pos["closed"] = 0.0, True
            trades.append(pos)
            pos["zone"]["outcome"] = "regime_end" if has_next_open else "open"
        if zone is not None:
            if e_end < n:
                if zone["entry_idx"] is None:
                    end_zone("invalidated", e_end)
                else:
                    zone["end_idx"] = e_end
            else:
                zone["end_idx"] = n - 1  # still active at the right edge
    return {"zones": zones, "trades": [_finalize(t, conv, cost_pct) for t in trades]}


def _open(setup: Dict[str, Any], i: int, fill_px: float) -> Dict[str, Any]:
    return {"side": setup["side"], "entry_idx": int(i), "entry_px": float(fill_px), "stop": float(setup["stop"]),
            "initial_stop": float(setup["stop"]), "decision_idx": setup.get("decision_idx", i),
            "t1": float(setup["L"]), "smz_top": float(setup["smz_top"]), "H": float(setup["H"]), "L": float(setup["L"]),
            "anchor_idx": int(setup["anchor_idx"]), "low_idx": int(setup["low_idx"]), "bos_idx": int(setup["bos_idx"]),
            "zone": setup["zone"], "risk0": float(setup["stop"]) - float(fill_px), "exits": [], "remaining": 1.0, "t1_done": False, "closed": False}


def _finalize(t: Dict[str, Any], conv, cost_pct: float) -> Dict[str, Any]:
    """Back to original prices, with R multiples (R = initial risk per share)."""
    risk = t["risk0"]  # initial risk per share (the stop may have moved to breakeven)
    gross = sum(x["frac"] * (t["entry_px"] - x["px"]) / risk for x in t["exits"])
    exit_notional = sum(x["frac"] * abs(x["px"]) for x in t["exits"])
    cost_r = (cost_pct / 2.0) * (abs(t["entry_px"]) + exit_notional) / risk
    return {
        "side": t["side"], "zone_id": t["zone"]["id"] if t["zone"] else None,
        "entry_idx": t["entry_idx"], "exit_idx": t["exits"][-1]["idx"], "decision_idx": t["decision_idx"],
        "status": "open" if t["exits"][-1]["reason"] == "open_at_end" else "closed",
        "entry_px": conv(t["entry_px"]), "stop_px": conv(t["initial_stop"]), "active_stop_px": conv(t["stop"]), "t1_px": conv(t["t1"]),
        "anchor_price": conv(t["H"]), "low_price": conv(t["L"]), "anchor_idx": t["anchor_idx"], "low_idx": t["low_idx"],
        "bos_idx": t["bos_idx"], "planned_rr": (t["entry_px"] - t["L"]) / risk if risk > 0 else None,
        "exits": [{"idx": x["idx"], "px": conv(x["px"]), "frac": x["frac"], "reason": x["reason"]} for x in t["exits"]],
        "r_gross": gross, "r_net": gross - cost_r, "cost_r": cost_r, "risk_per_share": risk,
    }
