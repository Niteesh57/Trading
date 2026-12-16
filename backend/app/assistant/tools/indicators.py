"""Indicator maths for tools. RSI matches the chart service: Wilder smoothing (com = period - 1)."""
import numpy as np
import pandas as pd


def rsi(closes, period: int = 14) -> list[float | None]:
    series = pd.Series(list(closes), dtype="float64")
    delta = series.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(com=period - 1, adjust=False, min_periods=period).mean()
    avg_loss = loss.ewm(com=period - 1, adjust=False, min_periods=period).mean()
    values = 100 - (100 / (1 + avg_gain / (avg_loss + 1e-10)))
    return [None if pd.isna(v) else float(v) for v in values]


def sma(closes, period: int) -> list[float | None]:
    values = pd.Series(list(closes), dtype="float64").rolling(period).mean()
    return [None if pd.isna(v) else float(v) for v in values]


def ema(closes, period: int) -> list[float | None]:
    values = pd.Series(list(closes), dtype="float64").ewm(span=period, adjust=False, min_periods=period).mean()
    return [None if pd.isna(v) else float(v) for v in values]


def rsi_label(value: float | None) -> str:
    if value is None:
        return ""
    return "overbought" if value >= 70 else "oversold" if value <= 30 else "neutral"


# ---------------------------------------------------------------- MACD, Bollinger Bands, ADX
# Same formulas as the chart (services/technical_analysis.py and indicator_service.py), so a scan agrees with what
# the user sees on the chart. The first bars before an indicator has enough history are None instead of warm-up values.
def _out(series, start: int = 0) -> list[float | None]:
    return [None if i < start or pd.isna(v) else float(v) for i, v in enumerate(series)]


def macd(closes, fast: int = 12, slow: int = 26, signal: int = 9) -> tuple[list, list, list]:
    """(macd line, signal line, histogram). EMAs with adjust=False, as on the chart."""
    close = pd.Series(list(closes), dtype="float64")
    line = close.ewm(span=fast, adjust=False).mean() - close.ewm(span=slow, adjust=False).mean()
    sig = line.ewm(span=signal, adjust=False).mean()
    start = slow + signal - 2
    return _out(line, slow - 1), _out(sig, start), _out(line - sig, start)


def bollinger(closes, period: int = 20, std: float = 2.0) -> dict[str, list]:
    """upper, middle (SMA), lower, percent_b (0 = lower band, 1 = upper band) and bandwidth (% of the middle band).
    Uses the sample standard deviation (pandas default), as the chart does."""
    close = pd.Series(list(closes), dtype="float64")
    mid = close.rolling(period).mean()
    sd = close.rolling(period).std()
    upper, lower = mid + std * sd, mid - std * sd
    return {"upper": _out(upper), "middle": _out(mid), "lower": _out(lower),
            "percent_b": _out((close - lower) / ((upper - lower) + 1e-10)),
            "bandwidth": _out((upper - lower) / (mid + 1e-10) * 100)}


def adx(highs, lows, closes, period: int = 14) -> tuple[list, list, list]:
    """(ADX, +DI, -DI) with Wilder smoothing (ewm com = period - 1), the chart's calc_adx."""
    high = pd.Series(list(highs), dtype="float64")
    low = pd.Series(list(lows), dtype="float64")
    close = pd.Series(list(closes), dtype="float64")
    prev_close = close.shift(1)
    tr = pd.concat([high - low, (high - prev_close).abs(), (low - prev_close).abs()], axis=1).max(axis=1)
    up, down = high - high.shift(1), low.shift(1) - low
    plus_dm = pd.Series(np.where((up > down) & (up > 0), up, 0.0))
    minus_dm = pd.Series(np.where((down > up) & (down > 0), down, 0.0))
    smooth = lambda s: s.ewm(com=period - 1, adjust=False, min_periods=period).mean()  # noqa: E731
    tr_s = smooth(tr)
    plus_di = 100 * (smooth(plus_dm) / (tr_s + 1e-10))
    minus_di = 100 * (smooth(minus_dm) / (tr_s + 1e-10))
    dx = 100 * ((plus_di - minus_di).abs() / (plus_di + minus_di + 1e-10))
    return _out(smooth(dx)), _out(plus_di), _out(minus_di)


def last_cross(a: list, b: list, within: int) -> tuple[str | None, int | None]:
    """The latest crossing of series a over/under series b in the last `within` bars: ('bullish'|'bearish', bars ago)."""
    n = len(a)
    for i in range(n - 1, max(0, n - within) - 1, -1):
        if i == 0 or None in (a[i], b[i], a[i - 1], b[i - 1]):
            continue
        if a[i - 1] <= b[i - 1] and a[i] > b[i]:
            return "bullish", n - 1 - i
        if a[i - 1] >= b[i - 1] and a[i] < b[i]:
            return "bearish", n - 1 - i
    return None, None
