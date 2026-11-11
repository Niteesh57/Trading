import pandas as pd
import numpy as np
import math
from typing import Dict, List, Any, Optional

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


# ============================================================================
# Vectorized Math Calculations for Indicators
# ============================================================================

def calc_alma(series: pd.Series, window: int = 9, offset: float = 0.85, sigma: float = 6.0) -> pd.Series:
    """Arnaud Legoux Moving Average (ALMA)."""
    m = math.floor(offset * (window - 1))
    s = window / sigma
    weights = np.exp(-((np.arange(window) - m) ** 2) / (2 * s * s))
    w_sum = weights.sum()
    normalized_weights = weights / w_sum

    def apply_alma(arr):
        if len(arr) < window:
            return np.nan
        return np.dot(arr, normalized_weights)

    return series.rolling(window=window, min_periods=window).apply(apply_alma, raw=True)


def calc_tema(series: pd.Series, window: int = 20) -> pd.Series:
    """Triple Exponential Moving Average (TEMA)."""
    ema1 = series.ewm(span=window, adjust=False, min_periods=1).mean()
    ema2 = ema1.ewm(span=window, adjust=False, min_periods=1).mean()
    ema3 = ema2.ewm(span=window, adjust=False, min_periods=1).mean()
    return 3 * ema1 - 3 * ema2 + ema3


def calc_adx(high: pd.Series, low: pd.Series, close: pd.Series, window: int = 14):
    """Average Directional Index (ADX) with +DI and -DI using Wilder smoothing."""
    prev_close = close.shift(1)
    prev_high = high.shift(1)
    prev_low = low.shift(1)

    tr1 = high - low
    tr2 = (high - prev_close).abs()
    tr3 = (low - prev_close).abs()
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)

    up_move = high - prev_high
    down_move = prev_low - low

    plus_dm = np.where((up_move > down_move) & (up_move > 0), up_move, 0.0)
    minus_dm = np.where((down_move > up_move) & (down_move > 0), down_move, 0.0)

    tr_smooth = pd.Series(tr).ewm(com=window - 1, adjust=False, min_periods=window).mean()
    plus_dm_smooth = pd.Series(plus_dm, index=high.index).ewm(com=window - 1, adjust=False, min_periods=window).mean()
    minus_dm_smooth = pd.Series(minus_dm, index=high.index).ewm(com=window - 1, adjust=False, min_periods=window).mean()

    plus_di = 100 * (plus_dm_smooth / (tr_smooth + 1e-10))
    minus_di = 100 * (minus_dm_smooth / (tr_smooth + 1e-10))
    dx = 100 * ((plus_di - minus_di).abs() / (plus_di + minus_di + 1e-10))
    adx = dx.ewm(com=window - 1, adjust=False, min_periods=window).mean()

    return adx, plus_di, minus_di


def calc_supertrend(high: pd.Series, low: pd.Series, close: pd.Series, atr: pd.Series, multiplier: float = 3.0):
    """Supertrend indicator with trailing stop bands and trend direction."""
    hl2 = (high + low) / 2.0
    basic_upper = hl2 + (multiplier * atr)
    basic_lower = hl2 - (multiplier * atr)

    n = len(close)
    final_upper = np.zeros(n)
    final_lower = np.zeros(n)
    trend = np.ones(n)  # 1 = Uptrend, -1 = Downtrend

    for i in range(1, n):
        # Final Upper Band
        if basic_upper.iloc[i] < final_upper[i - 1] or close.iloc[i - 1] > final_upper[i - 1]:
            final_upper[i] = basic_upper.iloc[i]
        else:
            final_upper[i] = final_upper[i - 1]

        # Final Lower Band
        if basic_lower.iloc[i] > final_lower[i - 1] or close.iloc[i - 1] < final_lower[i - 1]:
            final_lower[i] = basic_lower.iloc[i]
        else:
            final_lower[i] = final_lower[i - 1]

        # Trend direction
        if trend[i - 1] == 1:
            if close.iloc[i] < final_lower[i]:
                trend[i] = -1
            else:
                trend[i] = 1
        else:
            if close.iloc[i] > final_upper[i]:
                trend[i] = 1
            else:
                trend[i] = -1

    supertrend_vals = np.where(trend == 1, final_lower, final_upper)
    return pd.Series(supertrend_vals, index=close.index), pd.Series(trend, index=close.index)


def calc_ichimoku(high: pd.Series, low: pd.Series, close: pd.Series):
    """Ichimoku Kinko Hyo: Tenkan-sen, Kijun-sen, Senkou Span A/B, Chikou Span."""
    tenkan = (high.rolling(9, min_periods=1).max() + low.rolling(9, min_periods=1).min()) / 2.0
    kijun = (high.rolling(26, min_periods=1).max() + low.rolling(26, min_periods=1).min()) / 2.0
    senkou_a = ((tenkan + kijun) / 2.0).shift(26)
    senkou_b = ((high.rolling(52, min_periods=1).max() + low.rolling(52, min_periods=1).min()) / 2.0).shift(26)
    chikou = close.shift(-26)
    return tenkan, kijun, senkou_a, senkou_b, chikou


def calc_parabolic_sar(high: pd.Series, low: pd.Series, close: pd.Series, af_step: float = 0.02, af_max: float = 0.20):
    """Parabolic SAR (Stop and Reverse) with dynamic acceleration factor."""
    n = len(close)
    sar = np.zeros(n)
    if n < 2:
        return pd.Series(sar, index=close.index)

    is_rising = close.iloc[1] > close.iloc[0]
    af = af_step
    ep = high.iloc[0] if is_rising else low.iloc[0]
    sar[0] = low.iloc[0] if is_rising else high.iloc[0]

    for i in range(1, n):
        sar[i] = sar[i - 1] + af * (ep - sar[i - 1])

        if is_rising:
            if i >= 2:
                sar[i] = min(sar[i], low.iloc[i - 1], low.iloc[i - 2])
            else:
                sar[i] = min(sar[i], low.iloc[i - 1])

            if high.iloc[i] > ep:
                ep = high.iloc[i]
                af = min(af + af_step, af_max)

            if low.iloc[i] < sar[i]:
                is_rising = False
                sar[i] = ep
                ep = low.iloc[i]
                af = af_step
        else:
            if i >= 2:
                sar[i] = max(sar[i], high.iloc[i - 1], high.iloc[i - 2])
            else:
                sar[i] = max(sar[i], high.iloc[i - 1])

            if low.iloc[i] < ep:
                ep = low.iloc[i]
                af = min(af + af_step, af_max)

            if high.iloc[i] > sar[i]:
                is_rising = True
                sar[i] = ep
                ep = high.iloc[i]
                af = af_step

    return pd.Series(sar, index=close.index)


def calc_fibonacci_levels(high: pd.Series, low: pd.Series, close: pd.Series, lookback: int = 50):
    """Calculate key Fibonacci Retracement & Extension levels from recent swing high/low."""
    recent_h = high.iloc[-lookback:].max() if len(high) >= lookback else high.max()
    recent_l = low.iloc[-lookback:].min() if len(low) >= lookback else low.min()
    rng = recent_h - recent_l

    return {
        "swing_high": clean_val(recent_h),
        "swing_low": clean_val(recent_l),
        "fib_0": clean_val(recent_h),
        "fib_236": clean_val(recent_h - 0.236 * rng),
        "fib_382": clean_val(recent_h - 0.382 * rng),
        "fib_500": clean_val(recent_h - 0.500 * rng),
        "fib_618": clean_val(recent_h - 0.618 * rng),
        "fib_786": clean_val(recent_h - 0.786 * rng),
        "fib_100": clean_val(recent_l),
        "ext_1272": clean_val(recent_l - 0.272 * rng),
        "ext_1618": clean_val(recent_l - 0.618 * rng),
        "ext_2618": clean_val(recent_l - 1.618 * rng)
    }


def calc_pivot_points(high: pd.Series, low: pd.Series, close: pd.Series):
    """Calculate Classic, Camarilla, and Fibonacci Pivot Points from last completed session."""
    h = high.iloc[-1]
    l = low.iloc[-1]
    c = close.iloc[-1]
    rng = h - l
    pp = (h + l + c) / 3.0

    return {
        "standard": {
            "pp": clean_val(pp),
            "r1": clean_val(2 * pp - l),
            "s1": clean_val(2 * pp - h),
            "r2": clean_val(pp + rng),
            "s2": clean_val(pp - rng),
            "r3": clean_val(h + 2 * (pp - l)),
            "s3": clean_val(l - 2 * (h - pp))
        },
        "camarilla": {
            "h4": clean_val(c + rng * 1.1 / 2.0),
            "h3": clean_val(c + rng * 1.1 / 4.0),
            "l3": clean_val(c - rng * 1.1 / 4.0),
            "l4": clean_val(c - rng * 1.1 / 2.0)
        },
        "fibonacci": {
            "pp": clean_val(pp),
            "r1": clean_val(pp + 0.382 * rng),
            "r2": clean_val(pp + 0.618 * rng),
            "r3": clean_val(pp + 1.000 * rng),
            "s1": clean_val(pp - 0.382 * rng),
            "s2": clean_val(pp - 0.618 * rng),
            "s3": clean_val(pp - 1.000 * rng)
        }
    }


# ============================================================================
# Core Comprehensive Indicator Orchestration
# ============================================================================

def compute_technical_indicators(df: pd.DataFrame, interval: str = "1d") -> Dict[str, Any]:
    """
    Compute full suite of technical indicators:
    - Moving Averages: SMA (9, 20, 50, 100, 200), EMA (9, 20, 50, 200), WMA, DEMA, TEMA, Hull MA, ALMA, VWAP
    - Momentum/Oscillators: RSI, Stochastic, StochRSI, MACD, Williams %R, CCI, Momentum, ROC, Awesome Osc, Ultimate Osc, DPO
    - Volatility & Channels: Bollinger Bands (%B, Width), Keltner, Donchian, ATR, ADR, Historical Volatility (HV 30)
    - Trend: ADX (+DI, -DI), Supertrend, Ichimoku Cloud, Parabolic SAR
    - Volume: Volume 20 MA, OBV, Money Flow Index (MFI), Chaikin Money Flow (CMF)
    - Key Reference: Fibonacci levels & Pivot Points
    - Multi-Factor Consensus Scoring Signal
    """
    if df.empty:
        return {
            "candles": [],
            "volumes": [],
            "signals": {"summary": "NEUTRAL", "score": 50}
        }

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

    # 1. Moving Averages
    sma9_series = close.rolling(9, min_periods=1).mean()
    sma20_series = close.rolling(20, min_periods=1).mean()
    sma50_series = close.rolling(50, min_periods=1).mean()
    sma100_series = close.rolling(100, min_periods=1).mean() if n >= 20 else pd.Series(index=df.index, dtype=float)
    sma200_series = close.rolling(200, min_periods=1).mean() if n >= 40 else pd.Series(index=df.index, dtype=float)

    ema9_series = close.ewm(span=9, adjust=False, min_periods=1).mean()
    ema20_series = close.ewm(span=20, adjust=False, min_periods=1).mean()
    ema50_series = close.ewm(span=50, adjust=False, min_periods=1).mean()
    ema200_series = close.ewm(span=200, adjust=False, min_periods=1).mean() if n >= 40 else pd.Series(index=df.index, dtype=float)

    # DEMA & TEMA
    ema_of_ema = ema20_series.ewm(span=20, adjust=False, min_periods=1).mean()
    dema20_series = 2 * ema20_series - ema_of_ema
    tema20_series = calc_tema(close, 20)

    # WMA 20
    weights = np.arange(1, 21)
    wma20_series = close.rolling(20, min_periods=1).apply(lambda p: np.dot(p, weights[-len(p):]) / weights[-len(p):].sum(), raw=True)

    # Hull MA 20
    wma10 = close.rolling(10, min_periods=1).mean()
    diff_hma = 2 * wma10 - wma20_series
    hull_ma_series = diff_hma.rolling(int(math.sqrt(20)), min_periods=1).mean()

    # ALMA 9
    alma9_series = calc_alma(close, 9, 0.85, 6.0)

    # VWAP
    tp = (high + low + close) / 3.0
    cum_tp_vol = (tp * volume).cumsum()
    cum_vol = volume.cumsum()
    vwap_series = cum_tp_vol / (cum_vol + 1e-10)

    # 2. RSI & Stochastic RSI
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(com=13, adjust=False, min_periods=14).mean()
    avg_loss = loss.ewm(com=13, adjust=False, min_periods=14).mean()
    rs = avg_gain / (avg_loss + 1e-10)
    rsi_series = 100 - (100 / (1 + rs))

    # Stoch RSI
    rsi_low14 = rsi_series.rolling(14, min_periods=1).min()
    rsi_high14 = rsi_series.rolling(14, min_periods=1).max()
    stoch_rsi_raw = 100 * ((rsi_series - rsi_low14) / (rsi_high14 - rsi_low14 + 1e-10))
    stoch_rsi_k = stoch_rsi_raw.rolling(3, min_periods=1).mean()
    stoch_rsi_d = stoch_rsi_k.rolling(3, min_periods=1).mean()

    # Stochastic Oscillator
    low14 = low.rolling(14, min_periods=1).min()
    high14 = high.rolling(14, min_periods=1).max()
    stoch_k_raw = 100 * ((close - low14) / (high14 - low14 + 1e-10))
    stoch_k = stoch_k_raw.rolling(3, min_periods=1).mean()
    stoch_d = stoch_k.rolling(3, min_periods=1).mean()

    # Williams %R (14)
    williams_r_series = -100 * ((high14 - close) / (high14 - low14 + 1e-10))

    # Rate of Change (ROC 14)
    roc14_series = close.pct_change(periods=14) * 100.0

    # 3. Bollinger Bands & Volatility
    std20 = close.rolling(20, min_periods=1).std()
    bb_upper_series = sma20_series + (2.0 * std20)
    bb_lower_series = sma20_series - (2.0 * std20)
    bb_b_series = (close - bb_lower_series) / ((bb_upper_series - bb_lower_series) + 1e-10)
    bb_width_series = ((bb_upper_series - bb_lower_series) / (sma20_series + 1e-10)) * 100

    # ATR & ADR
    prev_close = close.shift(1)
    tr1 = high - low
    tr2 = (high - prev_close).abs()
    tr3 = (low - prev_close).abs()
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    atr_series = tr.rolling(14, min_periods=1).mean()
    adr_series = (high - low).rolling(14, min_periods=1).mean()

    # Historical Volatility (30 annualized %)
    log_ret = np.log(close / close.shift(1))
    hv30_series = log_ret.rolling(30, min_periods=5).std() * math.sqrt(252) * 100.0

    # Donchian & Keltner
    donchian_high = high.rolling(20, min_periods=1).max()
    donchian_low = low.rolling(20, min_periods=1).min()
    keltner_high = ema20_series + (2.0 * atr_series)
    keltner_low = ema20_series - (2.0 * atr_series)

    # 4. MACD & Oscillators
    ema12 = close.ewm(span=12, adjust=False, min_periods=1).mean()
    ema26 = close.ewm(span=26, adjust=False, min_periods=1).mean()
    macd_line = ema12 - ema26
    signal_line = macd_line.ewm(span=9, adjust=False, min_periods=1).mean()
    hist_series = macd_line - signal_line

    # Awesome Oscillator
    hl2 = (high + low) / 2.0
    ao_series = hl2.rolling(5, min_periods=1).mean() - hl2.rolling(34, min_periods=1).mean()

    # CCI (20)
    tp_sma = tp.rolling(20, min_periods=1).mean()
    tp_mad = tp.rolling(20, min_periods=1).apply(lambda x: np.mean(np.abs(x - np.mean(x))), raw=True)
    cci_series = (tp - tp_sma) / (0.015 * (tp_mad + 1e-10))

    # Momentum (10)
    mom_series = close - close.shift(10)

    # Detrended Price Oscillator (DPO 20)
    dpo_shift = int(20 / 2 + 1)
    dpo_series = close.shift(dpo_shift) - close.rolling(20, min_periods=1).mean().shift(dpo_shift)

    # 5. Trend: ADX, Supertrend, Ichimoku, Parabolic SAR
    adx_series, plus_di_series, minus_di_series = calc_adx(high, low, close, 14)
    st_vals, st_trend = calc_supertrend(high, low, close, atr_series, 3.0)
    tenkan_s, kijun_s, senkou_a_s, senkou_b_s, chikou_s = calc_ichimoku(high, low, close)
    psar_series = calc_parabolic_sar(high, low, close)

    # 6. Volume: OBV, MFI, CMF
    # OBV
    obv_diff = np.where(close > prev_close, volume, np.where(close < prev_close, -volume, 0))
    obv_series = pd.Series(obv_diff, index=close.index).cumsum()

    # MFI (14)
    mf = tp * volume
    pos_mf = np.where(tp > tp.shift(1), mf, 0.0)
    neg_mf = np.where(tp < tp.shift(1), mf, 0.0)
    pos_mf_sum = pd.Series(pos_mf, index=close.index).rolling(14, min_periods=1).sum()
    neg_mf_sum = pd.Series(neg_mf, index=close.index).rolling(14, min_periods=1).sum()
    mfr = pos_mf_sum / (neg_mf_sum + 1e-10)
    mfi_series = 100 - (100 / (1 + mfr))

    # CMF (20)
    mfm = ((close - low) - (high - close)) / ((high - low) + 1e-10)
    mfv = mfm * volume
    cmf_series = mfv.rolling(20, min_periods=1).sum() / (volume.rolling(20, min_periods=1).sum() + 1e-10)

    # Assemble series
    candles = []
    volumes = []
    rsi_list = []
    stoch_list = []
    stoch_rsi_list = []
    williams_r_list = []
    sma9_list = []
    sma20_list = []
    sma50_list = []
    sma100_list = []
    sma200_list = []
    ema9_list = []
    ema20_list = []
    ema50_list = []
    ema200_list = []
    dema20_list = []
    tema20_list = []
    wma20_list = []
    hull_ma_list = []
    alma9_list = []
    vwap_list = []
    bollinger_list = []
    bollinger_b_list = []
    bollinger_width_list = []
    macd_list = []
    atr_list = []
    adr_list = []
    awesome_osc_list = []
    cci_list = []
    momentum_list = []
    roc_list = []
    dpo_list = []
    adx_list = []
    supertrend_list = []
    ichimoku_list = []
    psar_list = []
    obv_list = []
    mfi_list = []
    cmf_list = []
    hv30_list = []
    donchian_list = []
    keltner_list = []

    def _safe_add(target: list, item: dict):
        if not target:
            target.append(item)
        elif target[-1]["time"] == item["time"]:
            target[-1] = item
        else:
            target.append(item)

    vol_ma20 = volume.rolling(20, min_periods=1).mean()

    for i in range(n):
        t = time_labels[i]
        c = clean_val(close.iloc[i])
        o = clean_val(open_p.iloc[i])
        h = clean_val(high.iloc[i])
        l = clean_val(low.iloc[i])
        v = clean_val(volume.iloc[i])

        if c is not None and o is not None and h is not None and l is not None:
            _safe_add(candles, {"time": t, "open": o, "high": h, "low": l, "close": c, "volume": v if v is not None else 0})
            is_up = c >= o
            _safe_add(volumes, {
                "time": t,
                "value": v if v is not None else 0,
                "color": "rgba(16, 185, 129, 0.45)" if is_up else "rgba(239, 68, 68, 0.45)",
                "ma": clean_val(vol_ma20.iloc[i])
            })

        # Moving Averages
        s9 = clean_val(sma9_series.iloc[i]); s20 = clean_val(sma20_series.iloc[i]); s50 = clean_val(sma50_series.iloc[i])
        s100 = clean_val(sma100_series.iloc[i]); s200 = clean_val(sma200_series.iloc[i])
        e9 = clean_val(ema9_series.iloc[i]); e20 = clean_val(ema20_series.iloc[i]); e50 = clean_val(ema50_series.iloc[i]); e200 = clean_val(ema200_series.iloc[i])
        de20 = clean_val(dema20_series.iloc[i]); te20 = clean_val(tema20_series.iloc[i]); w20 = clean_val(wma20_series.iloc[i])
        hma = clean_val(hull_ma_series.iloc[i]); alma = clean_val(alma9_series.iloc[i]); vwp = clean_val(vwap_series.iloc[i])

        if s9 is not None: _safe_add(sma9_list, {"time": t, "value": s9})
        if s20 is not None: _safe_add(sma20_list, {"time": t, "value": s20})
        if s50 is not None: _safe_add(sma50_list, {"time": t, "value": s50})
        if s100 is not None: _safe_add(sma100_list, {"time": t, "value": s100})
        if s200 is not None: _safe_add(sma200_list, {"time": t, "value": s200})
        if e9 is not None: _safe_add(ema9_list, {"time": t, "value": e9})
        if e20 is not None: _safe_add(ema20_list, {"time": t, "value": e20})
        if e50 is not None: _safe_add(ema50_list, {"time": t, "value": e50})
        if e200 is not None: _safe_add(ema200_list, {"time": t, "value": e200})
        if de20 is not None: _safe_add(dema20_list, {"time": t, "value": de20})
        if te20 is not None: _safe_add(tema20_list, {"time": t, "value": te20})
        if w20 is not None: _safe_add(wma20_list, {"time": t, "value": w20})
        if hma is not None: _safe_add(hull_ma_list, {"time": t, "value": hma})
        if alma is not None: _safe_add(alma9_list, {"time": t, "value": alma})
        if vwp is not None: _safe_add(vwap_list, {"time": t, "value": vwp})

        # Oscillators
        rv = clean_val(rsi_series.iloc[i])
        if rv is not None: _safe_add(rsi_list, {"time": t, "value": rv})

        sk = clean_val(stoch_k.iloc[i]); sd = clean_val(stoch_d.iloc[i])
        if sk is not None and sd is not None: _safe_add(stoch_list, {"time": t, "k": sk, "d": sd})

        srk = clean_val(stoch_rsi_k.iloc[i]); srd = clean_val(stoch_rsi_d.iloc[i])
        if srk is not None and srd is not None: _safe_add(stoch_rsi_list, {"time": t, "k": srk, "d": srd})

        wr = clean_val(williams_r_series.iloc[i])
        if wr is not None: _safe_add(williams_r_list, {"time": t, "value": wr})

        roc_v = clean_val(roc14_series.iloc[i])
        if roc_v is not None: _safe_add(roc_list, {"time": t, "value": roc_v})

        dpo_v = clean_val(dpo_series.iloc[i])
        if dpo_v is not None: _safe_add(dpo_list, {"time": t, "value": dpo_v})

        # MACD
        m_val = clean_val(macd_line.iloc[i]); sig_val = clean_val(signal_line.iloc[i]); h_val = clean_val(hist_series.iloc[i])
        if m_val is not None and sig_val is not None:
            _safe_add(macd_list, {
                "time": t, "macd": m_val, "signal": sig_val, "histogram": h_val,
                "color": "#10b981" if (h_val or 0) >= 0 else "#ef4444"
            })

        # Volatility & Channels
        b_up = clean_val(bb_upper_series.iloc[i]); b_mid = clean_val(sma20_series.iloc[i]); b_low = clean_val(bb_lower_series.iloc[i])
        if b_up is not None and b_mid is not None and b_low is not None:
            _safe_add(bollinger_list, {"time": t, "upper": b_up, "middle": b_mid, "lower": b_low})
        bb_b = clean_val(bb_b_series.iloc[i])
        if bb_b is not None: _safe_add(bollinger_b_list, {"time": t, "value": bb_b})
        bb_w = clean_val(bb_width_series.iloc[i])
        if bb_w is not None: _safe_add(bollinger_width_list, {"time": t, "value": bb_w})

        dh = clean_val(donchian_high.iloc[i]); dl = clean_val(donchian_low.iloc[i])
        if dh is not None and dl is not None:
            _safe_add(donchian_list, {"time": t, "upper": dh, "middle": round((dh + dl) / 2, 4), "lower": dl})

        kh = clean_val(keltner_high.iloc[i]); km = clean_val(ema20_series.iloc[i]); kl = clean_val(keltner_low.iloc[i])
        if kh is not None and km is not None and kl is not None:
            _safe_add(keltner_list, {"time": t, "upper": kh, "middle": km, "lower": kl})

        atr_v = clean_val(atr_series.iloc[i]); adr_v = clean_val(adr_series.iloc[i])
        if atr_v is not None: _safe_add(atr_list, {"time": t, "value": atr_v})
        if adr_v is not None: _safe_add(adr_list, {"time": t, "value": adr_v})

        hv_v = clean_val(hv30_series.iloc[i])
        if hv_v is not None: _safe_add(hv30_list, {"time": t, "value": hv_v})

        # Trend & Momentum Sub-charts
        ao_v = clean_val(ao_series.iloc[i])
        if ao_v is not None: _safe_add(awesome_osc_list, {"time": t, "value": ao_v})

        cci_v = clean_val(cci_series.iloc[i])
        if cci_v is not None: _safe_add(cci_list, {"time": t, "value": cci_v})

        mom_v = clean_val(mom_series.iloc[i])
        if mom_v is not None: _safe_add(momentum_list, {"time": t, "value": mom_v})

        # ADX
        adx_v = clean_val(adx_series.iloc[i]); pdi_v = clean_val(plus_di_series.iloc[i]); mdi_v = clean_val(minus_di_series.iloc[i])
        if adx_v is not None:
            _safe_add(adx_list, {"time": t, "adx": adx_v, "plus_di": pdi_v, "minus_di": mdi_v})

        # Supertrend
        st_v = clean_val(st_vals.iloc[i]); st_dir = int(st_trend.iloc[i])
        if st_v is not None:
            _safe_add(supertrend_list, {
                "time": t, "value": st_v, "trend": "UP" if st_dir == 1 else "DOWN",
                "color": "#10b981" if st_dir == 1 else "#ef4444"
            })

        # Ichimoku
        tk = clean_val(tenkan_s.iloc[i]); kj = clean_val(kijun_s.iloc[i]); sa = clean_val(senkou_a_s.iloc[i]); sb = clean_val(senkou_b_s.iloc[i])
        if tk is not None and kj is not None:
            _safe_add(ichimoku_list, {"time": t, "tenkan": tk, "kijun": kj, "senkou_a": sa, "senkou_b": sb})

        # Parabolic SAR
        ps = clean_val(psar_series.iloc[i])
        if ps is not None: _safe_add(psar_list, {"time": t, "value": ps})

        # Volume Flow
        ob = clean_val(obv_series.iloc[i])
        if ob is not None: _safe_add(obv_list, {"time": t, "value": ob})
        mf_v = clean_val(mfi_series.iloc[i])
        if mf_v is not None: _safe_add(mfi_list, {"time": t, "value": mf_v})
        cmf_v = clean_val(cmf_series.iloc[i])
        if cmf_v is not None: _safe_add(cmf_list, {"time": t, "value": cmf_v})

    # Fibonacci & Pivot Points
    fib_levels = calc_fibonacci_levels(high, low, close)
    pivot_points = calc_pivot_points(high, low, close)

    # Multi-Factor Consensus Scoring Engine (Section 4.7)
    curr_c = clean_val(close.iloc[-1])
    curr_rsi = clean_val(rsi_series.iloc[-1]) if not rsi_series.empty else None
    curr_sma20 = clean_val(sma20_series.iloc[-1]) if not sma20_series.empty else None
    curr_sma50 = clean_val(sma50_series.iloc[-1]) if not sma50_series.empty else None
    curr_sma200 = clean_val(sma200_series.iloc[-1]) if not sma200_series.empty and len(sma200_series) > 0 else None
    curr_macd = clean_val(macd_line.iloc[-1]) if not macd_line.empty else None
    curr_signal = clean_val(signal_line.iloc[-1]) if not signal_line.empty else None
    curr_hist = clean_val(hist_series.iloc[-1]) if not hist_series.empty else None
    curr_adx = clean_val(adx_series.iloc[-1]) if not adx_series.empty else None
    curr_st_trend = int(st_trend.iloc[-1]) if not st_trend.empty else 1
    curr_vol = clean_val(volume.iloc[-1]) or 0.0
    avg_vol = clean_val(vol_ma20.iloc[-1]) or 1.0

    score = 50.0

    # RSI (±15)
    rsi_status = "Neutral"
    if curr_rsi is not None:
        if curr_rsi <= 30:
            score += 15; rsi_status = "Oversold"
        elif curr_rsi >= 70:
            score -= 15; rsi_status = "Overbought"
        elif curr_rsi > 55:
            score += 5; rsi_status = "Bullish Momentum"
        elif curr_rsi < 45:
            score -= 5; rsi_status = "Bearish Momentum"

    # Moving Average Alignment (±15)
    ma_status = "Neutral"
    if curr_c and curr_sma20 and curr_sma50:
        if curr_c > curr_sma20 > curr_sma50:
            score += 15; ma_status = "Bullish Alignment (Price > SMA20 > SMA50)"
        elif curr_c < curr_sma20 < curr_sma50:
            score -= 15; ma_status = "Bearish Alignment (Price < SMA20 < SMA50)"
        elif curr_c > curr_sma20:
            score += 5; ma_status = "Above SMA20"
        else:
            score -= 5; ma_status = "Below SMA20"

    # Golden / Death Cross (±10)
    if curr_sma50 and curr_sma200:
        if curr_sma50 > curr_sma200:
            score += 10; ma_status += " | Golden Cross"
        else:
            score -= 10; ma_status += " | Death Cross"

    # MACD momentum (±10)
    macd_status = "Neutral"
    if curr_macd is not None and curr_signal is not None:
        if curr_macd > curr_signal:
            score += 10; macd_status = "Bullish Crossover" if (curr_hist and curr_hist > 0) else "Bullish"
        else:
            score -= 10; macd_status = "Bearish Crossover" if (curr_hist and curr_hist < 0) else "Bearish"

    # ADX trend confirmation (+5)
    if curr_adx is not None and curr_adx >= 25:
        score += 5

    # Supertrend direction (±10)
    if curr_st_trend == 1:
        score += 10
    else:
        score -= 10

    # Volume confirmation (+5)
    if curr_vol > avg_vol * 1.3:
        score += 5

    score = max(5.0, min(95.0, score))

    if score >= 75: summary_verdict = "STRONG BUY"
    elif score >= 60: summary_verdict = "BUY"
    elif score <= 25: summary_verdict = "STRONG SELL"
    elif score <= 40: summary_verdict = "SELL"
    else: summary_verdict = "HOLD"

    return {
        "candles": candles,
        "volumes": volumes,
        "rsi": rsi_list,
        "stoch": stoch_list,
        "stoch_rsi": stoch_rsi_list,
        "williams_r": williams_r_list,
        "sma9": sma9_list,
        "sma20": sma20_list,
        "sma50": sma50_list,
        "sma100": sma100_list,
        "sma200": sma200_list,
        "ema9": ema9_list,
        "ema20": ema20_list,
        "ema50": ema50_list,
        "ema200": ema200_list,
        "dema20": dema20_list,
        "tema20": tema20_list,
        "wma20": wma20_list,
        "hull_ma": hull_ma_list,
        "alma9": alma9_list,
        "vwap": vwap_list,
        "bollinger": bollinger_list,
        "bollinger_b": bollinger_b_list,
        "bollinger_width": bollinger_width_list,
        "macd": macd_list,
        "atr": atr_list,
        "adr": adr_list,
        "awesome_osc": awesome_osc_list,
        "cci": cci_list,
        "momentum": momentum_list,
        "roc": roc_list,
        "dpo": dpo_list,
        "adx": adx_list,
        "supertrend": supertrend_list,
        "ichimoku": ichimoku_list,
        "psar": psar_list,
        "obv": obv_list,
        "mfi": mfi_list,
        "cmf": cmf_list,
        "hv30": hv30_list,
        "donchian": donchian_list,
        "keltner": keltner_list,
        "fibonacci": fib_levels,
        "pivot_points": pivot_points,
        "signals": {
            "summary": summary_verdict,
            "score": round(score),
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
            "adx": curr_adx,
            "supertrend": "UP" if curr_st_trend == 1 else "DOWN",
            "atr": clean_val(atr_series.iloc[-1]) if not atr_series.empty else None,
            "adr": clean_val(adr_series.iloc[-1]) if not adr_series.empty else None,
        }
    }
