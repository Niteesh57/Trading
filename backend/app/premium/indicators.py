"""Indicators used by the premium strategies. Pure numpy; every value at bar i only uses bars 0..i.

Explicit warm-up convention: EMA/RMA are seeded with the SMA of the first `n` finite values.
This convention is part of this engine; platform EMA initialization can differ.
"""
from __future__ import annotations

from typing import Dict, Optional

import numpy as np


def _smooth(x: np.ndarray, n: int, alpha: float) -> np.ndarray:
    """Seeded exponential smoothing. Leading NaNs are skipped; the seed is the mean of the first n finite values."""
    if isinstance(n, bool) or int(n) != n or n < 1:
        raise ValueError("Smoothing length must be a positive integer.")
    n = int(n)
    x = np.asarray(x, dtype=float)
    out = np.full(len(x), np.nan)
    finite = np.flatnonzero(np.isfinite(x))
    if len(finite) < n:
        return out
    seed_at = finite[n - 1]
    out[seed_at] = x[finite[:n]].mean()
    for k in range(seed_at + 1, len(x)):
        v = x[k]
        out[k] = out[k - 1] if not np.isfinite(v) else alpha * v + (1.0 - alpha) * out[k - 1]
    return out


def ema(x: np.ndarray, n: int) -> np.ndarray:
    return _smooth(x, n, 2.0 / (n + 1) if n > 0 else 0.0)


def rma(x: np.ndarray, n: int) -> np.ndarray:
    return _smooth(x, n, 1.0 / n if n else 0.0)


def rsi(x: np.ndarray, n: int) -> np.ndarray:
    x = np.asarray(x, dtype=float)
    ch = np.full(len(x), np.nan)
    ch[1:] = np.diff(x)
    gain = np.where(np.isfinite(ch), np.maximum(ch, 0.0), np.nan)
    loss = np.where(np.isfinite(ch), np.maximum(-ch, 0.0), np.nan)
    ag, al = rma(gain, n), rma(loss, n)
    out = np.full(len(x), np.nan)
    ok = np.isfinite(ag) & np.isfinite(al)
    with np.errstate(divide="ignore", invalid="ignore"):
        rs = ag / al
        val = 100.0 - 100.0 / (1.0 + rs)
    val = np.where((al == 0) & (ag == 0), 50.0,
                   np.where(al == 0, 100.0, np.where(ag == 0, 0.0, val)))
    out[ok] = val[ok]
    return out


def atr(high: np.ndarray, low: np.ndarray, close: np.ndarray, n: int = 14) -> np.ndarray:
    """Wilder ATR (TradingView ta.atr)."""
    high, low, close = (np.asarray(v, dtype=float) for v in (high, low, close))
    if not len(close):
        return np.array([], dtype=float)
    prev = np.concatenate(([np.nan], close[:-1]))
    tr = np.maximum.reduce([high - low, np.abs(high - prev), np.abs(low - prev)])
    tr[0] = high[0] - low[0]
    return rma(tr, n)


def bxtrender(close: np.ndarray, short_l1: int = 5, short_l2: int = 20, short_l3: int = 5,
              long_l1: int = 20, long_l2: int = 5, t3_len: int = 5, t3_b: float = 0.7) -> Dict[str, np.ndarray]:
    """B-Xtrender (@Puppytherapy, after Bharat Jhunjhunwala, IFTA Journal 2019). THT settings by default (5/20/5/20/5).

    short  = RSI(EMA(close, L1) - EMA(close, L2), L3) - 50      histogram
    long   = RSI(EMA(close, longL1), longL2) - 50               trend histogram
    signal = T3 of `short` (six chained EMAs, volume factor b)
    """
    close = np.asarray(close, dtype=float)
    short = rsi(ema(close, short_l1) - ema(close, short_l2), short_l3) - 50.0
    long_ = rsi(ema(close, long_l1), long_l2) - 50.0
    e = short
    chain = []
    for _ in range(6):
        e = ema(e, t3_len)
        chain.append(e)
    e3, e4, e5, e6 = chain[2], chain[3], chain[4], chain[5]
    b = t3_b
    c1 = -b ** 3
    c2 = 3 * b ** 2 + 3 * b ** 3
    c3 = -6 * b ** 2 - 3 * b - 3 * b ** 3
    c4 = 1 + 3 * b + b ** 3 + 3 * b ** 2
    signal = c1 * e6 + c2 * e5 + c3 * e4 + c4 * e3
    prev1, prev2 = np.full(len(signal), np.nan), np.full(len(signal), np.nan)
    prev1[1:], prev2[2:] = signal[:-1], signal[:-2]
    with np.errstate(invalid="ignore"):
        turn_up = (signal > prev1) & (prev1 < prev2)
        turn_down = (signal < prev1) & (prev1 > prev2)
    return {"short": short, "long": long_, "signal": signal, "turn_up": turn_up, "turn_down": turn_down}


def pivot_flags(values: np.ndarray, left: int, right: int, kind: str) -> np.ndarray:
    """Confirmed pivots on any series. Returns bool array flagged at the pivot bar j (known at bar j + right).

    high: strictly above the `left` bars before it and >= the `right` bars after it (first bar of a plateau wins).
    low: mirror image.
    """
    if kind not in ("high", "low") or left < 1 or right < 1:
        raise ValueError("Pivot kind must be high/low and windows must be positive.")
    v = np.asarray(values, dtype=float)
    n = len(v)
    out = np.zeros(n, dtype=bool)
    for j in range(left, n - right):
        if not np.isfinite(v[j]):
            continue
        lw, rw = v[j - left:j], v[j + 1:j + right + 1]
        if kind == "high":
            out[j] = bool(v[j] > lw.max() and v[j] >= rw.max())
        else:
            out[j] = bool(v[j] < lw.min() and v[j] <= rw.min())
    return out


def volume_profile(high: np.ndarray, low: np.ndarray, volume: np.ndarray, rows: int = 35,
                   value_area: float = 0.70) -> Optional[Dict[str, object]]:
    """Volume-by-price histogram over the given bars.

    The range [min low, max high] is split into `rows` equal rows. Each bar's volume is spread over the rows its
    high-low range covers, in proportion to the overlap. POC = row with the most volume; the value area grows out
    from the POC, adding the larger neighbour first, until `value_area` of the total volume is covered.
    """
    high = np.asarray(high, dtype=float)
    low = np.asarray(low, dtype=float)
    volume = np.asarray(volume, dtype=float)
    if rows < 1 or not 0 < value_area <= 1:
        raise ValueError("Profile rows must be positive and value area must be in (0, 1].")
    if len(high) != len(low) or len(low) != len(volume):
        raise ValueError("Profile arrays must have equal lengths.")
    if len(high) == 0:
        return None
    if not (np.isfinite(high).all() and np.isfinite(low).all() and np.isfinite(volume).all()) or (high < low).any() or (volume < 0).any():
        return None
    lo, hi = float(np.nanmin(low)), float(np.nanmax(high))
    if not np.isfinite(lo) or not np.isfinite(hi) or hi <= lo:
        return None
    edges = np.linspace(lo, hi, rows + 1)
    row_lo, row_hi = edges[:-1][None, :], edges[1:][None, :]
    b_lo, b_hi = low[:, None], high[:, None]
    overlap = np.clip(np.minimum(b_hi, row_hi) - np.maximum(b_lo, row_lo), 0.0, None)
    span = np.maximum(high - low, 1e-12)[:, None]
    flat = (high - low) <= 1e-12
    share = overlap / span
    if flat.any():  # zero-range bars: whole volume goes to the row containing the price
        idx = np.clip(np.searchsorted(edges, low[flat], side="right") - 1, 0, rows - 1)
        share[flat] = 0.0
        share[np.flatnonzero(flat), idx] = 1.0
    vols = (share * volume[:, None]).sum(axis=0)
    total = float(vols.sum())
    if total <= 0:
        return None
    poc = int(np.argmax(vols))
    covered, a, b = vols[poc], poc, poc
    while covered < value_area * total and (a > 0 or b < rows - 1):
        up = vols[b + 1] if b < rows - 1 else -1.0
        dn = vols[a - 1] if a > 0 else -1.0
        if up >= dn:
            b += 1
            covered += vols[b]
        else:
            a -= 1
            covered += vols[a]
    mids = (edges[:-1] + edges[1:]) / 2.0
    return {
        "edges": edges, "volumes": vols, "mids": mids, "poc_row": poc, "poc": float(mids[poc]),
        "vah": float(edges[b + 1]), "val": float(edges[a]), "total": total,
    }


def rolling_poc(high: np.ndarray, low: np.ndarray, volume: np.ndarray, bars: int = 150, rows: int = 35,
                value_area: float = 0.70) -> Dict[str, np.ndarray]:
    """POC / VAH / VAL of the trailing `bars`-bar profile at every bar (needs a full window)."""
    n = len(high)
    poc, vah, val = (np.full(n, np.nan) for _ in range(3))
    for i in range(bars - 1, n):
        sl = slice(i - bars + 1, i + 1)
        p = volume_profile(high[sl], low[sl], volume[sl], rows, value_area)
        if p:
            poc[i], vah[i], val[i] = p["poc"], p["vah"], p["val"]
    return {"poc": poc, "vah": vah, "val": val}


def profile_table(high: np.ndarray, low: np.ndarray, volume: np.ndarray, bars: int = 150, rows: int = 35,
                  value_area: float = 0.70) -> Dict[str, np.ndarray]:
    """Trailing-window volume profile at every bar: per-bar price range (lo, hi) and the row volumes (n x rows).

    Row i covers [lo + k*h, lo + (k+1)*h) with h = (hi - lo) / rows. Rows before a full window are NaN.
    """
    n = len(high)
    lo = np.full(n, np.nan)
    hi = np.full(n, np.nan)
    vols = np.full((n, rows), np.nan)
    for i in range(bars - 1, n):
        sl = slice(i - bars + 1, i + 1)
        p = volume_profile(high[sl], low[sl], volume[sl], rows, value_area)
        if p:
            lo[i], hi[i], vols[i] = p["edges"][0], p["edges"][-1], p["volumes"]
    return {"lo": lo, "hi": hi, "vols": vols}
