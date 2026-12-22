"""Plain maths behind the level tools: swing points, support/resistance clusters, trend lines, Fibonacci, simple
chart patterns, and how price behaved each time it came back to a level. No data access here, so it is easy to test.

A bar is a dict with day (date), open, high, low, close. A "level" is a function i -> price (or None before the
level exists), so flat levels, sloped trend lines, Fibonacci lines and moving averages share one evaluator.
"""
import math
from datetime import date, datetime, timezone
from typing import Callable

FIB_RATIOS = (0.0, 0.236, 0.382, 0.5, 0.618, 0.786, 1.0)
Level = Callable[[int], float | None]


def day_sec(d) -> int:
    """Unix seconds of a bar's day at 00:00 UTC (the chart's daily bar time)."""
    if isinstance(d, datetime):
        d = d.date()
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    return int(datetime(d.year, d.month, d.day, tzinfo=timezone.utc).timestamp())


def atr(bars: list[dict], period: int = 14) -> list[float | None]:
    out: list[float | None] = [None] * len(bars)
    trs = []
    for i, b in enumerate(bars):
        h, lo = b.get("high") or b["close"], b.get("low") or b["close"]
        prev = bars[i - 1]["close"] if i else b["close"]
        trs.append(max(h - lo, abs(h - prev), abs(lo - prev)))
        if i + 1 >= period:
            out[i] = sum(trs[i + 1 - period:i + 1]) / period
    return out


def _hl(b: dict) -> tuple[float, float]:
    return (b.get("high") or b["close"]), (b.get("low") or b["close"])


def swings(bars: list[dict], k: int = 5) -> tuple[list[int], list[int]]:
    """Indexes of swing highs and swing lows: the bar's high (low) is the highest (lowest) of k bars each side."""
    highs, lows = [], []
    for i in range(k, len(bars) - k):
        window = bars[i - k:i + k + 1]
        h, lo = _hl(bars[i])
        if h >= max(_hl(b)[0] for b in window) and (not highs or i - highs[-1] > k):
            highs.append(i)
        if lo <= min(_hl(b)[1] for b in window) and (not lows or i - lows[-1] > k):
            lows.append(i)
    return highs, lows


def cluster_levels(bars: list[dict], band: float, k: int = 5, max_levels: int = 6) -> list[dict]:
    """Horizontal support/resistance: swing highs and lows within `band` of each other are one level.
    Strength = number of swing points, with recent points counting a little more."""
    highs, lows = swings(bars, k)
    pts = sorted([(_hl(bars[i])[0], i) for i in highs] + [(_hl(bars[i])[1], i) for i in lows])
    groups: list[list[tuple[float, int]]] = []
    for price, i in pts:
        if groups and price - groups[-1][0][0] <= band * 2 and abs(price - sum(p for p, _ in groups[-1]) / len(groups[-1])) <= band:
            groups[-1].append((price, i))
        else:
            groups.append([(price, i)])
    n = len(bars)
    out = []
    for g in groups:
        if len(g) < 2:
            continue
        price = sum(p for p, _ in g) / len(g)
        strength = sum(1 + i / max(n, 1) for _, i in g)
        out.append({"price": price, "points": len(g), "strength": strength, "first": min(i for _, i in g),
                    "last": max(i for _, i in g)})
    out.sort(key=lambda r: -r["strength"])
    chosen = []
    for lv in out:
        if all(abs(lv["price"] - c["price"]) > band * 1.5 for c in chosen):
            chosen.append(lv)
        if len(chosen) >= max_levels:
            break
    return sorted(chosen, key=lambda r: -r["price"])


def line_through(bars: list[dict], t1: int, p1: float, t2: int, p2: float, start_at: int | None = None) -> Level:
    """A straight line through two (unix seconds, price) points, valid from `start_at` (seconds, default t1)."""
    secs = [day_sec(b["day"]) for b in bars]
    slope = (p2 - p1) / (t2 - t1) if t2 != t1 else 0.0
    begin = t1 if start_at is None else start_at

    def value(i: int):
        if secs[i] < begin:
            return None
        v = p1 + slope * (secs[i] - t1)
        return v if v > 0 else None
    return value


def flat(price: float, bars: list[dict] | None = None, from_sec: int | None = None) -> Level:
    secs = [day_sec(b["day"]) for b in bars] if bars is not None and from_sec is not None else None
    return lambda i: price if secs is None or secs[i] >= from_sec else None


def series_level(values: list[float | None]) -> Level:
    return lambda i: values[i] if i < len(values) else None


def fib_levels(p_start: float, p_end: float) -> list[tuple[float, float]]:
    """(ratio, price) retracement levels of a move from p_start to p_end: 0% at the end, 100% at the start."""
    return [(r, p_end + (p_start - p_end) * r) for r in FIB_RATIOS]


def evaluate(bars: list[dict], level: Level, band: list[float | None] | float, horizon: int = 10,
             move_atr: float = 1.5, stop_atr: float = 1.0, target_atr: float = 2.0, atrs: list | None = None) -> dict:
    """How price behaved each time it came back to a level.

    A test starts on a bar whose range touches level +/- band after the previous close was outside the band.
    Coming from above it is a support test, from below a resistance test. The test HELD if, within `horizon` bars,
    price moved `move_atr` ATRs away in the bounce direction before any close beyond the band on the other side;
    it BROKE if such a close came first. A simple reaction trade is simulated for every test: long at the level on a
    support test (short on a resistance test), stop `stop_atr` ATR beyond, target `target_atr` ATR, at most 20 bars,
    no costs. Returns counts, hold rate, the trades' win rate and average return, and the test dates."""
    atrs = atrs or atr(bars)
    n = len(bars)
    tests, held, broke = 0, 0, 0
    trades: list[float] = []
    events = []
    i = 1
    while i < n:
        lv, prev_lv = level(i), level(i - 1)
        bw = band[i] if isinstance(band, list) else band
        a = atrs[i] or atrs[-1] or bw
        if lv is None or prev_lv is None or bw is None or a is None:
            i += 1
            continue
        h, lo = _hl(bars[i])
        prev_close = bars[i - 1]["close"]
        touching = lo <= lv + bw and h >= lv - bw
        outside_before = abs(prev_close - prev_lv) > bw
        if not (touching and outside_before):
            i += 1
            continue
        side = "support" if prev_close > prev_lv else "resistance"
        sign = 1 if side == "support" else -1
        tests += 1
        outcome, end = "unclear", min(n - 1, i + horizon)
        for j in range(i, min(n, i + horizon + 1)):
            lvj = level(j)
            if lvj is None:
                break
            hj, lj = _hl(bars[j])
            cj = bars[j]["close"]
            if sign * (cj - lvj) < -bw:
                outcome, end = "broke", j
                break
            if j > i and ((hj - lvj) if sign > 0 else (lvj - lj)) >= move_atr * a:
                outcome, end = "held", j
                break
        held += outcome == "held"
        broke += outcome == "broke"
        # reaction trade from the level
        entry = lv if (bars[i].get("open") is None or sign * (bars[i]["open"] - lv) >= 0) else bars[i]["open"]
        stop, target = entry - sign * stop_atr * a, entry + sign * target_atr * a
        result = None
        for j in range(i, min(n, i + 21)):
            hj, lj = _hl(bars[j])
            hit_stop = (lj <= stop) if sign > 0 else (hj >= stop)
            hit_target = (hj >= target) if sign > 0 else (lj <= target)
            if hit_stop:  # stop first when both happen on one bar (the cautious reading)
                result = sign * (stop - entry) / entry * 100
                break
            if hit_target and j > i:
                result = sign * (target - entry) / entry * 100
                break
        if result is None and i + 1 < n:
            last = bars[min(n - 1, i + 20)]["close"]
            result = sign * (last - entry) / entry * 100
        if result is not None:
            trades.append(result)
        events.append({"day": bars[i]["day"], "side": side, "outcome": outcome, "level": lv})
        # one visit counts once: resume after the outcome, once price is a full ATR away from the level
        i = max(i + 1, end + 1)
        while i < n and level(i) is not None and abs(bars[i]["close"] - level(i)) <= (atrs[i] or a):
            i += 1
    decided = held + broke
    wins = [t for t in trades if t > 0]
    return {"tests": tests, "held": held, "broke": broke,
            "hold_rate": held / decided * 100 if decided else None,
            "trades": len(trades), "win_rate": len(wins) / len(trades) * 100 if trades else None,
            "avg_return": sum(trades) / len(trades) if trades else None,
            "last_test": events[-1]["day"] if events else None, "events": events}


def verdict(stats: dict) -> str:
    rate, decided = stats.get("hold_rate"), stats["held"] + stats["broke"]
    if not stats["tests"]:
        return "Not tested yet"
    if decided < 3:
        return "Too few tests"
    if rate >= 65:
        return "Holding well"
    if rate >= 50:
        return "Mixed"
    return "Weak, often breaks"


def trend_lines(bars: list[dict], band: float, k: int = 5) -> list[dict]:
    """The best rising support line through two swing lows and falling resistance line through two swing highs.
    A candidate may not have a close beyond the band on the wrong side after its first point; the one with the most
    touches wins (ties go to the more recent line)."""
    highs, lows = swings(bars, k)
    secs = [day_sec(b["day"]) for b in bars]
    out = []
    for kind, idx, sign in (("Rising support line", lows, 1), ("Falling resistance line", highs, -1)):
        recent = idx[-8:]
        best = None
        for x in range(len(recent)):
            for y in range(x + 1, len(recent)):
                a, b = recent[x], recent[y]
                pa = _hl(bars[a])[1] if sign > 0 else _hl(bars[a])[0]
                pb = _hl(bars[b])[1] if sign > 0 else _hl(bars[b])[0]
                if (pb <= pa) if sign > 0 else (pb >= pa):
                    continue
                if b - a < k or abs(pb - pa) <= band:
                    continue
                slope = (pb - pa) / (secs[b] - secs[a])
                ok, touches = True, 0
                for i in range(a, len(bars)):
                    v = pa + slope * (secs[i] - secs[a])
                    c = bars[i]["close"]
                    if sign * (c - v) < -band:
                        ok = False
                        break
                    h, lo = _hl(bars[i])
                    near = (lo - v <= band) if sign > 0 else (v - h <= band)
                    if near:
                        touches += 1
                if not ok:
                    continue
                cand = (touches, b, a, pa, pb)
                if best is None or cand[:2] > best[:2]:
                    best = cand
        if best:
            touches, b, a, pa, pb = best
            out.append({"name": kind, "t1": secs[a], "p1": pa, "t2": secs[b], "p2": pb, "touches": touches})
    return out


def major_swing(bars: list[dict]) -> dict | None:
    """The move from the lowest low to the highest high of the window (or back), for an automatic Fibonacci."""
    if len(bars) < 20:
        return None
    hi_i = max(range(len(bars)), key=lambda i: _hl(bars[i])[0])
    lo_i = min(range(len(bars)), key=lambda i: _hl(bars[i])[1])
    if hi_i == lo_i:
        return None
    start, end = (lo_i, hi_i) if lo_i < hi_i else (hi_i, lo_i)
    p_start = _hl(bars[start])[1] if start == lo_i else _hl(bars[start])[0]
    p_end = _hl(bars[end])[0] if end == hi_i else _hl(bars[end])[1]
    return {"start": start, "end": end, "p_start": p_start, "p_end": p_end, "up": p_end > p_start}


def double_patterns(bars: list[dict], band: float, k: int = 5, min_gap: int = 10, min_depth_pct: float = 3.0) -> list[dict]:
    """Double tops and bottoms: two swing highs (lows) within the band, at least `min_gap` bars apart, with a pullback
    of at least `min_depth_pct` between them. Confirmed once a close breaks the pullback extreme (the neckline)."""
    highs, lows = swings(bars, k)
    found = []
    for kind, idx, sign in (("Double top", highs, 1), ("Double bottom", lows, -1)):
        for x in range(len(idx) - 1):
            a, b = idx[x], idx[x + 1]
            pa = _hl(bars[a])[0] if sign > 0 else _hl(bars[a])[1]
            pb = _hl(bars[b])[0] if sign > 0 else _hl(bars[b])[1]
            if b - a < min_gap or abs(pa - pb) > band:
                continue
            middle = bars[a:b + 1]
            if sign > 0 and max(_hl(m)[0] for m in middle) > max(pa, pb) + band:
                continue  # a higher high between the two peaks: not a double top
            if sign < 0 and min(_hl(m)[1] for m in middle) < min(pa, pb) - band:
                continue
            neck = min(_hl(m)[1] for m in middle) if sign > 0 else max(_hl(m)[0] for m in middle)
            depth = abs((pa + pb) / 2 - neck) / ((pa + pb) / 2) * 100
            if depth < min_depth_pct:
                continue
            confirmed_at = None
            for i in range(b + 1, len(bars)):
                if sign * (bars[i]["close"] - neck) < 0:
                    confirmed_at = i
                    break
            found.append({"pattern": kind, "first": a, "second": b, "peak": (pa + pb) / 2, "neckline": neck,
                          "depth_pct": depth, "confirmed": confirmed_at})
    found.sort(key=lambda r: -r["second"])
    return found[:4]


# ---------------------------------------------------------------- volume profile, pivots, channels, breakouts, weekly
def volume_profile(bars: list[dict], bins: int = 40, area: float = 0.7) -> dict | None:
    """Volume by price: each bar's volume is spread evenly over its high-low range. Returns the point of control
    (the busiest price) and the value area (the band around it holding `area` of all volume)."""
    rows = [b for b in bars if b.get("volume")]
    if len(rows) < 20:
        return None
    lo = min(_hl(b)[1] for b in rows)
    hi = max(_hl(b)[0] for b in rows)
    if hi <= lo:
        return None
    step = (hi - lo) / bins
    vol = [0.0] * bins
    for b in rows:
        h, low = _hl(b)
        first, last = int((low - lo) / step), int((h - lo) / step)
        first, last = max(0, min(bins - 1, first)), max(0, min(bins - 1, last))
        share = b["volume"] / (last - first + 1)
        for k in range(first, last + 1):
            vol[k] += share
    poc = max(range(bins), key=lambda k: vol[k])
    total, inside, a, z = sum(vol), vol[poc], poc, poc
    while inside < total * area and (a > 0 or z < bins - 1):
        below = vol[a - 1] if a > 0 else -1
        above = vol[z + 1] if z < bins - 1 else -1
        if above >= below:
            z += 1
            inside += above
        else:
            a -= 1
            inside += below
    mid = lambda k: lo + (k + 0.5) * step  # noqa: E731
    return {"poc": mid(poc), "val": lo + a * step, "vah": lo + (z + 1) * step, "share": inside / total if total else 0}


def monthly_pivots(bars: list[dict]) -> list[dict | None]:
    """Classic floor pivots for every bar, from the previous calendar month's high, low and close:
    P = (H + L + C) / 3, R1 = 2P - L, S1 = 2P - H, R2 = P + (H - L), S2 = P - (H - L)."""
    months: dict[tuple[int, int], dict] = {}
    for b in bars:
        key = (b["day"].year, b["day"].month)
        h, lo = _hl(b)
        m = months.setdefault(key, {"high": h, "low": lo, "close": b["close"]})
        m["high"], m["low"], m["close"] = max(m["high"], h), min(m["low"], lo), b["close"]
    keys = sorted(months)
    prev = {keys[i]: months[keys[i - 1]] for i in range(1, len(keys))}
    out = []
    for b in bars:
        m = prev.get((b["day"].year, b["day"].month))
        if not m:
            out.append(None)
            continue
        p = (m["high"] + m["low"] + m["close"]) / 3
        rng = m["high"] - m["low"]
        out.append({"P": p, "R1": 2 * p - m["low"], "S1": 2 * p - m["high"], "R2": p + rng, "S2": p - rng})
    return out


def regression_channel(bars: list[dict], length: int = 100, width: float = 2.0) -> dict | None:
    """Least-squares line through the last `length` closes, with parallel lines `width` standard deviations away."""
    part = bars[-length:]
    n = len(part)
    if n < 30:
        return None
    xs = list(range(n))
    ys = [b["close"] for b in part]
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    icpt = my - slope * mx
    sd = math.sqrt(sum((y - (icpt + slope * x)) ** 2 for x, y in zip(xs, ys)) / n)
    start = len(bars) - n
    return {"start": start, "slope": slope, "intercept": icpt, "sd": sd, "width": width,
            "mid": lambda i: icpt + slope * (i - start) if i >= start else None,
            "upper": lambda i: icpt + slope * (i - start) + width * sd if i >= start else None,
            "lower": lambda i: icpt + slope * (i - start) - width * sd if i >= start else None}


def breakouts(bars: list[dict], level: Level, band: list[float], min_volume: float = 1.5, look: int = 10) -> list[dict]:
    """Closes through a level (from below or above) on volume at least `min_volume` x its 20-day average.
    For each: the move `look` bars later and whether it failed (closed back through the level within 5 bars)."""
    out = []
    vols = [b.get("volume") or 0 for b in bars]
    for i in range(21, len(bars)):
        lv, prev_lv = level(i), level(i - 1)
        if lv is None or prev_lv is None:
            continue
        avg = sum(vols[i - 20:i]) / 20
        if not avg or vols[i] < min_volume * avg:
            continue
        c, pc = bars[i]["close"], bars[i - 1]["close"]
        if pc <= prev_lv and c > lv + band[i]:
            sign = 1
        elif pc >= prev_lv and c < lv - band[i]:
            sign = -1
        else:
            continue
        later = bars[min(len(bars) - 1, i + look)]["close"]
        failed = any(sign * (bars[j]["close"] - (level(j) or lv)) < 0 for j in range(i + 1, min(len(bars), i + 6)))
        out.append({"index": i, "day": bars[i]["day"], "direction": "up" if sign > 0 else "down", "level": lv,
                    "volume_ratio": vols[i] / avg, "move_pct": (later / c - 1) * 100 * sign if i + 1 < len(bars) else None,
                    "failed": failed, "complete": i + look < len(bars)})
    return out


def weekly_bars(bars: list[dict]) -> list[dict]:
    """Daily bars grouped into ISO weeks (day = the week's last trading day)."""
    weeks: dict[tuple[int, int], dict] = {}
    for b in bars:
        key = tuple(b["day"].isocalendar()[:2])
        h, lo = _hl(b)
        w = weeks.get(key)
        if not w:
            weeks[key] = {"day": b["day"], "open": b.get("open") or b["close"], "high": h, "low": lo, "close": b["close"],
                          "volume": b.get("volume") or 0}
        else:
            w.update(day=b["day"], high=max(w["high"], h), low=min(w["low"], lo), close=b["close"],
                     volume=w["volume"] + (b.get("volume") or 0))
    return [weeks[k] for k in sorted(weeks)]


def weekly_swing_prices(bars: list[dict], k: int = 2) -> list[float]:
    wk = weekly_bars(bars)
    highs, lows = swings(wk, k)
    return [_hl(wk[i])[0] for i in highs] + [_hl(wk[i])[1] for i in lows]


def on_weekly(price: float, swing_prices: list[float], tolerance: float) -> bool:
    return any(abs(price - s) <= tolerance for s in swing_prices)
