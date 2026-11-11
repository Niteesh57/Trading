import time
import math
import logging
import threading
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional
import pandas as pd
import numpy as np
import yfinance as yf

from .yfinance_service import clean_val, sanitize_for_json
from ..db.database import get_stocks_by_tier, get_stock_profiles

logger = logging.getLogger(__name__)

CACHE_TTL_SCANNER = 60  # seconds

# Core momentum universe of highly liquid US growth, mega-cap & day-trading favorites
DEFAULT_MOMENTUM_UNIVERSE = [
    # Mega-Cap Tech & Semis
    "NVDA", "AAPL", "MSFT", "AMZN", "META", "GOOGL", "TSLA", "AVGO", "AMD", "QCOM", "ARM", "MU", "INTC", "SMCI",
    # High-Beta & Growth Momentum
    "PLTR", "COIN", "MSTR", "HOOD", "SOFI", "UBER", "ABNB", "NFLX", "SNOW", "SHOP", "DKNG", "CRWD", "PANW",
    # Liquid Market Leaders & Cyclicals
    "LLY", "JPM", "V", "MA", "BA", "CAT", "DIS", "XOM", "CVX", "BABA", "NIO",
    # Index Benchmark
    "SPY", "QQQ", "IWM"
]

def calculate_stock_momentum(
    symbol: str,
    df_sym: pd.DataFrame,
    prev_date,
    today_date,
    spy_change_pct: float = 0.0,
    profile_info: Optional[Dict[str, Any]] = None
) -> Optional[Dict[str, Any]]:
    """
    Compute Gap %, RVOL, VWAP position, ORB status, Relative Strength, and Composite Momentum Score
    for a single symbol using 1-minute intraday bars.
    """
    if df_sym is None or df_sym.empty:
        return None

    clean_sub = df_sym.dropna(subset=["Close"])
    if clean_sub.empty:
        return None

    # Separate into yesterday's session and today's session
    dates = pd.Series(clean_sub.index.date)
    unique_dates = dates.unique()
    if len(unique_dates) < 2:
        # Fallback if only 1 day available
        prev_bars = clean_sub.iloc[:30]
        today_bars = clean_sub.iloc[30:] if len(clean_sub) > 30 else clean_sub
    else:
        prev_bars = clean_sub[clean_sub.index.date == prev_date]
        today_bars = clean_sub[clean_sub.index.date == today_date]

    if prev_bars.empty or today_bars.empty:
        return None

    try:
        prev_close = float(prev_bars["Close"].iloc[-1])
        today_open = float(today_bars["Open"].iloc[0])
        curr_price = float(today_bars["Close"].iloc[-1])
        day_high = float(today_bars["High"].max())
        day_low = float(today_bars["Low"].min())
    except Exception:
        return None

    if any(math.isnan(x) or math.isinf(x) for x in [prev_close, today_open, curr_price, day_high, day_low]):
        return None

    if prev_close <= 0 or today_open <= 0 or curr_price <= 0:
        return None

    # 1. Price Changes & Gap
    gap_pct = ((today_open - prev_close) / prev_close) * 100.0
    change_pct = ((curr_price - prev_close) / prev_close) * 100.0
    intraday_pct = ((curr_price - today_open) / today_open) * 100.0

    # 2. VWAP (Volume Weighted Average Price)
    tp = (today_bars["High"] + today_bars["Low"] + today_bars["Close"]) / 3.0
    vol = today_bars["Volume"]
    cum_vol = float(vol.sum())

    if cum_vol > 0:
        vwap = float((tp * vol).sum() / cum_vol)
    else:
        vwap = curr_price

    vwap_pos_pct = ((curr_price - vwap) / vwap) * 100.0 if vwap > 0 else 0.0
    is_above_vwap = curr_price >= vwap

    # 3. Opening Range Breakout (ORB: first 15 bars / minutes)
    orb_period_bars = min(15, len(today_bars))
    orb_bars = today_bars.iloc[:orb_period_bars]
    orb_high = float(orb_bars["High"].max())
    orb_low = float(orb_bars["Low"].min())

    if curr_price > orb_high:
        orb_status = "BULLISH BREAKOUT"
        orb_badge = "Breakout Above High"
        orb_color = "var(--gain-text)"
    elif curr_price < orb_low:
        orb_status = "BEARISH BREAKDOWN"
        orb_badge = "Breakdown Below Low"
        orb_color = "var(--loss-text)"
    else:
        orb_status = "INSIDE RANGE"
        orb_badge = "Consolidating Inside ORB"
        orb_color = "var(--text-muted)"

    # 4. Relative Volume (RVOL)
    # Total bars in regular US session is 390 (9:30 AM to 4:00 PM)
    bar_count = len(today_bars)
    session_fraction = max(0.05, min(1.0, bar_count / 390.0))

    # Approximate expected volume from yesterday's total volume or historical average
    prev_day_vol = float(prev_bars["Volume"].sum())
    expected_vol = max(1000.0, prev_day_vol * session_fraction)
    rvol = round(float(cum_vol / expected_vol), 2) if expected_vol > 0 else 1.0
    rvol = max(0.1, min(15.0, rvol))

    # 5. Relative Strength vs SPY
    relative_strength = round(change_pct - spy_change_pct, 2)

    # 6. Composite Momentum Score (1.0 to 10.0 scale)
    # Components:
    # - Base score = 5.0
    # - RVOL contribution: up to +2.5 (if rvol > 1.2) or -1.5 (if rvol < 0.7)
    # - Gap % contribution: up to +2.0 (if gap > 1.5%)
    # - VWAP position: +1.5 if above VWAP, -1.5 if below
    # - ORB breakout: +1.5 if Bullish Breakout, -1.0 if Breakdown
    score = 5.0

    # RVOL weighting
    if rvol >= 2.5:
        score += 2.5
    elif rvol >= 1.5:
        score += 1.5
    elif rvol >= 1.1:
        score += 0.8
    elif rvol < 0.6:
        score -= 1.0

    # Gap % weighting
    if gap_pct >= 3.0:
        score += 1.8
    elif gap_pct >= 1.0:
        score += 1.0
    elif gap_pct <= -2.5:
        score -= 1.2

    # VWAP weighting
    if is_above_vwap and vwap_pos_pct >= 0.5:
        score += 1.5
    elif is_above_vwap:
        score += 0.8
    elif not is_above_vwap and vwap_pos_pct <= -0.5:
        score -= 1.4
    else:
        score -= 0.6

    # ORB weighting
    if orb_status == "BULLISH BREAKOUT":
        score += 1.5
    elif orb_status == "BEARISH BREAKDOWN":
        score -= 1.3

    # Clamping between 1.0 and 10.0
    composite_score = round(max(1.0, min(10.0, score)), 1)

    # Momentum Category Badge
    if composite_score >= 8.5:
        category = "HIGH MOMENTUM"
        signal = "STRONG BUY SETUP"
    elif composite_score >= 7.0:
        category = "BULLISH ACCUMULATION"
        signal = "MOMENTUM BUY"
    elif composite_score >= 4.5:
        category = "NEUTRAL / CHOP"
        signal = "WATCH"
    elif composite_score >= 3.0:
        category = "WEAKNESS"
        signal = "BEARISH BIAS"
    else:
        category = "HEAVY SELLING"
        signal = "SHORT / AVOID"

    profile = profile_info or {}

    return {
        "symbol": symbol,
        "name": profile.get("name") or symbol,
        "sector": profile.get("sector") or "Technology",
        "current_price": round(curr_price, 2),
        "previous_close": round(prev_close, 2),
        "open_price": round(today_open, 2),
        "day_high": round(day_high, 2),
        "day_low": round(day_low, 2),
        "price_change": round(curr_price - prev_close, 2),
        "price_change_pct": round(change_pct, 2),
        "gap_pct": round(gap_pct, 2),
        "intraday_pct": round(intraday_pct, 2),
        "volume": int(cum_vol),
        "rvol": rvol,
        "vwap": round(vwap, 2),
        "vwap_position_pct": round(vwap_pos_pct, 2),
        "is_above_vwap": is_above_vwap,
        "orb_high": round(orb_high, 2),
        "orb_low": round(orb_low, 2),
        "orb_status": orb_status,
        "orb_badge": orb_badge,
        "relative_strength_vs_spy": relative_strength,
        "momentum_score": composite_score,
        "category": category,
        "signal": signal,
        "logo_url": f"https://assets.parqet.com/logos/symbol/{symbol}?format=png",
    }


# One cached result serves /morning, /rvol and /breakouts (each just takes its own slice).
# The lock makes simultaneous requests share a single Yahoo download instead of starting one each.
_FULL_LIMIT = 100
_SCAN_LOCK = threading.Lock()
_scan_cache: Dict[str, Any] = {"payload": None, "at": 0.0}


def get_morning_scanner_data(limit: int = 35, force_refresh: bool = False) -> Dict[str, Any]:
    """Morning scanner results. Runs only when someone asks for it; cached for CACHE_TTL_SCANNER seconds."""
    with _SCAN_LOCK:
        fresh = time.time() - _scan_cache["at"] < CACHE_TTL_SCANNER
        if _scan_cache["payload"] is None or force_refresh or not fresh:
            payload = _compute_morning_scanner(_FULL_LIMIT)
            if payload.get("stocks"):  # never cache a failed/empty result
                _scan_cache["payload"] = payload
                _scan_cache["at"] = time.time()
            else:
                return payload
        payload = _scan_cache["payload"]
    return {**payload, "stocks": payload["stocks"][:limit]}

def _compute_morning_scanner(limit: int = 35) -> Dict[str, Any]:
    """
    Fetch 1-minute intraday data across the momentum universe and calculate complete
    gap %, RVOL, VWAP position, ORB breakout status, and composite rank scores.
    """
    # Build active universe: DEFAULT_MOMENTUM_UNIVERSE + Top mega caps from local DB
    universe = list(DEFAULT_MOMENTUM_UNIVERSE)
    try:
        db_res = get_stocks_by_tier("MEGA", limit=25)
        for s in db_res.get("stocks", []):
            sym = s.get("symbol", "").upper().replace(".", "-")
            if sym and sym not in universe:
                universe.append(sym)
    except Exception as e:
        logger.debug(f"Local DB universe augmentation error: {e}")

    # Ensure clean symbols
    universe = [s.replace(".", "-") for s in universe if s]

    # Fetch 2-day 1-minute bars in parallel
    try:
        df_all = yf.download(
            universe,
            period="2d",
            interval="1m",
            group_by="ticker",
            threads=True,
            progress=False
        )
    except Exception as e:
        logger.error(f"Error downloading intraday bars for scanner: {e}")
        return {
            "timestamp": int(time.time()),
            "total_scanned": 0,
            "stocks": [],
            "summary": {},
            "error": str(e)
        }

    if df_all is None or df_all.empty:
        return {
            "timestamp": int(time.time()),
            "total_scanned": 0,
            "stocks": [],
            "summary": {},
            "error": "No intraday bar data available from market provider"
        }

    # Extract dates
    dates = pd.Series(df_all.index.date).unique()
    if len(dates) == 0:
        return {"timestamp": int(time.time()), "total_scanned": 0, "stocks": [], "summary": {}}

    prev_date = dates[0] if len(dates) >= 2 else dates[0]
    today_date = dates[-1]

    # Calculate SPY benchmark change % first
    spy_change = 0.0
    if "SPY" in universe:
        try:
            spy_sub = df_all["SPY"].dropna(subset=["Close"])
            spy_prev = spy_sub[spy_sub.index.date == prev_date]
            spy_today = spy_sub[spy_sub.index.date == today_date]
            if not spy_prev.empty and not spy_today.empty:
                s_pc = float(spy_prev["Close"].iloc[-1])
                s_cur = float(spy_today["Close"].iloc[-1])
                spy_change = ((s_cur - s_pc) / s_pc) * 100.0
        except Exception:
            spy_change = 0.0

    results: List[Dict[str, Any]] = []

    # One query for all profiles instead of one per symbol.
    try:
        profiles = get_stock_profiles(universe)
    except Exception as e:
        logger.warning(f"Scanner profile lookup failed: {e}")
        profiles = {}

    for sym in universe:
        if sym in ("SPY", "QQQ", "IWM"):
            continue  # Keep indices out of individual stock rankings

        try:
            if hasattr(df_all.columns, "levels") and sym in df_all.columns.levels[0]:
                df_sym = df_all[sym]
            elif sym in df_all:
                df_sym = df_all[sym]
            else:
                continue

            profile = profiles.get(sym)
            calc = calculate_stock_momentum(sym, df_sym, prev_date, today_date, spy_change, profile)
            if calc:
                results.append(calc)
        except Exception as err:
            logger.debug(f"Scanner calculation error for {sym}: {err}")

    # Sort by composite momentum score descending
    results.sort(key=lambda x: x["momentum_score"], reverse=True)

    # Compute key highlights
    top_gapper = max(results, key=lambda x: x["gap_pct"], default=None)
    highest_rvol = max(results, key=lambda x: x["rvol"], default=None)
    top_breakout = next((s for s in results if s["orb_status"] == "BULLISH BREAKOUT"), None)
    active_breakouts_count = sum(1 for s in results if s["orb_status"] == "BULLISH BREAKOUT")

    summary = {
        "market_session_date": str(today_date),
        "spy_benchmark_change_pct": round(spy_change, 2),
        "active_breakouts_count": active_breakouts_count,
        "top_gapper": top_gapper,
        "highest_rvol": highest_rvol,
        "top_breakout": top_breakout,
    }

    final_payload = {
        "timestamp": int(time.time()),
        "total_scanned": len(results),
        "summary": summary,
        "stocks": results[:limit],
    }

    return sanitize_for_json(final_payload)
