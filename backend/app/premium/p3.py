"""P3 THT Confluence (lesson 02 checklist @13:15-14:17, lessons 09 and 11).

P1's smart money zone setups, scored by how many of the lesson's confirmations line up:
  volume_block  the zone touches a thick volume block of the HIGHER timeframe profile      (02 @13:19, @13:29)
  poc           the zone contains that profile's point of control                           (02 @13:19)
  air           the path from the zone to the target crosses thin volume                    (02 @13:24)
  bx            the B-Xtrender histogram moves in the trade's favour on the last closed bar (02 @13:34)
Score = how many are true (0-4). `min_score` turns the score into a filter; 0 keeps every P1 trade and only tags it.

Higher timeframe: weekly for daily charts, the chart's own series for weekly charts, daily for hourly charts. Only
COMPLETED higher-timeframe bars are used.

The default is tag-only. Historical calibration notes used an older execution engine and are not evidence for
the corrected implementation. All filters require fresh chronological validation before performance claims.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from .indicators import bxtrender, profile_table
from .p1 import _local_dates, run_p1
from .p2 import classify, zero_volume_pct
from .smz import SmzParams

FLAGS = ("volume_block", "poc", "air", "bx")


@dataclass
class P3Params(SmzParams):
    htf_bars_back: int = 150
    rows: int = 35
    value_area: float = 0.70
    thick_mult: float = 2.0
    thin_mult: float = 0.5
    air_rows: int = 2
    min_score: int = 0                 # 0 = tag only; 1-4 = only trades with at least this many confirmations
    require: tuple = field(default_factory=tuple)  # confirmations that must ALL hold, e.g. ("air",). Empty = tag only
    max_zero_volume_pct: float = 10.0


def htf_frame(df: pd.DataFrame, interval: str):
    """Higher-timeframe OHLCV and, for every base bar, the index of the last COMPLETED higher-timeframe bar (-1 = none)."""
    if interval in ("1wk", "5d"):
        return df, np.arange(len(df)) - 1
    rule = "W-FRI" if interval in ("1d", "1D") else "D"
    agg = {"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"}
    htf = df.resample(rule).agg(agg).dropna(subset=["Close"])
    ends = _local_dates(htf.index).astype("datetime64[D]")
    days = _local_dates(df.index).astype("datetime64[D]")
    return htf, np.searchsorted(ends, days, side="left") - 1


def run_p3(df: pd.DataFrame, interval: str = "1d", params: Optional[P3Params] = None,
           cache: Optional[Dict[Any, Any]] = None) -> Dict[str, Any]:
    p = params or P3Params()
    store = cache if cache is not None else {}
    zv = zero_volume_pct(df["Volume"].values.astype(float))
    key = ("htf", interval, p.htf_bars_back, p.rows, p.value_area)
    if key not in store:
        htf, mapping = htf_frame(df, interval)
        tab = profile_table(htf["High"].values.astype(float), htf["Low"].values.astype(float),
                            htf["Volume"].values.astype(float), p.htf_bars_back, p.rows, p.value_area)
        good_volume = np.zeros(len(htf), dtype=bool)
        volumes = htf["Volume"].values.astype(float)
        for k in range(p.htf_bars_back - 1, len(htf)):
            good_volume[k] = zero_volume_pct(volumes[k - p.htf_bars_back + 1:k + 1]) <= p.max_zero_volume_pct
        store[key] = (mapping, tab, good_volume)
    mapping, tab, good_volume = store[key]
    ready = np.array([k >= 0 and good_volume[k] and np.isfinite(tab["lo"][k]) for k in mapping])
    if not ready.any():
        return {"params": p.to_dict(), "volume_ok": False, "zero_volume_pct": zv, "trades": [], "zones": [], "stats": None,
                "disabled_reason": f"Needs {p.htf_bars_back} completed higher-timeframe bars with usable volume.", "confluence": None}
    bx_key = ("bx", p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
    if bx_key not in store:
        store[bx_key] = bxtrender(df["Close"].values.astype(float), p.bx_short_l1, p.bx_short_l2, p.bx_short_l3, p.bx_long_l1, p.bx_long_l2)
    bx_hist = store[bx_key]["short"]
    rows = p.rows
    flags: Dict[Any, Dict[str, bool]] = {}

    def check(i: int, side: str, zl: float, zh: float, target: float) -> bool:
        f = {k: False for k in FLAGS}
        k = int(mapping[i])
        if not ready[i] or i < 2:
            flags[(side, i)] = f
            return False
        if k >= 0 and np.isfinite(tab["lo"][k]):
            lo, hi = float(tab["lo"][k]), float(tab["hi"][k])
            if not (zh < lo or zl > hi):
                row_h = (hi - lo) / rows
                cls = classify(tab["vols"][k], p)
                r0 = int(np.clip((zl - lo) // row_h, 0, rows - 1))
                r1 = int(np.clip((zh - lo) // row_h, 0, rows - 1))
                f["volume_block"] = bool(cls["thick"][r0:r1 + 1].any())
                poc = lo + (cls["poc_row"] + 0.5) * row_h
                f["poc"] = bool(zl <= poc <= zh)
                rt = int(np.clip((target - lo) // row_h, 0, rows - 1))
                path = cls["thin"][r1 + 1:rt + 1] if side == "long" else cls["thin"][rt:r0]
                run = longest = 0
                for thin in path:
                    run = run + 1 if thin else 0
                    longest = max(longest, run)
                f["air"] = longest >= p.air_rows
        a, b = bx_hist[i - 1], bx_hist[i - 2]
        if np.isfinite(a) and np.isfinite(b):
            f["bx"] = bool(a > b) if side == "long" else bool(a < b)
        flags[(side, i)] = f
        return sum(f.values()) >= p.min_score and all(f[k] for k in p.require)

    res = run_p1(df, interval, p, store, entry_check=check)
    # tag every trade with the confirmations that held on the bar it was decided
    for t in res["trades"]:
        f = flags.get((t["side"], t.get("decision_idx", t["entry_idx"]))) or {k: False for k in FLAGS}
        t["confluence"] = {**f, "score": int(sum(f.values()))}
    res["volume_ok"], res["zero_volume_pct"], res["disabled_reason"] = True, zv, None
    res["latest_volume_ok"] = bool(ready[-1])
    res["confluence"] = confluence_breakdown(res["trades"])
    return res


def confluence_breakdown(trades: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Trade count, win rate and average R by score and by each confirmation (true vs false)."""
    def agg(ts):
        ts = [t for t in ts if t.get("status") != "open"]
        r = np.array([t["r_net"] for t in ts], dtype=float)
        return {"trades": len(ts), "win_rate": float((r > 0).mean() * 100) if len(r) else None,
                "avg_r": float(r.mean()) if len(r) else None}
    by_score = {str(s): agg([t for t in trades if t["confluence"]["score"] == s]) for s in range(5)}
    by_flag = {k: {"with": agg([t for t in trades if t["confluence"][k]]), "without": agg([t for t in trades if not t["confluence"][k]])}
               for k in FLAGS}
    return {"by_score": by_score, "by_flag": by_flag}
