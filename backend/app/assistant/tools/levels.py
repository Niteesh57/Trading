"""Level tools for one stock: test the user's own chart drawings and the levels the app finds itself (support and
resistance, trend lines, Fibonacci, double tops/bottoms), and read how price behaves around its moving averages.

Results carry a `chart` (candles + drawings) so the chat card can draw the levels, highlight one, and add them to
the user's full-screen chart.
"""
import hashlib
from datetime import date, timedelta
from typing import Literal

from pydantic import Field

from . import indicators, prices
from . import levelmath as lm
from .base import Column, Table, ToolError, ToolInput, ToolResult, current_user, now_iso, register
from .live import Symbol

Period = Literal["6mo", "1y", "2y", "5y"]
DAYS = {"6mo": 183, "1y": 366, "2y": 731, "5y": 1827}
COLORS = {"support": "#16a34a", "resistance": "#dc2626", "trend": "#2563eb", "fib": "#9333ea", "pattern": "#d97706",
          "profile": "#0891b2", "pivot": "#64748b", "channel": "#0d9488"}
Method = Literal["levels", "trend_lines", "fibonacci", "patterns", "volume_profile", "pivots", "channel", "breakouts"]
ALL_METHODS = ["levels", "trend_lines", "fibonacci", "patterns", "volume_profile", "pivots", "channel", "breakouts"]
FLAT_KINDS = ("level", "zone", "profile", "fib", "pivot")
CAVEAT = ("A test HELD when price moved 1.5 ATR away from the level within 10 bars before closing through it. "
          "Reaction trades: entry at the level, stop 1 ATR beyond, target 2 ATR, up to 20 bars, no costs or slippage. "
          "Past behaviour at a level does not guarantee it holds next time.")


# ---------------------------------------------------------------- accessors (replaced in tests)
def _bars(symbol: str, period: Period) -> tuple[list[dict], str]:
    need = {"6mo": 100, "1y": 220, "2y": 460, "5y": 1150}[period]
    fetch = {"6mo": "1y", "1y": "1y", "2y": "2y", "5y": "5y"}[period]
    found, source, _ = prices.get_bars([symbol], need, fetch)
    if symbol not in found:  # a young listing: take what there is
        found, source, _ = prices.get_bars([symbol], 40, fetch)
    bars = found.get(symbol) or []
    cutoff = date.today() - timedelta(days=DAYS[period])
    bars = [b for b in bars if b["day"] >= cutoff and b.get("close")]
    return bars, source


def _user_drawings(symbol: str) -> list[dict]:
    try:
        user = current_user()
    except ToolError:
        return []
    from ...repositories import drawing_repository
    return drawing_repository.get_drawings(str(user["id"]), symbol).get("drawings", [])


# ---------------------------------------------------------------- helpers
def _r(v, n=2):
    return round(v, n) if isinstance(v, (int, float)) else None


def _id(symbol: str, *parts) -> str:
    return "ai-" + hashlib.sha1(("|".join(map(str, (symbol,) + parts))).encode()).hexdigest()[:10]


def _candles(bars: list[dict]) -> list[dict]:
    return [{"time": lm.day_sec(b["day"]), "open": _r(b.get("open") or b["close"], 4), "high": _r(b.get("high") or b["close"], 4),
             "low": _r(b.get("low") or b["close"], 4), "close": _r(b["close"], 4)} for b in bars]


def _load(symbol: str, period: Period) -> tuple[list[dict], str, list[float | None], float]:
    bars, source = _bars(symbol, period)
    if len(bars) < 40:
        raise ToolError(f"Not enough daily history for {symbol} to study levels (need about 40 bars).", 404)
    atrs = lm.atr(bars)
    known = sorted(a for a in atrs if a)
    median_atr = known[len(known) // 2] if known else bars[-1]["close"] * 0.02
    atrs = [a or median_atr for a in atrs]
    return bars, source, atrs, median_atr


def _row(level_id, name, source, price, last, stats, kind):
    role = "support" if price <= last else "resistance"
    return {"level": name, "source": source, "price": _r(price), "role": role.capitalize(),
            "distance_pct": _r((price / last - 1) * 100), "tests": stats["tests"], "held": stats["held"], "broke": stats["broke"],
            "hold_rate": _r(stats["hold_rate"], 1), "last_test": str(stats["last_test"]) if stats["last_test"] else None,
            "trades": stats["trades"], "win_rate": _r(stats["win_rate"], 1), "avg_trade_pct": _r(stats["avg_return"]),
            "verdict": lm.verdict(stats), "drawing_id": level_id, "kind": kind}


LEVEL_COLUMNS = [Column(key="level", label="Level"), Column(key="source", label="From"), Column(key="price", label="Price now", unit="USD"),
                 Column(key="role", label="Role"), Column(key="distance_pct", label="Distance", unit="%"),
                 Column(key="tests", label="Tests"), Column(key="held", label="Held"), Column(key="broke", label="Broke"),
                 Column(key="hold_rate", label="Hold rate", unit="%"), Column(key="last_test", label="Last test"),
                 Column(key="win_rate", label="Trade win rate", unit="%"), Column(key="avg_trade_pct", label="Avg trade", unit="%"),
                 Column(key="weekly", label="On weekly chart"), Column(key="verdict", label="Verdict")]


# ---------------------------------------------------------------- level_analysis
class LevelInput(ToolInput):
    symbol: Symbol
    period: Period = "1y"
    use_my_drawings: bool = Field(default=True, description="Test the lines, levels, zones and Fibonacci the user drew on this stock's chart")
    find_levels: bool = Field(default=True, description="Also find support/resistance, trend lines, an automatic Fibonacci and double tops/bottoms")
    max_levels: int = Field(default=6, ge=1, le=12, description="Most automatic horizontal levels to return")
    include: list[Method] = Field(default_factory=lambda: list(ALL_METHODS), min_length=1,
                                  description="What to find: levels (swing support/resistance), trend_lines, fibonacci, patterns "
                                              "(double tops/bottoms), volume_profile (point of control and value area), pivots "
                                              "(monthly floor pivots), channel (regression channel), breakouts (closes through "
                                              "levels on high volume). Default: all")


@register("level_analysis", "Support, resistance and chart levels",
          "For ONE stock: find support and resistance levels, trend lines, a Fibonacci retracement of the main swing, "
          "double tops/bottoms, volume profile levels (point of control, value area high/low), monthly pivot points (P, R1, "
          "R2, S1, S2), a regression price channel and breakouts confirmed by volume, from daily history; and/or test the "
          "levels, trend lines, zones and Fibonacci the user drew on their chart. For every level: how many times price came "
          "back to it, how often it held or broke, the last test, a simple bounce-trade test, and whether the weekly chart "
          "shows the same level. Use for 'is my level working', 'find support and resistance for NVDA', 'draw levels', "
          "'where should I buy', 'what patterns do you see', 'is this trend line holding', 'pivot points', 'volume profile', "
          "'price channel', 'breakouts'. Use `include` to ask for only some methods. The card draws the levels on a chart "
          "and can add them to the user's chart.", LevelInput)
def level_analysis(p: LevelInput) -> ToolResult:
    bars, source, atrs, median_atr = _load(p.symbol, p.period)
    last = bars[-1]["close"]
    band = [a * 0.3 for a in atrs]
    k = 3 if p.period == "6mo" else 5 if p.period in ("1y", "2y") else 8
    rows, drawings, notes = [], [], []

    # 1. the user's own drawings
    mine = _user_drawings(p.symbol) if p.use_my_drawings else []
    mine = [d for d in mine if not d.get("hidden") and d.get("points")]
    per_type: dict[str, int] = {}
    for d in mine:
        per_type[d.get("type")] = per_type.get(d.get("type"), 0) + 1
    seen: dict[str, int] = {}
    for d in mine:
        pts, kind = d["points"], d.get("type")
        seen[kind] = seen.get(kind, 0) + 1
        label = {"hline": "Your level", "trend": "Your trend line", "ray": "Your ray", "fib": "Your Fibonacci",
                 "rect": "Your zone"}.get(kind, "Your drawing")
        if kind == "hline":
            label = f"Your level {pts[0]['price']:.2f}"
        elif per_type[kind] > 1:
            label = f"{label} {seen[kind]}"
        name = d.get("label") or label
        if kind == "hline":
            price = pts[0]["price"]
            rows.append(_row(d["id"], name, "You drew", price, last, lm.evaluate(bars, lm.flat(price), band, atrs=atrs), "level"))
        elif kind == "rect" and len(pts) == 2:
            lo, hi = sorted((pts[0]["price"], pts[1]["price"]))
            mid, half = (lo + hi) / 2, (hi - lo) / 2
            stats = lm.evaluate(bars, lm.flat(mid), [half + b for b in band], atrs=atrs)
            rows.append(_row(d["id"], f"{name} ({lo:.2f}-{hi:.2f})", "You drew", mid, last, stats, "zone"))
        elif kind in ("trend", "ray") and len(pts) == 2:
            line = lm.line_through(bars, pts[0]["time"], pts[0]["price"], pts[1]["time"], pts[1]["price"])
            now = line(len(bars) - 1)
            if now is None:
                notes.append(f"{name} starts after the last bar, so it was not tested.")
                continue
            rows.append(_row(d["id"], name, "You drew", now, last, lm.evaluate(bars, line, band, atrs=atrs), "trend"))
        elif kind == "fib" and len(pts) == 2:
            for ratio, price in lm.fib_levels(pts[0]["price"], pts[1]["price"]):
                if ratio in (0.0, 1.0):
                    continue
                stats = lm.evaluate(bars, lm.flat(price, bars, pts[1]["time"]), band, atrs=atrs)
                rows.append(_row(d["id"], f"{name} {ratio * 100:.1f}%", "You drew", price, last, stats, "fib"))
    if p.use_my_drawings and not mine:
        notes.append(f"You have no drawings on {p.symbol} yet. Draw levels on its full-screen chart and ask again to test them.")

    patterns = []
    on = set(p.include) if p.find_levels else set()
    if on:
        # 2. horizontal support / resistance
        for lv in (lm.cluster_levels(bars, median_atr * 0.5, k, p.max_levels) if "levels" in on else []):
            price = lv["price"]
            role = "support" if price <= last else "resistance"
            did = _id(p.symbol, "level", round(price, 2))
            stats = lm.evaluate(bars, lm.flat(price), band, atrs=atrs)
            name = f"{role.capitalize()} {price:.2f}"
            rows.append(_row(did, name, "Found by AI", price, last, stats, "level"))
            drawings.append({"id": did, "type": "hline", "points": [{"time": lm.day_sec(bars[lv["first"]]["day"]), "price": _r(price, 4)}],
                             "color": COLORS[role], "label": f"AI {role}", "source": "ai",
                             "note": f"{lv['points']} swing points; held {stats['held']} of {stats['held'] + stats['broke']} decided tests"})
        # 3. trend lines
        for tl in (lm.trend_lines(bars, median_atr * 0.3, k) if "trend_lines" in on else []):
            did = _id(p.symbol, "trend", tl["t1"], tl["t2"])
            line = lm.line_through(bars, tl["t1"], tl["p1"], tl["t2"], tl["p2"])
            now = line(len(bars) - 1)
            if now is None:
                continue
            stats = lm.evaluate(bars, line, band, atrs=atrs)
            rows.append(_row(did, tl["name"], "Found by AI", now, last, stats, "trend"))
            drawings.append({"id": did, "type": "ray", "points": [{"time": tl["t1"], "price": _r(tl["p1"], 4)}, {"time": tl["t2"], "price": _r(tl["p2"], 4)}],
                             "color": COLORS["trend"], "label": f"AI {tl['name'].lower()}", "source": "ai",
                             "note": f"{tl['touches']} touches"})
        # 4. Fibonacci of the main swing
        swing = lm.major_swing(bars) if "fibonacci" in on else None
        if swing:
            t1, t2 = lm.day_sec(bars[swing["start"]]["day"]), lm.day_sec(bars[swing["end"]]["day"])
            did = _id(p.symbol, "fib", t1, t2)
            for ratio, price in lm.fib_levels(swing["p_start"], swing["p_end"]):
                if ratio in (0.0, 1.0):
                    continue
                stats = lm.evaluate(bars, lm.flat(price, bars, t2), band, atrs=atrs)
                rows.append(_row(did, f"Fibonacci {ratio * 100:.1f}%", "Found by AI", price, last, stats, "fib"))
            drawings.append({"id": did, "type": "fib", "points": [{"time": t1, "price": _r(swing["p_start"], 4)}, {"time": t2, "price": _r(swing["p_end"], 4)}],
                             "color": COLORS["fib"], "label": f"AI Fibonacci of the {'rise' if swing['up'] else 'fall'}", "source": "ai"})
        # 5. double tops / bottoms
        for pat in (lm.double_patterns(bars, median_atr * 0.6, k) if "patterns" in on else []):
            a, b = bars[pat["first"]]["day"], bars[pat["second"]]["day"]
            confirmed = pat["confirmed"]
            patterns.append({"pattern": pat["pattern"], "first": str(a), "second": str(b), "peak": _r(pat["peak"]),
                             "neckline": _r(pat["neckline"]), "depth_pct": _r(pat["depth_pct"], 1),
                             "status": f"Confirmed {bars[confirmed]['day']}" if confirmed is not None else "Not confirmed (no close through the neckline)"})
            did = _id(p.symbol, "pattern", pat["pattern"], a)
            drawings.append({"id": did, "type": "rect", "points": [{"time": lm.day_sec(a), "price": _r(pat["peak"], 4)},
                                                                   {"time": lm.day_sec(b), "price": _r(pat["neckline"], 4)}],
                             "color": COLORS["pattern"], "label": f"AI {pat['pattern'].lower()}", "source": "ai"})
        # 6. volume profile: the busiest price and the value area around it
        profile = lm.volume_profile(bars) if "volume_profile" in on else None
        if profile:
            for key, name in (("poc", "Point of control"), ("vah", "Value area high"), ("val", "Value area low")):
                price = profile[key]
                did = _id(p.symbol, "profile", key, round(price, 2))
                stats = lm.evaluate(bars, lm.flat(price), band, atrs=atrs)
                rows.append(_row(did, f"{name} {price:.2f}", "Found by AI", price, last, stats, "profile"))
                drawings.append({"id": did, "type": "hline", "points": [{"time": lm.day_sec(bars[0]["day"]), "price": _r(price, 4)}],
                                 "color": COLORS["profile"], "label": f"AI {name.lower()}", "source": "ai",
                                 "note": f"Volume profile of the {p.period} window; value area holds {profile['share'] * 100:.0f}% of volume"})
        elif "volume_profile" in on:
            notes.append("No volume data for this stock, so there is no volume profile.")
        # 7. monthly floor pivots, tested month by month against the pivots of the month before
        if "pivots" in on:
            piv = lm.monthly_pivots(bars)
            current = piv[-1]
            if current:
                month_start = next(i for i in range(len(bars) - 1, -1, -1) if i == 0 or bars[i - 1]["day"].month != bars[i]["day"].month)
                for key in ("R2", "R1", "P", "S1", "S2"):
                    values = [v[key] if v else None for v in piv]
                    stats = lm.evaluate(bars, lm.series_level(values), band, atrs=atrs)
                    did = _id(p.symbol, "pivot", key, bars[month_start]["day"])
                    label = "Pivot" if key == "P" else key
                    rows.append(_row(did, f"Monthly {label} {current[key]:.2f}", "Found by AI", current[key], last, stats, "pivot"))
                    drawings.append({"id": did, "type": "hline", "points": [{"time": lm.day_sec(bars[month_start]["day"]), "price": _r(current[key], 4)}],
                                     "color": COLORS["pivot"], "label": f"AI monthly {label}", "source": "ai",
                                     "note": "Classic floor pivot from last month's high, low and close"})
        # 8. regression channel over the last 100 bars
        chan = lm.regression_channel(bars, min(100, len(bars))) if "channel" in on else None
        if chan:
            n_last = len(bars) - 1
            t0, t1 = lm.day_sec(bars[chan["start"]]["day"]), lm.day_sec(bars[n_last]["day"])
            direction = "rising" if chan["slope"] > 0 else "falling"
            for key, name in (("upper", "Channel top"), ("mid", "Channel middle"), ("lower", "Channel bottom")):
                fn = chan[key]
                did = _id(p.symbol, "channel", key, t0)
                if key != "mid":
                    stats = lm.evaluate(bars, fn, band, atrs=atrs)
                    rows.append(_row(did, f"{name} ({direction})", "Found by AI", fn(n_last), last, stats, "channel"))
                drawings.append({"id": did, "type": "trend", "points": [{"time": t0, "price": _r(fn(chan["start"]), 4)}, {"time": t1, "price": _r(fn(n_last), 4)}],
                                 "color": COLORS["channel"], "label": f"AI {name.lower()}", "source": "ai",
                                 "note": f"Least-squares line through {n_last - chan['start'] + 1} closes, ±{chan['width']:g} standard deviations"})

    # the weekly chart: does a weekly swing high or low sit at the same price?
    weekly = lm.weekly_swing_prices(bars)
    for r in rows:
        r["weekly"] = ("Yes" if lm.on_weekly(r["price"], weekly, median_atr * 0.75) else "No") if r["kind"] in FLAT_KINDS else None

    # breakouts through flat levels on high volume
    found_breakouts = []
    if "breakouts" in on:
        seen = set()
        for r in rows:
            if r["kind"] not in ("level", "zone", "profile") or r["level"] in seen:
                continue
            seen.add(r["level"])
            for bo in lm.breakouts(bars, lm.flat(r["price"]), band):
                found_breakouts.append({"date": str(bo["day"]), "level": r["level"], "direction": "Up" if bo["direction"] == "up" else "Down",
                                        "volume_x": _r(bo["volume_ratio"], 1), "move_10d_pct": _r(bo["move_pct"]),
                                        "result": "Too recent" if not bo["complete"] else "Failed (closed back)" if bo["failed"] else "Held"})
        found_breakouts.sort(key=lambda b: b["date"], reverse=True)
        found_breakouts = found_breakouts[:12]

    if not rows and not patterns:
        raise ToolError("No levels to report. Draw levels on the chart, or ask me to find support and resistance.", 404)

    rows.sort(key=lambda r: (r["source"] != "You drew", abs(r["distance_pct"] or 0)))
    tested = [r for r in rows if (r["held"] + r["broke"]) >= 3 and r["hold_rate"] is not None]
    supports = [r for r in rows if r["role"] == "Support"]
    resists = [r for r in rows if r["role"] == "Resistance"]
    facts = [f"Price: ${last:.2f} on {bars[-1]['day']}"]

    def _near(row: dict) -> str:
        name = row["level"]
        if f"{row['price']:.2f}" not in name:
            name = f"{name} at ${row['price']:.2f}"
        decided = row["held"] + row["broke"]
        record = f"held {row['held']} of {decided}" if decided else "not tested yet"
        return f"{name} ({row['distance_pct']:+.2f}%), {record}"
    if supports:
        s = max(supports, key=lambda r: r["price"])
        facts.append(f"Nearest support: {_near(s)}")
    if resists:
        r = min(resists, key=lambda r: r["price"])
        facts.append(f"Nearest resistance: {_near(r)}")
    if tested:
        best = max(tested, key=lambda r: (r["hold_rate"], r["held"]))
        facts.append(f"Most reliable: {best['level']}, held {best['hold_rate']:.0f}% of {best['held'] + best['broke']} tests")
    facts.append(f"Daily ATR(14): ${median_atr:.2f} (median); test band ±0.3 ATR")
    done = [b for b in found_breakouts if b["result"] != "Too recent"]
    if done:
        held_bo = [b for b in done if b["result"] == "Held"]
        moves = [b["move_10d_pct"] for b in done if b["move_10d_pct"] is not None]
        facts.append(f"Volume breakouts: {len(held_bo)} of {len(done)} held"
                     + (f", average move after 10 days {sum(moves) / len(moves):+.2f}%" if moves else ""))

    tables = []
    if patterns:
        tables.append(Table(title="Patterns", rows=patterns, columns=[
            Column(key="pattern", label="Pattern"), Column(key="first", label="First peak"), Column(key="second", label="Second peak"),
            Column(key="peak", label="Peak level", unit="USD"), Column(key="neckline", label="Neckline", unit="USD"),
            Column(key="depth_pct", label="Depth", unit="%"), Column(key="status", label="Status")]))
    if found_breakouts:
        tables.append(Table(title="Volume breakouts", rows=found_breakouts, columns=[
            Column(key="date", label="Date"), Column(key="level", label="Level"), Column(key="direction", label="Direction"),
            Column(key="volume_x", label="Volume vs 20-day avg"), Column(key="move_10d_pct", label="Move after 10 days", unit="%"),
            Column(key="result", label="Result")]))
    # the user's drawings travel with the chart so the card shows them beside the AI's
    chart = {"symbol": p.symbol, "interval": "1d", "candles": _candles(bars), "drawings": mine + drawings,
             "ai_drawing_ids": [d["id"] for d in drawings]}
    return ToolResult(
        tool="level_analysis", title=f"{p.symbol} levels, {p.period} daily", inputs=p.model_dump(mode="json"),
        rows=rows, tables=tables, facts=facts, columns=LEVEL_COLUMNS, chart=chart,
        notes=[CAVEAT, "Levels use split- and dividend-adjusted daily prices, which can differ slightly from an unadjusted chart.",
               "On weekly chart = a weekly swing high or low sits within 0.75 daily ATR of the level. Breakouts = a close through "
               "a level on at least 1.5x the 20-day average volume; Held = no close back through it within 5 bars."] + notes,
        source=source, as_of=now_iso())


# ---------------------------------------------------------------- ma_analysis
class MaInput(ToolInput):
    symbol: Symbol
    period: Period = "1y"


MAS = (("EMA 9", "ema", 9), ("EMA 21", "ema", 21), ("SMA 20", "sma", 20), ("SMA 50", "sma", 50), ("SMA 100", "sma", 100), ("SMA 200", "sma", 200))
MA_COLORS = {"EMA 9": "#06b6d4", "EMA 21": "#3b82f6", "SMA 20": "#a855f7", "SMA 50": "#f59e0b", "SMA 100": "#ec4899", "SMA 200": "#ef4444"}


def _cross_dates(fast: list, slow: list, bars: list[dict]) -> tuple[str | None, str | None]:
    """Latest day fast crossed above slow (golden) and below it (death)."""
    up = down = None
    for i in range(1, len(bars)):
        a0, b0, a1, b1 = fast[i - 1], slow[i - 1], fast[i], slow[i]
        if None in (a0, b0, a1, b1):
            continue
        if a0 <= b0 and a1 > b1:
            up = str(bars[i]["day"])
        if a0 >= b0 and a1 < b1:
            down = str(bars[i]["day"])
    return up, down


@register("ma_analysis", "Moving averages: trend and support",
          "For ONE stock: where price sits against EMA 9/21 and SMA 20/50/100/200, each average's slope, how often price "
          "bounced off each average (acted as support or resistance) and the latest golden and death crosses. Use for "
          "'which moving average is NVDA respecting', 'is AAPL above the 200-day', 'moving average analysis', 'golden cross'. "
          "The card draws the averages on a chart.", MaInput)
def ma_analysis(p: MaInput) -> ToolResult:
    # 200-day averages need history before the window: load more, report on the window
    window_bars, source, _, _ = _load(p.symbol, p.period)
    longer = {"6mo": "2y", "1y": "2y", "2y": "5y", "5y": "5y"}[p.period]
    all_bars, _ = _bars(p.symbol, longer)
    if len(all_bars) < len(window_bars):
        all_bars = window_bars
    offset = len(all_bars) - len(window_bars)
    closes = [b["close"] for b in all_bars]
    atrs_all = lm.atr(all_bars)
    known = sorted(a for a in atrs_all if a)
    med = known[len(known) // 2]
    atrs_all = [a or med for a in atrs_all]
    band = [a * 0.3 for a in atrs_all]
    last = closes[-1]
    rows, lines, values = [], [], {}
    for name, kind, n in MAS:
        vals = (indicators.ema if kind == "ema" else indicators.sma)(closes, n)
        values[name] = vals
        cur = vals[-1]
        if cur is None:
            continue
        old = vals[-11] if len(vals) > 11 else None
        win = [None] * offset + vals[offset:]  # test only inside the window
        stats = lm.evaluate(all_bars, lm.series_level(win), band, atrs=atrs_all)
        rows.append({"average": name, "value": _r(cur), "price_vs_pct": _r((last / cur - 1) * 100),
                     "position": "Above" if last > cur else "Below", "slope_10d_pct": _r((cur / old - 1) * 100) if old else None,
                     "tests": stats["tests"], "held": stats["held"], "broke": stats["broke"], "hold_rate": _r(stats["hold_rate"], 1),
                     "last_test": str(stats["last_test"]) if stats["last_test"] else None, "verdict": lm.verdict(stats)})
        lines.append({"name": name, "color": MA_COLORS[name],
                      "points": [{"time": lm.day_sec(b["day"]), "value": _r(v, 4)} for b, v in zip(all_bars[offset:], vals[offset:]) if v is not None]})
    if not rows:
        raise ToolError(f"Not enough history for {p.symbol} to compute moving averages.", 404)
    above = [r["average"] for r in rows if r["position"] == "Above"]
    facts = [f"Price: ${last:.2f}, above {len(above)} of {len(rows)} averages"]
    s50, s200 = values.get("SMA 50"), values.get("SMA 200")
    if s50 and s200 and s50[-1] and s200[-1]:
        stack = "price > SMA 50 > SMA 200 (uptrend order)" if last > s50[-1] > s200[-1] else \
            "price < SMA 50 < SMA 200 (downtrend order)" if last < s50[-1] < s200[-1] else "mixed order (no clean trend)"
        facts.append(f"Trend order: {stack}")
        golden, death = _cross_dates(s50, s200, all_bars)
        if golden or death:
            latest = max(filter(None, (golden, death)))
            facts.append(f"Latest 50/200 cross: {'golden' if latest == golden else 'death'} cross on {latest}")
    tested = [r for r in rows if r["held"] + r["broke"] >= 3 and r["hold_rate"] is not None]
    if tested:
        best = max(tested, key=lambda r: (r["hold_rate"], r["held"]))
        facts.append(f"Most respected: {best['average']}, held {best['hold_rate']:.0f}% of {best['held'] + best['broke']} tests")
    chart = {"symbol": p.symbol, "interval": "1d", "candles": _candles(all_bars[offset:]), "drawings": [], "lines": lines}
    return ToolResult(
        tool="ma_analysis", title=f"{p.symbol} moving averages, {p.period} daily", inputs=p.model_dump(mode="json"), rows=rows,
        facts=facts, chart=chart, source=source, as_of=now_iso(),
        columns=[Column(key="average", label="Average"), Column(key="value", label="Value", unit="USD"),
                 Column(key="position", label="Price is"), Column(key="price_vs_pct", label="Price vs avg", unit="%"),
                 Column(key="slope_10d_pct", label="10-day slope", unit="%"), Column(key="tests", label="Tests"),
                 Column(key="held", label="Held"), Column(key="broke", label="Broke"), Column(key="hold_rate", label="Hold rate", unit="%"),
                 Column(key="last_test", label="Last test"), Column(key="verdict", label="Verdict")],
        notes=["A test is a return to the average after being away from it; HELD means price then moved 1.5 ATR away in the "
               "same direction within 10 bars without closing through. Averages use adjusted daily closes.",
               "Past respect for an average does not guarantee the next bounce."])
