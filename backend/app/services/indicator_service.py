import math
import time
import logging
from typing import Dict, List, Any, Optional
import numpy as np
import pandas as pd
import yfinance as yf

from ..services.yfinance_service import to_yf_symbol, get_from_cache, set_in_cache
from ..config import CACHE_TTL_HISTORY

logger = logging.getLogger(__name__)


def clean_val(v: Any) -> Optional[float]:
    """Safely convert numpy or float NaN/inf to None or rounded float."""
    if v is None:
        return None
    try:
        if pd.isna(v) or math.isnan(v) or math.isinf(v):
            return None
        return round(float(v), 4)
    except Exception:
        return None


def format_chart_timestamps(dt_index: pd.DatetimeIndex, interval: str) -> List[Any]:
    """
    Format DatetimeIndex for lightweight-charts:
    - Daily/weekly/monthly: 'YYYY-MM-DD'
    - Intraday (seconds, minutes, hours): Unix timestamp in seconds
    """
    is_intraday = any(interval.endswith(x) for x in ["s", "m", "h"])
    formatted = []
    for dt in dt_index:
        if is_intraday:
            formatted.append(int(dt.timestamp()))
        else:
            formatted.append(dt.strftime("%Y-%m-%d"))
    return formatted


def compute_all_indicators(df: pd.DataFrame, interval: str = "1d") -> Dict[str, Any]:
    """
    Vectorized calculation of comprehensive technical analysis indicators in Python.
    Designed for high institutional accuracy and direct consumption by AI agents and frontend charts.
    """
    if df.empty or len(df) < 5:
        return {
            "candles": [],
            "volumes": [],
            "indicators": {},
            "signals": {"summary": "NEUTRAL", "score": 50, "rsi": None, "current_price": None}
        }

    # Deduplicate and sort index
    if df.index.has_duplicates:
        df = df[~df.index.duplicated(keep="last")]
    df = df.sort_index()

    close = df["Close"]
    high = df["High"] if "High" in df.columns else close
    low = df["Low"] if "Low" in df.columns else close
    open_p = df["Open"] if "Open" in df.columns else close
    volume = df["Volume"] if "Volume" in df.columns else pd.Series(0, index=df.index)

    time_labels = format_chart_timestamps(df.index, interval)
    n = len(df)

    # 1. Candlestick & Volume series
    candles = []
    volumes = []
    for i in range(n):
        o = clean_val(open_p.iloc[i])
        h = clean_val(high.iloc[i])
        l = clean_val(low.iloc[i])
        c = clean_val(close.iloc[i])
        v = clean_val(volume.iloc[i])
        t = time_labels[i]
        if c is not None:
            candles.append({"time": t, "open": o or c, "high": h or c, "low": l or c, "close": c})
            volumes.append({"time": t, "value": v or 0, "color": "#089981" if (c >= (o or c)) else "#f23645"})

    indicators: Dict[str, Any] = {}

    # 2. Moving Averages (SMA, EMA, WMA, Hull MA)
    # SMAs
    sma20 = close.rolling(20, min_periods=1).mean()
    sma50 = close.rolling(50, min_periods=1).mean()
    sma200 = close.rolling(200, min_periods=1).mean()
    indicators["sma20"] = [{"time": time_labels[i], "value": clean_val(sma20.iloc[i])} for i in range(n) if clean_val(sma20.iloc[i]) is not None]
    indicators["sma50"] = [{"time": time_labels[i], "value": clean_val(sma50.iloc[i])} for i in range(n) if clean_val(sma50.iloc[i]) is not None]
    indicators["sma200"] = [{"time": time_labels[i], "value": clean_val(sma200.iloc[i])} for i in range(n) if clean_val(sma200.iloc[i]) is not None]

    # EMAs
    ema9 = close.ewm(span=9, adjust=False).mean()
    ema20 = close.ewm(span=20, adjust=False).mean()
    ema50 = close.ewm(span=50, adjust=False).mean()
    indicators["ema9"] = [{"time": time_labels[i], "value": clean_val(ema9.iloc[i])} for i in range(n) if clean_val(ema9.iloc[i]) is not None]
    indicators["ema20"] = [{"time": time_labels[i], "value": clean_val(ema20.iloc[i])} for i in range(n) if clean_val(ema20.iloc[i]) is not None]
    indicators["ema50"] = [{"time": time_labels[i], "value": clean_val(ema50.iloc[i])} for i in range(n) if clean_val(ema50.iloc[i]) is not None]

    # 3. RSI (14) with Wilder's Smoothing
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(com=13, adjust=False, min_periods=14).mean()
    avg_loss = loss.ewm(com=13, adjust=False, min_periods=14).mean()
    rs = avg_gain / (avg_loss + 1e-10)
    rsi_series = 100 - (100 / (1 + rs))
    indicators["rsi"] = [{"time": time_labels[i], "value": clean_val(rsi_series.iloc[i])} for i in range(n) if clean_val(rsi_series.iloc[i]) is not None]

    # 4. MACD (12, 26, 9)
    ema12 = close.ewm(span=12, adjust=False).mean()
    ema26 = close.ewm(span=26, adjust=False).mean()
    macd_line = ema12 - ema26
    macd_signal = macd_line.ewm(span=9, adjust=False).mean()
    macd_hist = macd_line - macd_signal
    macd_data = []
    for i in range(n):
        ml = clean_val(macd_line.iloc[i])
        ms = clean_val(macd_signal.iloc[i])
        mh = clean_val(macd_hist.iloc[i])
        if ml is not None:
            macd_data.append({"time": time_labels[i], "macd": ml, "signal": ms, "hist": mh})
    indicators["macd"] = macd_data

    # 5. Bollinger Bands (20, 2)
    bb_mid = sma20
    bb_std = close.rolling(20, min_periods=1).std()
    bb_upper = bb_mid + (bb_std * 2)
    bb_lower = bb_mid - (bb_std * 2)
    bb_data = []
    for i in range(n):
        u = clean_val(bb_upper.iloc[i])
        m = clean_val(bb_mid.iloc[i])
        l = clean_val(bb_lower.iloc[i])
        if m is not None:
            bb_data.append({"time": time_labels[i], "upper": u, "middle": m, "lower": l})
    indicators["bollinger"] = bb_data

    # 6. ATR (Average True Range, 14)
    prev_close = close.shift(1)
    tr1 = high - low
    tr2 = (high - prev_close).abs()
    tr3 = (low - prev_close).abs()
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    atr = tr.rolling(14, min_periods=1).mean()
    indicators["atr"] = [{"time": time_labels[i], "value": clean_val(atr.iloc[i])} for i in range(n) if clean_val(atr.iloc[i]) is not None]

    # 7. Stochastic Oscillator (%K, %D - 14, 3, 3)
    low14 = low.rolling(14, min_periods=1).min()
    high14 = high.rolling(14, min_periods=1).max()
    denom = high14 - low14
    denom = denom.replace(0, 1e-10)
    stoch_k = ((close - low14) / denom) * 100
    stoch_k_smooth = stoch_k.rolling(3, min_periods=1).mean()
    stoch_d = stoch_k_smooth.rolling(3, min_periods=1).mean()
    stoch_data = []
    for i in range(n):
        k = clean_val(stoch_k_smooth.iloc[i])
        d = clean_val(stoch_d.iloc[i])
        if k is not None:
            stoch_data.append({"time": time_labels[i], "k": k, "d": d})
    indicators["stochastic"] = stoch_data

    # 8. Williams %R (14)
    williams_r = ((high14 - close) / denom) * -100
    indicators["williams_r"] = [{"time": time_labels[i], "value": clean_val(williams_r.iloc[i])} for i in range(n) if clean_val(williams_r.iloc[i]) is not None]

    # 9. Supertrend (10, 3)
    hl2 = (high + low) / 2
    upper_band = hl2 + (3 * atr)
    lower_band = hl2 - (3 * atr)
    supertrend_vals = []
    in_uptrend = True
    for i in range(n):
        c = close.iloc[i]
        u = upper_band.iloc[i]
        l = lower_band.iloc[i]
        if i == 0:
            in_uptrend = True
            supertrend_vals.append(l)
        else:
            prev_st = supertrend_vals[-1]
            if in_uptrend:
                if c < l:
                    in_uptrend = False
                    supertrend_vals.append(u)
                else:
                    supertrend_vals.append(max(l, prev_st))
            else:
                if c > u:
                    in_uptrend = True
                    supertrend_vals.append(l)
                else:
                    supertrend_vals.append(min(u, prev_st))
    indicators["supertrend"] = [{"time": time_labels[i], "value": clean_val(supertrend_vals[i])} for i in range(n)]

    # 10. Volume Moving Average (20) & OBV
    vol_sma20 = volume.rolling(20, min_periods=1).mean()
    indicators["volume_sma20"] = [{"time": time_labels[i], "value": clean_val(vol_sma20.iloc[i])} for i in range(n) if clean_val(vol_sma20.iloc[i]) is not None]

    obv = (np.sign(delta.fillna(0)) * volume).cumsum()
    indicators["obv"] = [{"time": time_labels[i], "value": clean_val(obv.iloc[i])} for i in range(n) if clean_val(obv.iloc[i]) is not None]

    # 11. Consensus Signals & Scoring Engine
    last_close = clean_val(close.iloc[-1]) if n > 0 else None
    last_rsi = clean_val(rsi_series.iloc[-1]) if n > 0 else 50.0
    last_sma50 = clean_val(sma50.iloc[-1]) if n > 0 else None
    last_sma200 = clean_val(sma200.iloc[-1]) if n > 0 else None
    last_macd_hist = clean_val(macd_hist.iloc[-1]) if n > 0 else 0.0

    score = 50.0
    # RSI score contribution
    if last_rsi is not None:
        if last_rsi < 30:
            score += 15  # Oversold = potential buying opportunity
            rsi_cond = "Oversold"
        elif last_rsi > 70:
            score -= 15  # Overbought
            rsi_cond = "Overbought"
        elif last_rsi > 50:
            score += 5
            rsi_cond = "Bullish"
        else:
            score -= 5
            rsi_cond = "Bearish"
    else:
        rsi_cond = "Neutral"

    # Moving Average trend contribution
    if last_close and last_sma50:
        if last_close > last_sma50:
            score += 15
            ma_cond = "Above SMA50"
        else:
            score -= 15
            ma_cond = "Below SMA50"
        if last_sma200 and last_sma50 > last_sma200:
            score += 10  # Golden cross territory
    else:
        ma_cond = "Neutral"

    # MACD momentum contribution
    if last_macd_hist is not None:
        if last_macd_hist > 0:
            score += 10
            macd_cond = "Bullish Crossover"
        else:
            score -= 10
            macd_cond = "Bearish Divergence"
    else:
        macd_cond = "Neutral"

    # Bound score between 0 and 100
    score = max(5.0, min(95.0, round(score, 1)))

    if score >= 75:
        summary_signal = "STRONG BUY"
    elif score >= 58:
        summary_signal = "BUY"
    elif score <= 25:
        summary_signal = "STRONG SELL"
    elif score <= 42:
        summary_signal = "SELL"
    else:
        summary_signal = "NEUTRAL"

    signals = {
        "summary": summary_signal,
        "score": score,
        "rsi": last_rsi,
        "rsi_status": rsi_cond,
        "ma_status": ma_cond,
        "macd_status": macd_cond,
        "current_price": last_close
    }

    return {
        "candles": candles,
        "volumes": volumes,
        "indicators": indicators,
        "signals": signals
    }


def get_indicators_for_symbol(
    symbol: str,
    period: str = "6mo",
    interval: str = "1d",
    requested_indicators: Optional[List[str]] = None
) -> Dict[str, Any]:
    """
    High-level entrypoint: Fetches candles for symbol, computes technical indicators,
    and returns cached results. Ready for AI agents and UI clients.
    """
    sym = symbol.strip().upper()
    cache_key = f"ind_{sym}_{period}_{interval}"
    cached = get_from_cache(cache_key)
    if cached and cached.get("candles") and len(cached.get("candles", [])) > 0:
        return cached

    # Map intervals/periods for yfinance
    yf_sym = to_yf_symbol(sym)
    t = yf.Ticker(yf_sym)
    df = t.history(period=period, interval=interval)
    if df.empty and period != "1y":
        df = t.history(period="1y", interval="1d")

    data = compute_all_indicators(df, interval=interval)

    result = {
        "symbol": sym,
        "period": period,
        "interval": interval,
        "count": len(data["candles"]),
        "candles": data["candles"],
        "volumes": data["volumes"],
        "indicators": data["indicators"],
        "signals": data["signals"]
    }

    if data["candles"]:
        set_in_cache(cache_key, result, CACHE_TTL_HISTORY)

    return result
