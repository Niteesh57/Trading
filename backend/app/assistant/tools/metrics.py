"""Pure price maths for the analysis tools: period returns, drawdown, volatility, 52-week range, relative volume,
moving-average trend and the transparent 'best picks' score. Inputs are daily bars as dicts
{day, open, high, low, close, volume}, oldest first. No I/O here, so it is easy to test."""
import math
from datetime import date

from . import indicators

# Trading days in each lookback. A month is 21 sessions, a year 252.
PERIOD_BARS = {"1d": 1, "1w": 5, "1m": 21, "3m": 63, "6m": 126, "1y": 252, "2y": 504, "3y": 756, "5y": 1260}
PERIOD_LABELS = {"1d": "1 day", "1w": "1 week", "1m": "1 month", "3m": "3 months", "6m": "6 months", "ytd": "year to date",
                 "1y": "1 year", "2y": "2 years", "3y": "3 years", "5y": "5 years", "custom": "custom window"}


def window(bars: list[dict], period: str, start: date | None = None, end: date | None = None) -> list[dict]:
    """The bars of a period including the base bar before it, so window[0] is the starting price.
    Empty when there is not enough history."""
    if not bars:
        return []
    if period == "custom":
        end_i = max((i for i, b in enumerate(bars) if end is None or b["day"] <= end), default=None)
        if end_i is None:
            return []
        inside = [i for i in range(end_i + 1) if start is None or bars[i]["day"] >= start]
        if not inside:
            return []
        base = max(inside[0] - 1, 0)
        return bars[base:end_i + 1]
    if period == "ytd":
        year = bars[-1]["day"].year
        first = next((i for i, b in enumerate(bars) if b["day"].year == year), None)
        if first is None or first == 0:
            return []
        return bars[first - 1:]
    n = PERIOD_BARS[period]
    if len(bars) <= n:
        return []
    return bars[-(n + 1):]


def pct(a: float | None, b: float | None) -> float | None:
    """Percent change from a to b."""
    if not a or b is None:
        return None
    return (b / a - 1) * 100


def period_return(bars: list[dict], period: str, start: date | None = None, end: date | None = None) -> float | None:
    w = window(bars, period, start, end)
    return pct(w[0]["close"], w[-1]["close"]) if len(w) >= 2 else None


def max_drawdown(closes: list[float]) -> float | None:
    """Largest peak-to-trough fall, as a negative percent."""
    if len(closes) < 2:
        return None
    peak, worst = closes[0], 0.0
    for c in closes:
        peak = max(peak, c)
        worst = min(worst, (c / peak - 1) * 100)
    return worst


def volatility(closes: list[float]) -> float | None:
    """Annualised standard deviation of daily returns, in percent."""
    if len(closes) < 3:
        return None
    rets = [closes[i] / closes[i - 1] - 1 for i in range(1, len(closes)) if closes[i - 1]]
    if len(rets) < 2:
        return None
    mean = sum(rets) / len(rets)
    var = sum((r - mean) ** 2 for r in rets) / (len(rets) - 1)
    return math.sqrt(var) * math.sqrt(252) * 100


def high_low(bars: list[dict], sessions: int = 252) -> tuple[float | None, float | None]:
    recent = bars[-sessions:]
    highs = [b["high"] if b.get("high") is not None else b["close"] for b in recent]
    lows = [b["low"] if b.get("low") is not None else b["close"] for b in recent]
    return (max(highs) if highs else None, min(lows) if lows else None)


def relative_volume(bars: list[dict], recent: int = 1, base: int = 20) -> float | None:
    """Average volume of the last `recent` sessions over the average of the `base` sessions before them."""
    vols = [b.get("volume") for b in bars]
    if len(vols) < recent + base or any(v is None for v in vols[-(recent + base):]):
        return None
    now = sum(vols[-recent:]) / recent
    before = sum(vols[-(recent + base):-recent]) / base
    return now / before if before else None


def last(values: list[float | None]) -> float | None:
    return next((v for v in reversed(values) if v is not None), None)


def trend(closes: list[float]) -> dict:
    """Latest close against SMA20/50/200 and EMA20, plus a cross of SMA50 over SMA200 in the last 10 sessions."""
    s20, s50, s200 = indicators.sma(closes, 20), indicators.sma(closes, 50), indicators.sma(closes, 200)
    e20 = indicators.ema(closes, 20)
    price = closes[-1] if closes else None
    cross = None
    for i in range(max(1, len(closes) - 10), len(closes)):
        a50, a200, b50, b200 = s50[i - 1], s200[i - 1], s50[i], s200[i]
        if None in (a50, a200, b50, b200):
            continue
        if a50 <= a200 and b50 > b200:
            cross = "golden cross"
        elif a50 >= a200 and b50 < b200:
            cross = "death cross"
    return {"price": price, "sma20": last(s20), "sma50": last(s50), "sma200": last(s200), "ema20": last(e20), "cross": cross,
            "vs_sma50_pct": pct(last(s50), price), "vs_sma200_pct": pct(last(s200), price)}


# ---------------------------------------------------------------- best picks score
WEIGHTS = {"momentum_1m": 0.25, "momentum_3m": 0.25, "trend": 0.20, "rsi": 0.15, "volume": 0.15}
FORMULA = ("Score = 25% × 1-month return rank + 25% × 3-month return rank + 20% × trend + 15% × RSI zone + 15% × volume. "
           "Ranks are percentiles within the universe (0-100). Trend: 100 if price > SMA50 > SMA200, 60 if only above SMA200, "
           "30 if only above SMA50, else 0. RSI zone: 100 for RSI(14) 45-65, falling to 0 at 30 and at 80 (overbought scores 0). "
           "Volume: 5-day over 50-day average volume, 0 at 0.8x and 100 at 1.5x or more.")


def trend_score(t: dict) -> float:
    price, s50, s200 = t["price"], t["sma50"], t["sma200"]
    if price is None or s50 is None or s200 is None:
        return 0.0
    if price > s50 > s200:
        return 100.0
    if price > s200:
        return 60.0
    if price > s50:
        return 30.0
    return 0.0


def rsi_score(value: float | None) -> float:
    if value is None:
        return 0.0
    if 45 <= value <= 65:
        return 100.0
    if value < 45:
        return max(0.0, (value - 30) / 15 * 100)
    return max(0.0, (80 - value) / 15 * 100)


def volume_score(rvol: float | None) -> float:
    if rvol is None:
        return 0.0
    return max(0.0, min(100.0, (rvol - 0.8) / 0.7 * 100))


def percentile_ranks(values: dict[str, float]) -> dict[str, float]:
    """0 for the lowest value, 100 for the highest; ties share a rank."""
    ordered = sorted(set(values.values()))
    if len(ordered) == 1:
        return {k: 100.0 for k in values}
    pos = {v: i / (len(ordered) - 1) * 100 for i, v in enumerate(ordered)}
    return {k: pos[v] for k, v in values.items()}


def pick_scores(bars_by_symbol: dict[str, list[dict]]) -> list[dict]:
    """Component scores and the weighted total for every stock with at least 200 sessions of history."""
    base = {}
    for symbol, bars in bars_by_symbol.items():
        closes = [b["close"] for b in bars]
        r1, r3 = period_return(bars, "1m"), period_return(bars, "3m")
        if len(closes) < 200 or r1 is None or r3 is None:
            continue
        t = trend(closes)
        rsi = last(indicators.rsi(closes, 14))
        rvol = relative_volume(bars, recent=5, base=50)
        base[symbol] = {"symbol": symbol, "price": closes[-1], "return_1m": r1, "return_3m": r3, "rsi": rsi, "rvol_5_50": rvol,
                        "trend": trend_score(t), "rsi_score": rsi_score(rsi), "volume_score": volume_score(rvol),
                        "vs_sma50_pct": t["vs_sma50_pct"], "vs_sma200_pct": t["vs_sma200_pct"]}
    if not base:
        return []
    m1 = percentile_ranks({s: r["return_1m"] for s, r in base.items()})
    m3 = percentile_ranks({s: r["return_3m"] for s, r in base.items()})
    out = []
    for s, r in base.items():
        r["momentum_1m"], r["momentum_3m"] = m1[s], m3[s]
        r["score"] = (WEIGHTS["momentum_1m"] * r["momentum_1m"] + WEIGHTS["momentum_3m"] * r["momentum_3m"]
                      + WEIGHTS["trend"] * r["trend"] + WEIGHTS["rsi"] * r["rsi_score"] + WEIGHTS["volume"] * r["volume_score"])
        out.append(r)
    out.sort(key=lambda r: (-r["score"], r["symbol"]))
    return out
