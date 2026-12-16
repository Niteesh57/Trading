"""Indicator scans across many stocks: MACD, Bollinger Bands and ADX.

The maths lives in indicators.py and matches the chart's own indicator service, so a scan agrees with the chart.
Bars come from stored daily bars first, then Yahoo Finance, with progress shown while they load.
"""
from typing import Literal

from pydantic import Field

from . import indicators, metrics, prices
from .base import Column, ToolError, ToolResult, now_iso, register
from .market import UniverseInput, resolve


def _bars(symbols: list[str], min_bars: int, period: str = "2y"):
    return prices.get_bars(symbols, min_bars, period)


def _r(v, n=2):
    return round(v, n) if isinstance(v, (int, float)) else None


def _load(p: UniverseInput, need: int):
    names, label, _ = resolve(p)
    bars, source, failed = _bars(list(names), need, "2y" if need <= 400 else "5y")
    if not bars:
        raise ToolError("No price history could be loaded for these stocks right now. Try again in a minute.", 503)
    return names, label, bars, source, failed


def _base_row(symbol: str, name: str, b: list[dict]) -> dict:
    closes = [x["close"] for x in b]
    return {"symbol": symbol, "name": name, "price": _r(closes[-1]),
            "change_pct": _r(metrics.pct(closes[-2], closes[-1])) if len(closes) > 1 else None}


def _finish(tool, title, p, rows, matched, total, columns, notes, failed, source, key, descending=True):
    rows.sort(key=lambda r: ((-(r[key] or 0) if descending else (r[key] or 0)), r["symbol"]))
    notes = list(notes)
    if failed:
        notes.append(f"{len(failed)} stocks had no usable history and were skipped.")
    if not rows:
        notes.append("No stocks matched. Loosen the condition, the threshold or the number of days.")
    base = [Column(key="symbol", label="Symbol"), Column(key="name", label="Name"), Column(key="price", label="Price", unit="USD"),
            Column(key="change_pct", label="Day change", unit="%")]
    return ToolResult(tool=tool, title=title, inputs=p.model_dump(mode="json"), rows=rows[:p.limit], columns=base + columns,
                      facts=[f"{matched} of {total} stocks matched."], notes=notes, source=source, as_of=now_iso())


# ---------------------------------------------------------------- MACD
MacdCondition = Literal["bullish_cross", "bearish_cross", "histogram_positive", "histogram_negative",
                        "histogram_rising", "histogram_falling", "all"]
MACD_TITLES = {"bullish_cross": "MACD bullish crosses", "bearish_cross": "MACD bearish crosses",
               "histogram_positive": "MACD histogram above zero", "histogram_negative": "MACD histogram below zero",
               "histogram_rising": "MACD histogram rising", "histogram_falling": "MACD histogram falling", "all": "MACD"}


class MacdScanInput(UniverseInput):
    condition: MacdCondition = "bullish_cross"
    within_days: int = Field(default=5, ge=1, le=60, description="For crosses: the cross happened in the last N sessions; for rising/falling: over N sessions")
    fast: int = Field(default=12, ge=2, le=50)
    slow: int = Field(default=26, ge=5, le=100)
    signal: int = Field(default=9, ge=2, le=50)
    above_zero: bool | None = Field(default=None, description="Keep only stocks whose MACD line is above (true) or below (false) zero")
    limit: int = Field(default=20, ge=1, le=50)


@register("macd_scan", "MACD scan",
          "Scan a universe (S&P 500, Nasdaq-100, Dow, the user's watchlist or a custom list, optionally one sector) by MACD "
          "(12, 26, 9 by default): bullish or bearish signal-line crosses in the last N sessions, histogram above/below zero, "
          "or histogram rising/falling. Use for 'MACD bullish crossover stocks', 'stocks where MACD turned negative this week'.",
          MacdScanInput)
def macd_scan(p: MacdScanInput) -> ToolResult:
    if p.fast >= p.slow:
        raise ToolError("The fast period must be shorter than the slow period.")
    names, label, bars, source, failed = _load(p, max(p.slow * 4, 120) + p.signal + p.within_days)
    rows = []
    for s, b in bars.items():
        line, sig, hist = indicators.macd([x["close"] for x in b], p.fast, p.slow, p.signal)
        if hist[-1] is None or len(hist) <= p.within_days or hist[-1 - p.within_days] is None:
            continue
        cross, ago = indicators.last_cross(line, sig, p.within_days)
        delta = hist[-1] - hist[-1 - p.within_days]
        keep = {"bullish_cross": cross == "bullish", "bearish_cross": cross == "bearish", "histogram_positive": hist[-1] > 0,
                "histogram_negative": hist[-1] < 0, "histogram_rising": delta > 0, "histogram_falling": delta < 0, "all": True}[p.condition]
        if p.above_zero is not None:
            keep = keep and (line[-1] > 0) == p.above_zero
        if keep:
            rows.append({**_base_row(s, names.get(s, ""), b), "macd": _r(line[-1], 3), "signal": _r(sig[-1], 3), "histogram": _r(hist[-1], 3),
                         "hist_change": _r(delta, 3), "cross": cross or "", "cross_days_ago": ago})
    key, desc = ("histogram", p.condition not in ("bearish_cross", "histogram_negative", "histogram_falling"))
    if p.condition in ("histogram_rising", "histogram_falling"):
        key = "hist_change"
    columns = [Column(key="macd", label="MACD"), Column(key="signal", label="Signal"), Column(key="histogram", label="Histogram"),
               Column(key="hist_change", label=f"Hist. change ({p.within_days}d)"), Column(key="cross", label="Last cross"),
               Column(key="cross_days_ago", label="Sessions ago")]
    notes = [f"MACD({p.fast},{p.slow},{p.signal}) on adjusted daily closes: EMA{p.fast} - EMA{p.slow}, signal = EMA{p.signal} of MACD, "
             "histogram = MACD - signal (same as the chart). A bullish cross is MACD moving above its signal line."]
    return _finish("macd_scan", f"{MACD_TITLES[p.condition]} · {label}", p, rows, len(rows), len(bars), columns, notes, failed, source, key, desc)


# ---------------------------------------------------------------- Bollinger Bands
BollingerCondition = Literal["squeeze", "above_upper", "below_lower", "touch_upper", "touch_lower", "all"]
BB_TITLES = {"squeeze": "Bollinger squeeze (narrowest bands)", "above_upper": "Closed above the upper Bollinger Band",
             "below_lower": "Closed below the lower Bollinger Band", "touch_upper": "Touched the upper Bollinger Band",
             "touch_lower": "Touched the lower Bollinger Band", "all": "Bollinger Bands"}


class BollingerScanInput(UniverseInput):
    condition: BollingerCondition = "squeeze"
    period: int = Field(default=20, ge=5, le=100)
    std: float = Field(default=2.0, ge=0.5, le=4)
    within_days: int = Field(default=5, ge=1, le=60, description="For touches: a daily high/low reached the band in the last N sessions")
    lookback_days: int = Field(default=120, ge=20, le=500, description="For squeeze: compare today's bandwidth with this many sessions")
    squeeze_percentile: float = Field(default=10, ge=1, le=50, description="For squeeze: bandwidth in the lowest X% of the lookback")
    limit: int = Field(default=20, ge=1, le=50)


@register("bollinger_scan", "Bollinger Band scan",
          "Scan a universe by Bollinger Bands (20, 2 by default): squeezes (bandwidth in the lowest X% of the last N sessions), "
          "closes above the upper or below the lower band, or touches of a band in the last N sessions. Shows %B (0 = lower "
          "band, 1 = upper band) and bandwidth. Use for 'Bollinger squeeze stocks', 'stocks above the upper band', 'oversold "
          "at the lower band'.", BollingerScanInput)
def bollinger_scan(p: BollingerScanInput) -> ToolResult:
    names, label, bars, source, failed = _load(p, p.period + max(p.lookback_days, p.within_days) + 1)
    rows = []
    for s, b in bars.items():
        bb = indicators.bollinger([x["close"] for x in b], p.period, p.std)
        if bb["middle"][-1] is None:
            continue
        widths = [w for w in bb["bandwidth"][-p.lookback_days:] if w is not None]
        width = bb["bandwidth"][-1]
        rank = sum(1 for w in widths if w <= width) / len(widths) * 100 if widths else None
        recent = range(len(b) - p.within_days, len(b))
        touched_up = any(bb["upper"][i] is not None and (b[i].get("high") or b[i]["close"]) >= bb["upper"][i] for i in recent)
        touched_lo = any(bb["lower"][i] is not None and (b[i].get("low") or b[i]["close"]) <= bb["lower"][i] for i in recent)
        close = b[-1]["close"]
        keep = {"squeeze": rank is not None and rank <= p.squeeze_percentile, "above_upper": close > bb["upper"][-1],
                "below_lower": close < bb["lower"][-1], "touch_upper": touched_up, "touch_lower": touched_lo, "all": True}[p.condition]
        if keep:
            rows.append({**_base_row(s, names.get(s, ""), b), "upper": _r(bb["upper"][-1]), "middle": _r(bb["middle"][-1]),
                         "lower": _r(bb["lower"][-1]), "percent_b": _r(bb["percent_b"][-1], 3), "bandwidth": _r(width),
                         "bandwidth_rank": _r(rank, 1)})
    key, desc = {"squeeze": ("bandwidth", False), "below_lower": ("percent_b", False), "touch_lower": ("percent_b", False)}.get(p.condition, ("percent_b", True))
    columns = [Column(key="upper", label="Upper", unit="USD"), Column(key="middle", label="Middle", unit="USD"),
               Column(key="lower", label="Lower", unit="USD"), Column(key="percent_b", label="%B"),
               Column(key="bandwidth", label="Bandwidth"), Column(key="bandwidth_rank", label=f"Bandwidth pct. ({p.lookback_days}d)")]
    notes = [f"Bollinger({p.period}, {p.std:g}): middle = SMA{p.period}, bands = middle ± {p.std:g} sample standard deviations "
             "(same as the chart). %B = (close - lower) / (upper - lower). Bandwidth = (upper - lower) / middle x 100."]
    if p.condition == "squeeze":
        notes.append(f"A squeeze here means today's bandwidth is in the lowest {p.squeeze_percentile:g}% of the last {p.lookback_days} sessions.")
    return _finish("bollinger_scan", f"{BB_TITLES[p.condition]} · {label}", p, rows, len(rows), len(bars), columns, notes, failed, source, key, desc)


# ---------------------------------------------------------------- ADX
AdxCondition = Literal["strong_trend", "uptrend", "downtrend", "weak_trend", "di_bullish_cross", "di_bearish_cross", "all"]
ADX_TITLES = {"strong_trend": "Strong trends (ADX)", "uptrend": "Strong uptrends (ADX, +DI over -DI)",
              "downtrend": "Strong downtrends (ADX, -DI over +DI)", "weak_trend": "No clear trend (low ADX)",
              "di_bullish_cross": "+DI crossed above -DI", "di_bearish_cross": "-DI crossed above +DI", "all": "ADX"}


class AdxScanInput(UniverseInput):
    condition: AdxCondition = "strong_trend"
    period: int = Field(default=14, ge=5, le=50)
    threshold: float = Field(default=25, ge=5, le=80, description="ADX level for a strong trend (25 is common)")
    within_days: int = Field(default=5, ge=1, le=60, description="For DI crosses: in the last N sessions; also the window for ADX rising/falling")
    rising_only: bool = Field(default=False, description="Keep only stocks whose ADX is higher than N sessions ago")
    limit: int = Field(default=20, ge=1, le=50)


@register("adx_scan", "ADX trend-strength scan",
          "Scan a universe by ADX with +DI/-DI (14 by default): strong trends (ADX above a threshold, 25 by default), strong "
          "uptrends or downtrends (direction from +DI vs -DI), weak/no trend, or recent +DI/-DI crosses. Use for 'stocks in "
          "a strong uptrend', 'ADX above 30', 'trendless stocks', 'DI crossover'.", AdxScanInput)
def adx_scan(p: AdxScanInput) -> ToolResult:
    names, label, bars, source, failed = _load(p, p.period * 6 + p.within_days)
    rows = []
    for s, b in bars.items():
        closes = [x["close"] for x in b]
        highs = [x.get("high") or x["close"] for x in b]
        lows = [x.get("low") or x["close"] for x in b]
        a, plus, minus = indicators.adx(highs, lows, closes, p.period)
        if a[-1] is None or len(a) <= p.within_days or a[-1 - p.within_days] is None:
            continue
        cross, ago = indicators.last_cross(plus, minus, p.within_days)
        strong = a[-1] >= p.threshold
        up = plus[-1] > minus[-1]
        keep = {"strong_trend": strong, "uptrend": strong and up, "downtrend": strong and not up, "weak_trend": a[-1] < p.threshold,
                "di_bullish_cross": cross == "bullish", "di_bearish_cross": cross == "bearish", "all": True}[p.condition]
        change = a[-1] - a[-1 - p.within_days]
        if p.rising_only:
            keep = keep and change > 0
        if keep:
            rows.append({**_base_row(s, names.get(s, ""), b), "adx": _r(a[-1]), "plus_di": _r(plus[-1]), "minus_di": _r(minus[-1]),
                         "direction": "up" if up else "down", "adx_change": _r(change), "di_cross": cross or "", "cross_days_ago": ago})
    columns = [Column(key="adx", label=f"ADX({p.period})"), Column(key="plus_di", label="+DI"), Column(key="minus_di", label="-DI"),
               Column(key="direction", label="Direction"), Column(key="adx_change", label=f"ADX change ({p.within_days}d)"),
               Column(key="di_cross", label="DI cross"), Column(key="cross_days_ago", label="Sessions ago")]
    notes = [f"ADX({p.period}) with Wilder smoothing on daily highs, lows and closes (same as the chart). ADX measures trend "
             f"strength, not direction; direction comes from +DI vs -DI. Threshold: {p.threshold:g}."]
    return _finish("adx_scan", f"{ADX_TITLES[p.condition]} · {label}", p, rows, len(rows), len(bars), columns, notes, failed, source,
                   "adx", p.condition != "weak_trend")
