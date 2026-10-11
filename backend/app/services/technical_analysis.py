import pandas as pd
import numpy as np
import math
from typing import Dict, List, Any, Optional
from ..indicators.quant.valeyre_trend import compute_valeyre_trend

def clean_val(v):
    """Safely convert numpy or float nan/inf to None or rounded float."""
    if v is None:
        return None
    try:
        if pd.isna(v) or math.isnan(v) or math.isinf(v):
            return None
        return round(float(v), 4)
    except Exception:
        return None

def format_time_for_charts(dt_index: pd.DatetimeIndex, interval: str) -> List[Any]:
    """
    Format DatetimeIndex for TradingView Lightweight Charts:
    - Daily/weekly/monthly: 'YYYY-MM-DD'
    - Intraday (seconds, minutes, hours): Unix timestamp in seconds (integer)
    """
    is_intraday = any(interval.endswith(x) for x in ['s', 'm', 'h'])
    formatted = []
    for dt in dt_index:
        if is_intraday:
            formatted.append(int(dt.timestamp()))
        else:
            formatted.append(dt.strftime("%Y-%m-%d"))
    return formatted

def compute_technical_indicators(df: pd.DataFrame, interval: str = "1d") -> Dict[str, Any]:
    """
    Compute comprehensive technical analysis indicators:
    - Candlestick OHLCV series
    - RSI (14)
    - Moving Averages (SMA 20, 50, 200, EMA 20, DEMA, WMA, Hull MA)
    - Bollinger Bands (20, 2), %b, BandWidth
    - MACD (12, 26, 9)
    - ATR (Average True Range), ADR (Average Daily Range)
    - Awesome Oscillator, CCI, Momentum
    - Donchian Channels, Keltner Channels
    - Volume 20-period MA & Net Volume
    - Technical summary gauge & signals
    """
    if df.empty or len(df) < 5:
        return {
            "candles": [],
            "volumes": [],
            "valeyre_trend": compute_valeyre_trend(pd.Series(dtype=float), period=112),
            "rsi": [],
            "sma20": [],
            "sma50": [],
            "sma200": [],
            "ema20": [],
            "wma20": [],
            "dema20": [],
            "hull_ma": [],
            "bollinger": [],
            "bollinger_b": [],
            "bollinger_width": [],
            "macd": [],
            "atr": [],
            "adr": [],
            "awesome_osc": [],
            "cci": [],
            "momentum": [],
            "donchian": [],
            "keltner": [],
            "signals": {
                "summary": "NEUTRAL",
                "score": 50,
                "rsi_status": "Neutral",
                "ma_status": "Neutral",
                "macd_status": "Neutral",
                "current_price": None,
            }
        }

    # Ensure index is sorted and strictly deduplicated
    if df.index.has_duplicates:
        df = df[~df.index.duplicated(keep='last')]
    df = df.sort_index()

    close = df['Close']
    high = df['High'] if 'High' in df.columns else close
    low = df['Low'] if 'Low' in df.columns else close
    open_p = df['Open'] if 'Open' in df.columns else close
    volume = df['Volume'] if 'Volume' in df.columns else pd.Series(0, index=df.index)

    time_labels = format_time_for_charts(df.index, interval)
    n = len(df)

    # 1. RSI (14) with Wilder's smoothing
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(com=13, adjust=False, min_periods=14).mean()
    avg_loss = loss.ewm(com=13, adjust=False, min_periods=14).mean()
    rs = avg_gain / (avg_loss + 1e-10)
    rsi_series = 100 - (100 / (1 + rs))

    # 2. Moving Averages
    sma20_series = close.rolling(window=20, min_periods=1).mean()
    sma50_series = close.rolling(window=50, min_periods=1).mean()
    sma200_series = close.rolling(window=200, min_periods=1).mean() if n >= 50 else pd.Series(index=df.index, dtype=float)
    ema20_series = close.ewm(span=20, adjust=False, min_periods=1).mean()

    # DEMA (Double EMA 20) = 2 * EMA20 - EMA(EMA20)
    ema_of_ema = ema20_series.ewm(span=20, adjust=False, min_periods=1).mean()
    dema20_series = 2 * ema20_series - ema_of_ema

    # WMA 20 (Weighted Moving Average)
    weights = np.arange(1, 21)
    w_sum = weights.sum()
    wma20_series = close.rolling(20, min_periods=1).apply(lambda p: np.dot(p, weights[-len(p):]) / weights[-len(p):].sum(), raw=True)

    # Hull MA 20 = WMA(2*WMA(n/2) - WMA(n), sqrt(n))
    wma10 = close.rolling(10, min_periods=1).mean()
    diff_hma = 2 * wma10 - wma20_series
    hull_ma_series = diff_hma.rolling(int(math.sqrt(20)), min_periods=1).mean()

    # 3. Bollinger Bands (20, 2)
    std20 = close.rolling(window=20, min_periods=1).std()
    bb_upper_series = sma20_series + (2.0 * std20)
    bb_lower_series = sma20_series - (2.0 * std20)
    bb_b_series = (close - bb_lower_series) / ((bb_upper_series - bb_lower_series) + 1e-10)
    bb_width_series = ((bb_upper_series - bb_lower_series) / (sma20_series + 1e-10)) * 100

    # 4. MACD (12, 26, 9)
    ema12 = close.ewm(span=12, adjust=False, min_periods=1).mean()
    ema26 = close.ewm(span=26, adjust=False, min_periods=1).mean()
    macd_line = ema12 - ema26
    signal_line = macd_line.ewm(span=9, adjust=False, min_periods=1).mean()
    hist_series = macd_line - signal_line

    # 5. True Range & ATR (14)
    prev_close = close.shift(1)
    tr1 = high - low
    tr2 = (high - prev_close).abs()
    tr3 = (low - prev_close).abs()
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    atr_series = tr.rolling(window=14, min_periods=1).mean()

    # ADR (Average Daily Range 14)
    adr_series = (high - low).rolling(window=14, min_periods=1).mean()

    # 6. Awesome Oscillator = SMA5(HL2) - SMA34(HL2)
    hl2 = (high + low) / 2
    ao_series = hl2.rolling(window=5, min_periods=1).mean() - hl2.rolling(window=34, min_periods=1).mean()

    # 7. Commodity Channel Index (CCI 20)
    tp = (high + low + close) / 3
    tp_sma = tp.rolling(20, min_periods=1).mean()
    tp_mad = tp.rolling(20, min_periods=1).apply(lambda x: np.mean(np.abs(x - np.mean(x))), raw=True)
    cci_series = (tp - tp_sma) / (0.015 * (tp_mad + 1e-10))

    # 8. Momentum (10)
    mom_series = close - close.shift(10)

    # 9. Donchian Channels (20)
    donchian_high = high.rolling(20, min_periods=1).max()
    donchian_low = low.rolling(20, min_periods=1).min()

    # 10. Keltner Channels (20, 2)
    keltner_mid = ema20_series
    keltner_high = keltner_mid + (2.0 * atr_series)
    keltner_low = keltner_mid - (2.0 * atr_series)

    # 11. Volume MA
    vol_ma20_series = volume.rolling(window=20, min_periods=1).mean()

    # Assemble series
    candles = []
    volumes = []
    rsi_list = []
    sma20_list = []
    sma50_list = []
    sma200_list = []
    ema20_list = []
    wma20_list = []
    dema20_list = []
    hull_ma_list = []
    bollinger_list = []
    bollinger_b_list = []
    bollinger_width_list = []
    macd_list = []
    atr_list = []
    adr_list = []
    awesome_osc_list = []
    cci_list = []
    momentum_list = []
    donchian_list = []
    keltner_list = []

    def _safe_add(target: list, item: dict):
        if not target:
            target.append(item)
        elif target[-1]["time"] == item["time"]:
            target[-1] = item
        else:
            target.append(item)

    for i in range(n):
        t = time_labels[i]
        c = clean_val(close.iloc[i])
        o = clean_val(open_p.iloc[i])
        h = clean_val(high.iloc[i])
        l = clean_val(low.iloc[i])
        v = clean_val(volume.iloc[i])

        if c is not None and o is not None and h is not None and l is not None:
            _safe_add(candles, {
                "time": t,
                "open": o,
                "high": h,
                "low": l,
                "close": c
            })

            is_up = c >= o
            _safe_add(volumes, {
                "time": t,
                "value": v if v is not None else 0,
                "color": "rgba(16, 185, 129, 0.45)" if is_up else "rgba(239, 68, 68, 0.45)",
                "ma": clean_val(vol_ma20_series.iloc[i])
            })

        # Overlays
        s20 = clean_val(sma20_series.iloc[i])
        if s20 is not None: _safe_add(sma20_list, {"time": t, "value": s20})

        s50 = clean_val(sma50_series.iloc[i])
        if s50 is not None: _safe_add(sma50_list, {"time": t, "value": s50})

        if len(sma200_series) > i:
            s200 = clean_val(sma200_series.iloc[i])
            if s200 is not None: _safe_add(sma200_list, {"time": t, "value": s200})

        e20 = clean_val(ema20_series.iloc[i])
        if e20 is not None: _safe_add(ema20_list, {"time": t, "value": e20})

        w20 = clean_val(wma20_series.iloc[i])
        if w20 is not None: _safe_add(wma20_list, {"time": t, "value": w20})

        de20 = clean_val(dema20_series.iloc[i])
        if de20 is not None: _safe_add(dema20_list, {"time": t, "value": de20})

        hma = clean_val(hull_ma_series.iloc[i])
        if hma is not None: _safe_add(hull_ma_list, {"time": t, "value": hma})

        # Bollinger
        b_up = clean_val(bb_upper_series.iloc[i])
        b_mid = clean_val(sma20_series.iloc[i])
        b_low = clean_val(bb_lower_series.iloc[i])
        if b_up is not None and b_mid is not None and b_low is not None:
            _safe_add(bollinger_list, {"time": t, "upper": b_up, "middle": b_mid, "lower": b_low})

        bb_b = clean_val(bb_b_series.iloc[i])
        if bb_b is not None: _safe_add(bollinger_b_list, {"time": t, "value": bb_b})

        bb_w = clean_val(bb_width_series.iloc[i])
        if bb_w is not None: _safe_add(bollinger_width_list, {"time": t, "value": bb_w})

        # Donchian
        dh = clean_val(donchian_high.iloc[i])
        dl = clean_val(donchian_low.iloc[i])
        if dh is not None and dl is not None:
            _safe_add(donchian_list, {"time": t, "upper": dh, "middle": round((dh + dl) / 2, 4), "lower": dl})

        # Keltner
        kh = clean_val(keltner_high.iloc[i])
        km = clean_val(keltner_mid.iloc[i])
        kl = clean_val(keltner_low.iloc[i])
        if kh is not None and km is not None and kl is not None:
            _safe_add(keltner_list, {"time": t, "upper": kh, "middle": km, "lower": kl})

        # Sub-charts
        rv = clean_val(rsi_series.iloc[i])
        if rv is not None: _safe_add(rsi_list, {"time": t, "value": rv})

        m_val = clean_val(macd_line.iloc[i])
        sig_val = clean_val(signal_line.iloc[i])
        h_val = clean_val(hist_series.iloc[i])
        if m_val is not None and sig_val is not None:
            _safe_add(macd_list, {
                "time": t,
                "macd": m_val,
                "signal": sig_val,
                "histogram": h_val,
                "color": "#10b981" if (h_val or 0) >= 0 else "#ef4444"
            })

        atr_val = clean_val(atr_series.iloc[i])
        if atr_val is not None: _safe_add(atr_list, {"time": t, "value": atr_val})

        adr_val = clean_val(adr_series.iloc[i])
        if adr_val is not None: _safe_add(adr_list, {"time": t, "value": adr_val})

        ao_val = clean_val(ao_series.iloc[i])
        if ao_val is not None: _safe_add(awesome_osc_list, {"time": t, "value": ao_val})

        cci_val = clean_val(cci_series.iloc[i])
        if cci_val is not None: _safe_add(cci_list, {"time": t, "value": cci_val})

        mom_val = clean_val(mom_series.iloc[i])
        if mom_val is not None: _safe_add(momentum_list, {"time": t, "value": mom_val})

    # Summary Signals
    curr_c = clean_val(close.iloc[-1])
    curr_rsi = clean_val(rsi_series.iloc[-1]) if not rsi_series.empty else None
    curr_sma20 = clean_val(sma20_series.iloc[-1]) if not sma20_series.empty else None
    curr_sma50 = clean_val(sma50_series.iloc[-1]) if not sma50_series.empty else None
    curr_sma200 = clean_val(sma200_series.iloc[-1]) if not sma200_series.empty and len(sma200_series) > 0 else None
    curr_macd = clean_val(macd_line.iloc[-1]) if not macd_line.empty else None
    curr_signal = clean_val(signal_line.iloc[-1]) if not signal_line.empty else None
    curr_hist = clean_val(hist_series.iloc[-1]) if not hist_series.empty else None
    curr_atr = clean_val(atr_series.iloc[-1]) if not atr_series.empty else None
    curr_adr = clean_val(adr_series.iloc[-1]) if not adr_series.empty else None

    score = 50
    rsi_status = "Neutral"
    if curr_rsi is not None:
        if curr_rsi >= 70:
            rsi_status = "Overbought"
            score -= 15
        elif curr_rsi <= 30:
            rsi_status = "Oversold"
            score += 15
        elif curr_rsi > 55:
            rsi_status = "Bullish Momentum"
            score += 10
        elif curr_rsi < 45:
            rsi_status = "Bearish Momentum"
            score -= 10

    ma_status = "Neutral"
    if curr_c and curr_sma20 and curr_sma50:
        if curr_c > curr_sma20 > curr_sma50:
            ma_status = "Bullish Alignment (Price > SMA20 > SMA50)"
            score += 15
        elif curr_c < curr_sma20 < curr_sma50:
            ma_status = "Bearish Alignment (Price < SMA20 < SMA50)"
            score -= 15
        elif curr_c > curr_sma20:
            ma_status = "Short-Term Bullish (Above SMA20)"
            score += 5
        else:
            ma_status = "Short-Term Bearish (Below SMA20)"
            score -= 5

    if curr_sma50 and curr_sma200:
        if curr_sma50 > curr_sma200:
            ma_status += " | Golden Cross"
            score += 10
        else:
            ma_status += " | Death Cross"
            score -= 10

    macd_status = "Neutral"
    if curr_macd is not None and curr_signal is not None:
        if curr_macd > curr_signal:
            macd_status = "Bullish Crossover" if (curr_hist and curr_hist > 0) else "Bullish"
            score += 10
        else:
            macd_status = "Bearish Crossover" if (curr_hist and curr_hist < 0) else "Bearish"
            score -= 10

    score = max(5, min(95, score))
    if score >= 75: summary_verdict = "STRONG BUY"
    elif score >= 60: summary_verdict = "BUY"
    elif score <= 25: summary_verdict = "STRONG SELL"
    elif score <= 40: summary_verdict = "SELL"
    else: summary_verdict = "HOLD"

    valeyre_trend = compute_valeyre_trend(close, period=112)

    return {
        "candles": candles,
        "volumes": volumes,
        "valeyre_trend": valeyre_trend,
        "rsi": rsi_list,
        "sma20": sma20_list,
        "sma50": sma50_list,
        "sma200": sma200_list,
        "ema20": ema20_list,
        "wma20": wma20_list,
        "dema20": dema20_list,
        "hull_ma": hull_ma_list,
        "bollinger": bollinger_list,
        "bollinger_b": bollinger_b_list,
        "bollinger_width": bollinger_width_list,
        "macd": macd_list,
        "atr": atr_list,
        "adr": adr_list,
        "awesome_osc": awesome_osc_list,
        "cci": cci_list,
        "momentum": momentum_list,
        "donchian": donchian_list,
        "keltner": keltner_list,
        "signals": {
            "summary": summary_verdict,
            "score": score,
            "valeyre_phi": valeyre_trend.get("phi", 0.0),
            "valeyre_regime": valeyre_trend.get("regime", "NEUTRAL"),
            "valeyre_weight_pct": valeyre_trend.get("weight_percent", 0.0),
            "valeyre_theoretical_sharpe": valeyre_trend.get("theoretical_sharpe", 1.25),
            "rsi_value": curr_rsi,
            "rsi_status": rsi_status,
            "ma_status": ma_status,
            "macd_status": macd_status,
            "current_price": curr_c,
            "sma20": curr_sma20,
            "sma50": curr_sma50,
            "sma200": curr_sma200,
            "macd": curr_macd,
            "macd_signal": curr_signal,
            "macd_hist": curr_hist,
            "atr": curr_atr,
            "adr": curr_adr,
        }
    }
