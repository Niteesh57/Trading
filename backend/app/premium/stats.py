"""'Know the win ratio': honest historical statistics for one strategy on one symbol.

The numbers describe what WOULD have happened on past data with the strategy's rules; they are not a forecast.
A low win rate can still be profitable when winners are larger than losers, so the report always shows the win rate
together with the payoff ratio and the break-even win rate that payoff implies.
"""
from __future__ import annotations

import math
from typing import Any, Dict, List, Optional

import numpy as np


def wilson_interval(wins: int, n: int, z: float = 1.96) -> Optional[List[float]]:
    """95% Wilson score interval for a win rate, in percent."""
    if n <= 0:
        return None
    p = wins / n
    denom = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denom
    return [max(0.0, centre - half) * 100.0, min(1.0, centre + half) * 100.0]


def reliability(n: int) -> str:
    if n < 10:
        return "insufficient"
    if n < 30:
        return "low"
    if n < 100:
        return "moderate"
    return "good"


def _block(rs: np.ndarray) -> Dict[str, Any]:
    n = len(rs)
    if n == 0:
        return {"trades": 0}
    wins = rs[rs > 0]
    losses = rs[rs < 0]
    flats = rs[rs == 0]
    avg_win = float(wins.mean()) if len(wins) else 0.0
    avg_loss = float(-losses.mean()) if len(losses) else 0.0
    payoff = (avg_win / avg_loss) if avg_loss > 0 else None
    # Win rate uses all closed trades; zero-return trades contribute neither gains nor losses.
    breakeven = ((len(wins) + len(losses)) / n / (1.0 + payoff) * 100.0) if payoff is not None else None
    gross_win, gross_loss = float(wins.sum()), float(-losses.sum())
    win_rate = len(wins) / n * 100.0
    se = float(rs.std(ddof=1) / math.sqrt(n)) if n > 1 else None
    return {
        "trades": n, "wins": int(len(wins)), "losses": int(len(losses)), "breakevens": int(len(flats)), "win_rate": win_rate,
        "win_rate_ci95": wilson_interval(len(wins), n),
        "avg_win_r": avg_win, "avg_loss_r": avg_loss, "payoff_ratio": payoff, "breakeven_win_rate": breakeven,
        "edge_pts": (win_rate - breakeven) if breakeven is not None else None,
        "expectancy_r": float(rs.mean()), "expectancy_ci95": [float(rs.mean() - 1.96 * se), float(rs.mean() + 1.96 * se)] if se is not None else None,
        "median_r": float(np.median(rs)), "profit_factor": (gross_win / gross_loss) if gross_loss > 0 else None,
        "total_r": float(rs.sum()), "best_r": float(rs.max()), "worst_r": float(rs.min()),
        "reliability": reliability(n),
    }


def verdict(overall: Dict[str, Any], oos: Dict[str, Any]) -> Dict[str, str]:
    n = overall.get("trades", 0)
    if n < 10:
        return {"level": "insufficient", "text": f"Only {n} trade(s) in the history. Too few to judge this strategy on this symbol."}
    ci = overall.get("expectancy_ci95")
    pos_all = overall["expectancy_r"] > 0
    pos_oos = oos.get("trades", 0) >= 5 and oos["expectancy_r"] > 0
    if pos_all and ci and ci[0] > 0 and pos_oos:
        return {"level": "favourable", "text": "Positive historical expectancy after modeled costs in both periods. Independent validation is still required."}
    if pos_all and pos_oos:
        return {"level": "mixed", "text": "Positive expectancy in the full history and in the recent third, but the 95% range includes zero."}
    if pos_all and oos.get("trades", 0) < 5:
        return {"level": "insufficient", "text": "Positive full-history average, but fewer than five closed recent trades. Recent performance cannot be assessed."}
    if pos_all and not pos_oos:
        return {"level": "weakening", "text": "Positive over the full history but not in the most recent part. The edge may have faded."}
    return {"level": "unfavourable", "text": "Non-positive historical expectancy after modeled costs on this symbol."}


def win_ratio_report(trades: List[Dict[str, Any]], n_bars: int, times: Optional[List[str]] = None, split: float = 0.7,
                     buy_hold_pct: Optional[float] = None) -> Dict[str, Any]:
    """`trades`: dicts with r_net, entry_idx, exit_idx and optionally side. `times[i]` is the ISO time of bar i."""
    if not 0 < split < 1:
        raise ValueError("Historical split must be between 0 and 1.")
    open_count = sum(t.get("status") == "open" or any(x.get("reason") == "open_at_end" for x in t.get("exits", [])) for t in trades)
    trades = [t for t in trades if t.get("status") != "open" and not any(x.get("reason") == "open_at_end" for x in t.get("exits", []))]
    rs = np.array([t["r_net"] for t in trades], dtype=float)
    cut = int(n_bars * split)
    # Purge positions whose outcomes depend on prices across the chronological boundary.
    ins = np.array([t["r_net"] for t in trades if t["exit_idx"] < cut], dtype=float)
    oos = np.array([t["r_net"] for t in trades if t["entry_idx"] >= cut], dtype=float)
    overall = _block(rs)
    recent = _block(oos)
    by_side = {}
    for side in sorted({t.get("side") for t in trades if t.get("side")}):
        by_side[side] = _block(np.array([t["r_net"] for t in trades if t.get("side") == side], dtype=float))
    holds = [t["exit_idx"] - t["entry_idx"] + 1 for t in trades]
    out = {
        "overall": overall, "in_sample": _block(ins), "recent": recent, "by_side": by_side,
        "open_trades_excluded": open_count,
        "split": {"bar": cut, "fraction": split, "crossing_trades_purged": sum(t["entry_idx"] < cut <= t["exit_idx"] for t in trades),
                  "independent_validation": False, "label": "Descriptive chronological split"},
        "avg_hold_bars": float(np.mean(holds)) if holds else None,
        "history": {"bars": n_bars, "from": times[0] if times else None, "to": times[-1] if times else None,
                    "recent_from": times[cut] if times and cut < len(times) else None},
        "buy_hold_pct": buy_hold_pct,
        "verdict": verdict(overall, recent),
        "notes": [
            "Closed historical trades after modeled fees and slippage. Open positions marked at the final close are excluded.",
            "R = initial planned entry-to-stop risk. Win rate alone does not measure profitability.",
            "The earlier/recent split is descriptive, not independent out-of-sample validation: parameters may have been selected using this history.",
            "Intervals use normal/Wilson approximations and assume independent observations; clustered or overlapping market regimes can make them too narrow.",
            "Borrow fees, funding, taxes, market impact and actual broker fills are not modeled.",
        ],
    }
    if overall.get("reliability") in ("insufficient", "low"):
        out["notes"].append(f"Small sample ({overall.get('trades', 0)} trades): treat the percentages as rough.")
    return out
