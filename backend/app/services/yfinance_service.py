import time
import math
import logging
import re
import urllib.parse
from datetime import datetime, timezone
import zoneinfo
from typing import Dict, List, Any, Optional
import requests
import yfinance as yf
import pandas as pd
import numpy as np

from .technical_analysis import compute_technical_indicators, clean_val
from ..db.database import get_stock_profile
from ..config import (
    CACHE_TTL_HISTORY,
    CACHE_TTL_OVERVIEW,
    CACHE_TTL_OPTIONS,
    CACHE_TTL_FINANCIALS,
    CACHE_TTL_NEWS,
)

logger = logging.getLogger(__name__)

# In-memory TTL Cache
_CACHE: Dict[str, Dict[str, Any]] = {}
# Last Known Good historical cache (persists through transient internet drops so charts never blank out)
LAST_KNOWN_GOOD_HISTORY: Dict[str, Dict[str, Any]] = {}

INDEX_PROXY_MAP = {
    "^GSPC": "SPY",
    "SP500": "SPY",
    "^NDX": "QQQ",
    "^IXIC": "QQQ",
    "NASDAQ100": "QQQ",
    "^DJI": "DIA",
    "DJIA": "DIA",
    "^RUT": "IWM",
    "^MID": "IJH",
    "^SP600": "IJR",
    "^VIX": "VIXY",
}

def to_yf_symbol(symbol: str) -> str:
    """
    Format symbol for Yahoo Finance compatibility.
    US equities use hyphens for share classes (e.g. BRK.B -> BRK-B, BF.B -> BF-B, BRK/B -> BRK-B).
    Index symbols (starting with ^) are preserved as-is.
    """
    if not symbol:
        return ""
    clean = symbol.strip().upper()
    if clean.startswith("^"):
        return clean
    return clean.replace(".", "-").replace("/", "-")

def safe_fast_info(fast_obj: Any, attr: str, default: Any = None) -> Any:
    """
    Safely access yfinance FastInfo property without raising KeyError, AttributeError, etc.
    yfinance FastInfo properties execute underlying scrapers that raise KeyError (e.g. 'currentTradingPeriod')
    when a symbol is delisted or Yahoo returns incomplete metadata.
    """
    if fast_obj is None:
        return default
    try:
        val = getattr(fast_obj, attr, default)
        return val if val is not None else default
    except Exception:
        return default


def get_from_cache(key: str) -> Optional[Any]:
    if key in _CACHE:
        entry = _CACHE[key]
        if time.time() < entry["expires_at"]:
            return entry["data"]
        else:
            del _CACHE[key]
    return None

def set_in_cache(key: str, data: Any, ttl_seconds: int):
    _CACHE[key] = {
        "data": data,
        "expires_at": time.time() + ttl_seconds
    }

def clear_all_cache() -> int:
    """Clear all entries from in-memory cache."""
    cnt = len(_CACHE)
    _CACHE.clear()
    return cnt

market_cache = _CACHE

def sanitize_for_json(obj: Any) -> Any:
    """Recursively convert DataFrame, Timestamps, NaNs, infinities and numpy types to JSON-safe primitives."""
    if obj is None:
        return None
    if isinstance(obj, (pd.Timestamp, pd.Period)):
        return obj.isoformat()
    if isinstance(obj, (int, bool, str)):
        return obj
    if isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return None
        return round(obj, 4)
    if isinstance(obj, (np.integer, np.int64, np.int32)):
        return int(obj)
    if isinstance(obj, (np.floating, np.float64, np.float32)):
        val = float(obj)
        if math.isnan(val) or math.isinf(val):
            return None
        return round(val, 4)
    if isinstance(obj, np.bool_):
        return bool(obj)
    if isinstance(obj, dict):
        return {str(k): sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [sanitize_for_json(x) for x in obj]
    if isinstance(obj, pd.DataFrame):
        return df_to_json_records(obj)
    if isinstance(obj, pd.Series):
        return sanitize_for_json(obj.to_dict())
    return str(obj)

def df_to_json_records(df: pd.DataFrame) -> List[Dict[str, Any]]:
    """Safely convert DataFrame to list of clean dictionaries."""
    if df is None or df.empty:
        return []
    records = []
    # If index has name or is datetime, keep it as column
    df_copy = df.copy()
    if isinstance(df_copy.index, pd.DatetimeIndex):
        df_copy.index = df_copy.index.strftime('%Y-%m-%d')
    df_copy = df_copy.reset_index()
    for row in df_copy.to_dict(orient="records"):
        clean_row = {}
        for k, v in row.items():
            clean_row[str(k)] = sanitize_for_json(v)
        records.append(clean_row)
    return records

def get_ticker_history(
    symbol: str,
    period: str = "6mo",
    interval: str = "1d",
    adjusted: bool = True,
) -> Dict[str, Any]:
    """
    Fetch historical candlestick OHLCV and compute technical indicators.
    Default period: 6mo.
    """
    sym = symbol.strip().upper()
    cache_key = f"hist_{sym}_{period}_{interval}_{'adj' if adjusted else 'raw'}"
    cached = get_from_cache(cache_key)
    if cached and cached.get("candles") and len(cached.get("candles", [])) > 0:
        return cached

    # Supported intervals
    valid_intervals = {"1s", "2s", "3s", "5s", "15s", "30s", "1m", "2m", "3m", "5m", "15m", "30m", "60m", "90m", "1h", "4h", "1d", "5d", "1wk", "1mo", "3mo"}
    requested_interval = interval.lower()
    if requested_interval not in valid_intervals:
        requested_interval = "1d"

    # Valid periods
    valid_periods = {"1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"}
    period_clean = period.lower()
    if period_clean not in valid_periods:
        period_clean = "6mo"

    # Fetch interval mapping: for 3m, fetch 1m and resample; for sub-minute (seconds), seed with 1m
    fetch_interval = requested_interval
    if requested_interval in ("1s", "2s", "3s", "5s", "15s", "30s", "3m"):
        fetch_interval = "1m"
    # The provider has no 4h bars: fetch 1h and aggregate to 4h (sessions anchored at 09:30 exchange time).
    if requested_interval == "4h":
        fetch_interval = "1h"

    # Intraday historical limits check in market provider:
    # 1. 1m granularity is only allowed up to 7-8 days
    if fetch_interval == "1m" and period_clean not in ("1d", "5d"):
        fetch_interval = "1h" if period_clean in ("1mo", "3mo", "6mo") else "1d"
    # 2. 2m to 90m granularity is only allowed up to 60 days
    elif fetch_interval in ("2m", "3m", "5m", "15m", "30m", "60m", "90m") and period_clean not in ("1d", "5d", "1mo"):
        fetch_interval = "1h" if period_clean in ("3mo", "6mo", "1y") else "1d"
    # 3. 1h and 4h granularity is only allowed up to 730 days (~2y)
    elif fetch_interval in ("1h", "4h") and period_clean in ("2y", "5y", "10y", "max"):
        fetch_interval = "1d" if period_clean == "2y" else "1wk"

    # 4. Hourly / daily granularity requires minimum window so provider doesn't return 0 candles
    if fetch_interval in ("1h", "4h", "60m") and period_clean == "1d":
        period_clean = "5d"
    elif fetch_interval in ("1d", "1wk") and period_clean in ("1d", "5d"):
        period_clean = "1mo"

    try:
        yf_sym = to_yf_symbol(sym)
        t = yf.Ticker(yf_sym)
        df = t.history(period=period_clean, interval=fetch_interval, auto_adjust=adjusted)
        source_symbol = sym

        # 1. Fallback to index ETF proxy if direct index (^GSPC, ^IXIC) is empty
        if df.empty and sym in INDEX_PROXY_MAP:
            proxy_sym = INDEX_PROXY_MAP[sym]
            logger.info(f"Direct ticker history for {sym} empty. Trying proxy {proxy_sym}...")
            df = yf.Ticker(to_yf_symbol(proxy_sym)).history(period=period_clean, interval=fetch_interval, auto_adjust=adjusted)
            if not df.empty:
                source_symbol = proxy_sym

        # 2. Fallback to 1y daily if requested timeframe was empty
        if df.empty and (period_clean != "1y" or fetch_interval != "1d"):
            df = t.history(period="1y", interval="1d", auto_adjust=adjusted)
            if not df.empty:
                period_clean, fetch_interval = "1y", "1d"

        # 3. Retry once after 0.5s pause in case of momentary connection / DNS hiccup
        if df.empty:
            time.sleep(0.5)
            df = yf.Ticker(yf_sym).history(period=period_clean, interval=fetch_interval, auto_adjust=adjusted)

        # 4. Resample 1m -> 3m if 3-minute candles were requested
        if not df.empty and requested_interval == "3m" and fetch_interval == "1m":
            try:
                resampled = df.resample("3min").agg({
                    "Open": "first",
                    "High": "max",
                    "Low": "min",
                    "Close": "last",
                    "Volume": "sum"
                }).dropna()
                if not resampled.empty:
                    df = resampled
                    fetch_interval = "3m"
            except Exception as e:
                logger.debug(f"3m resampling error: {e}")

        # 4b. Aggregate 1h -> 4h when 4-hour candles were requested and 1h data was actually returned
        four_hour = False
        if not df.empty and requested_interval == "4h" and fetch_interval == "1h":
            try:
                agg = df.resample("4h", origin="start_day", offset="9h30min").agg({
                    "Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"
                }).dropna(subset=["Open", "Close"])
                if not agg.empty:
                    df = agg
                    four_hour = True
            except Exception as e:
                logger.debug(f"4h resampling error: {e}")

        if not df.empty:
            if df.index.has_duplicates:
                df = df[~df.index.duplicated(keep='last')]
            df = df.sort_index()
            # The label always describes the candles actually returned. Sub-minute requests are served
            # with 1-minute candles (seconds candles are built client-side from live ticks).
            effective_interval = "4h" if four_hour else fetch_interval
            indicator_interval = effective_interval
            data = compute_technical_indicators(df, interval=indicator_interval)
            if data["candles"] and len(data["candles"]) > 0:
                result = {
                    "symbol": sym,
                    "source_symbol": source_symbol,
                    "period": period_clean,
                    "interval": effective_interval,
                    "requested_interval": requested_interval,
                    "adjusted": bool(adjusted),
                    "live_only_interval": requested_interval in ("1s", "2s", "3s", "5s", "15s", "30s"),
                    "count": len(data["candles"]),
                    "candles": data["candles"],
                    "volumes": data["volumes"],
                    "rsi": data["rsi"],
                    "sma20": data["sma20"],
                    "sma50": data["sma50"],
                    "sma200": data["sma200"],
                    "ema20": data["ema20"],
                    "bollinger": data["bollinger"],
                    "macd": data["macd"],
                    "signals": data["signals"]
                }
                # Save into last known good history and TTL cache
                LAST_KNOWN_GOOD_HISTORY[cache_key] = result
                set_in_cache(cache_key, result, CACHE_TTL_HISTORY)
                return result

        logger.warning(f"History fetch for {sym} ({period}/{interval}) returned 0 candles.")
        if cache_key in LAST_KNOWN_GOOD_HISTORY:
            logger.info(f"Serving last known good history for {sym} ({period}/{interval}).")
            fallback = dict(LAST_KNOWN_GOOD_HISTORY[cache_key])
            fallback["is_stale"] = True
            return fallback

        # Never cache empty response
        return {
            "symbol": sym,
            "period": period,
            "interval": interval,
            "count": 0,
            "candles": [],
            "volumes": [],
            "rsi": [],
            "sma20": [],
            "sma50": [],
            "sma200": [],
            "ema20": [],
            "bollinger": [],
            "macd": [],
            "signals": {"summary": "NO DATA", "score": 50, "rsi_status": "N/A", "ma_status": "N/A", "macd_status": "N/A", "current_price": None},
            "error": "No price data returned by provider"
        }
    except Exception as e:
        logger.error(f"Error fetching history for {sym}: {e}", exc_info=True)
        if cache_key in LAST_KNOWN_GOOD_HISTORY:
            logger.info(f"Serving last known good history for {sym} after exception.")
            fallback = dict(LAST_KNOWN_GOOD_HISTORY[cache_key])
            fallback["is_stale"] = True
            return fallback

        # Never cache exception response
        return {
            "symbol": sym,
            "period": period,
            "interval": interval,
            "count": 0,
            "candles": [],
            "volumes": [],
            "rsi": [],
            "sma20": [],
            "sma50": [],
            "sma200": [],
            "ema20": [],
            "bollinger": [],
            "macd": [],
            "signals": {"summary": "NO DATA", "score": 50, "rsi_status": "N/A", "ma_status": "N/A", "macd_status": "N/A", "current_price": None},
            "error": str(e)
        }

def get_ticker_overview(symbol: str) -> Dict[str, Any]:
    """Fetch key statistics, company profile, and valuation metrics."""
    sym = symbol.strip().upper()
    cache_key = f"overview_{sym}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    yf_sym = to_yf_symbol(sym)

    # Fetch local profile from DB first (checking both original and normalized symbol)
    db_profile = get_stock_profile(sym) or (get_stock_profile(yf_sym) if yf_sym != sym else None) or {}

    try:
        t = yf.Ticker(yf_sym)
        info = t.info or {}
        fast = t.fast_info

        # Extract fast info safely
        last_price = safe_fast_info(fast, 'last_price') or info.get('currentPrice') or info.get('regularMarketPrice') or db_profile.get('current_price')
        prev_close = safe_fast_info(fast, 'previous_close') or info.get('regularMarketPreviousClose') or info.get('previousClose')
        open_price = safe_fast_info(fast, 'open') or info.get('open')
        day_high = safe_fast_info(fast, 'day_high') or info.get('dayHigh')
        day_low = safe_fast_info(fast, 'day_low') or info.get('dayLow')
        year_high = safe_fast_info(fast, 'year_high') or info.get('fiftyTwoWeekHigh')
        year_low = safe_fast_info(fast, 'year_low') or info.get('fiftyTwoWeekLow')
        mcap = safe_fast_info(fast, 'market_cap') or info.get('marketCap') or db_profile.get('market_capitalization')

        # Price changes
        price_change = None
        price_change_pct = None
        if last_price and prev_close and prev_close > 0:
            price_change = last_price - prev_close
            price_change_pct = (price_change / prev_close) * 100

        # Business Description / Summary extraction with Wikipedia fallback
        summary_text = (
            info.get("longBusinessSummary")
            or info.get("description")
            or info.get("summary")
        )
        if not summary_text or summary_text.strip() in ("", "No business summary available.", "None"):
            try:
                c_name = info.get("longName") or info.get("shortName") or db_profile.get("name") or sym
                clean_name = re.sub(r",?\s*(Inc\.?|Corp\.?|Corporation|Ltd\.?|plc|LLC|Co\.?)$", "", c_name, flags=re.I).strip()
                wiki_url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{urllib.parse.quote(clean_name)}"
                res = requests.get(wiki_url, headers={"User-Agent": "TradingStudio/1.0"}, timeout=2.0)
                if res.status_code == 200:
                    extract = res.json().get("extract")
                    if extract:
                        summary_text = extract
            except Exception:
                pass

        final_summary = summary_text or "No corporate description available for this ticker symbol."

        overview = {
            "symbol": sym,
            "name": info.get("longName") or info.get("shortName") or db_profile.get("name") or sym,
            "currency": safe_fast_info(fast, 'currency') or info.get("currency") or "USD",
            "exchange": safe_fast_info(fast, 'exchange') or info.get("exchange") or db_profile.get("exchange_mic") or "US",
            "sector": info.get("sector") or db_profile.get("sector") or "N/A",
            "industry": info.get("industry") or db_profile.get("industry") or "N/A",
            "website": info.get("website") or db_profile.get("weburl"),
            "logo_url": db_profile.get("logo_url"),
            "summary": final_summary,
            "description": final_summary,
            "longBusinessSummary": final_summary,
            "fullTimeEmployees": info.get("fullTimeEmployees"),
            "city": info.get("city") or db_profile.get("headquarters"),
            "country": info.get("country") or db_profile.get("country") or "United States",

            # Pricing & Trading
            "currentPrice": clean_val(last_price),
            "previousClose": clean_val(prev_close),
            "open": clean_val(open_price),
            "dayLow": clean_val(day_low),
            "dayHigh": clean_val(day_high),
            "priceChange": clean_val(price_change),
            "priceChangePct": clean_val(price_change_pct),
            "fiftyTwoWeekLow": clean_val(year_low),
            "fiftyTwoWeekHigh": clean_val(year_high),
            "fiftyDayAverage": clean_val(safe_fast_info(fast, 'fifty_day_average') or info.get("fiftyDayAverage")),
            "twoHundredDayAverage": clean_val(safe_fast_info(fast, 'two_hundred_day_average') or info.get("twoHundredDayAverage")),
            "volume": clean_val(safe_fast_info(fast, 'last_volume') or info.get("regularMarketVolume") or info.get("volume")),
            "averageVolume": clean_val(safe_fast_info(fast, 'three_month_average_volume') or info.get("averageVolume")),

            # Valuation & Multiples
            "marketCap": clean_val(mcap),
            "marketCapTier": db_profile.get("market_cap_tier"),
            "enterpriseValue": clean_val(info.get("enterpriseValue")),
            "trailingPE": clean_val(info.get("trailingPE")),
            "forwardPE": clean_val(info.get("forwardPE")),
            "pegRatio": clean_val(info.get("pegRatio")),
            "priceToSalesTrailing12Months": clean_val(info.get("priceToSalesTrailing12Months")),
            "priceToBook": clean_val(info.get("priceToBook")),
            "enterpriseToRevenue": clean_val(info.get("enterpriseToRevenue")),
            "enterpriseToEbitda": clean_val(info.get("enterpriseToEbitda")),

            # Financial Health & Dividends
            "trailingEps": clean_val(info.get("trailingEps")),
            "forwardEps": clean_val(info.get("forwardEps")),
            "profitMargins": clean_val(info.get("profitMargins")),
            "operatingMargins": clean_val(info.get("operatingMargins")),
            "returnOnAssets": clean_val(info.get("returnOnAssets")),
            "returnOnEquity": clean_val(info.get("returnOnEquity")),
            "revenue": clean_val(info.get("totalRevenue")),
            "netIncomeToCommon": clean_val(info.get("netIncomeToCommon")),
            "dividendRate": clean_val(info.get("dividendRate")),
            "dividendYield": clean_val(info.get("dividendYield")),
            "payoutRatio": clean_val(info.get("payoutRatio")),
            "beta": clean_val(info.get("beta")),
            "shortRatio": clean_val(info.get("shortRatio")),
            "sharesOutstanding": clean_val(safe_fast_info(fast, 'shares') or info.get("sharesOutstanding") or db_profile.get("shares_outstanding")),
            "floatShares": clean_val(info.get("floatShares") or db_profile.get("floating_shares")),
            "targetMeanPrice": clean_val(info.get("targetMeanPrice")),
            "recommendationKey": info.get("recommendationKey", "N/A").upper(),
            "numberOfAnalystOpinions": info.get("numberOfAnalystOpinions"),
        }
        set_in_cache(cache_key, overview, CACHE_TTL_OVERVIEW)
        return overview
    except Exception as e:
        logger.error(f"Error fetching overview for {sym}: {e}", exc_info=True)
        # Fallback to local DB profile
        return {
            "symbol": sym,
            "name": db_profile.get("name") or sym,
            "exchange": db_profile.get("exchange_mic") or "US",
            "sector": db_profile.get("sector") or "N/A",
            "industry": db_profile.get("industry") or "N/A",
            "currentPrice": db_profile.get("current_price"),
            "priceChange": db_profile.get("price_change"),
            "priceChangePct": db_profile.get("price_change_pct"),
            "marketCap": db_profile.get("market_capitalization"),
            "marketCapTier": db_profile.get("market_cap_tier"),
            "summary": "Data temporarily offline. Showing stored database snapshot.",
            "description": "Data temporarily offline. Showing stored database snapshot.",
            "error": str(e)
        }

def get_ticker_options(symbol: str, expiration: Optional[str] = None) -> Dict[str, Any]:
    """Fetch option expirations list and option chain (Calls and Puts) for chosen expiration date."""
    sym = symbol.strip().upper()
    cache_key = f"options_{sym}_{expiration or 'default'}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    yf_sym = to_yf_symbol(sym)

    try:
        t = yf.Ticker(yf_sym)
        all_expirations = list(t.options) if t.options else []
        if not all_expirations:
            return {
                "symbol": sym,
                "has_options": False,
                "expirations": [],
                "selected_expiration": None,
                "calls": [],
                "puts": [],
                "summary": {
                    "total_call_volume": 0,
                    "total_put_volume": 0,
                    "put_call_ratio": None,
                    "total_call_oi": 0,
                    "total_put_oi": 0
                }
            }

        # Filter out past/expired dates based on US Eastern Time
        try:
            ny_tz = zoneinfo.ZoneInfo("America/New_York")
        except Exception:
            ny_tz = timezone.utc
        now_ny = datetime.now(ny_tz)
        today_ny_str = now_ny.strftime("%Y-%m-%d")

        # An option expiring today is expired once regular market trading concludes (past 16:15 ET)
        is_past_close = (now_ny.hour > 16) or (now_ny.hour == 16 and now_ny.minute >= 15)

        expirations = []
        for e in all_expirations:
            if e > today_ny_str:
                expirations.append(e)
            elif e == today_ny_str and not is_past_close:
                expirations.append(e)

        if not expirations and all_expirations:
            # If all were filtered out, keep the most forward-looking expiration
            expirations = [all_expirations[-1]]

        selected_exp = expiration if (expiration and expiration in expirations) else expirations[0]
        chain = t.option_chain(selected_exp)

        # Process Calls
        calls_df = chain.calls
        calls_list = []
        if calls_df is not None and not calls_df.empty:
            calls_list = sanitize_for_json(calls_df.to_dict(orient="records"))

        # Process Puts
        puts_df = chain.puts
        puts_list = []
        if puts_df is not None and not puts_df.empty:
            puts_list = sanitize_for_json(puts_df.to_dict(orient="records"))

        # Compute summary metrics
        total_call_vol = sum(c.get("volume") or 0 for c in calls_list if isinstance(c.get("volume"), (int, float)))
        total_put_vol = sum(p.get("volume") or 0 for p in puts_list if isinstance(p.get("volume"), (int, float)))
        total_call_oi = sum(c.get("openInterest") or 0 for c in calls_list if isinstance(c.get("openInterest"), (int, float)))
        total_put_oi = sum(p.get("openInterest") or 0 for p in puts_list if isinstance(p.get("openInterest"), (int, float)))
        
        pc_ratio = round(total_put_vol / total_call_vol, 3) if total_call_vol > 0 else None

        # Extract underlying real spot price for the option symbol
        underlying_px = None
        try:
            fi = t.fast_info
            underlying_px = clean_val(getattr(fi, "last_price", None)) or clean_val(getattr(fi, "previous_close", None))
        except Exception:
            underlying_px = None

        if underlying_px is None:
            try:
                hist = t.history(period="1d")
                if not hist.empty:
                    underlying_px = round(float(hist["Close"].iloc[-1]), 2)
            except Exception:
                underlying_px = None

        result = {
            "symbol": sym,
            "underlying_price": underlying_px,
            "has_options": True,
            "expirations": expirations,
            "selected_expiration": selected_exp,
            "calls": calls_list,
            "puts": puts_list,
            "summary": {
                "total_call_volume": total_call_vol,
                "total_put_volume": total_put_vol,
                "put_call_volume_ratio": pc_ratio,
                "total_call_open_interest": total_call_oi,
                "total_put_open_interest": total_put_oi,
                "call_contracts_count": len(calls_list),
                "put_contracts_count": len(puts_list)
            }
        }
        set_in_cache(cache_key, result, CACHE_TTL_OPTIONS)
        return result
    except Exception as e:
        logger.error(f"Error fetching options for {sym}: {e}", exc_info=True)
        return {
            "symbol": sym,
            "has_options": False,
            "expirations": [],
            "selected_expiration": None,
            "calls": [],
            "puts": [],
            "summary": None,
            "error": str(e)
        }

def format_statement(df: Optional[pd.DataFrame]) -> Dict[str, Any]:
    """Format DataFrame financial statement into periods and metric rows."""
    if df is None or df.empty:
        return {"periods": [], "metrics": []}

    periods = [c.strftime('%Y-%m-%d') if hasattr(c, 'strftime') else str(c) for c in df.columns]
    metrics = []

    for idx, row in df.iterrows():
        metric_name = str(idx)
        values = {}
        for c in df.columns:
            period_str = c.strftime('%Y-%m-%d') if hasattr(c, 'strftime') else str(c)
            val = row[c]
            values[period_str] = clean_val(val)
        metrics.append({
            "name": metric_name,
            "values": values
        })

    return {
        "periods": periods,
        "metrics": metrics
    }

def get_ticker_financials(symbol: str) -> Dict[str, Any]:
    """Fetch Income Statement, Balance Sheet, Cash Flow (Annual & Quarterly)."""
    sym = symbol.strip().upper()
    cache_key = f"fin_{sym}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    yf_sym = to_yf_symbol(sym)

    try:
        t = yf.Ticker(yf_sym)

        result = {
            "symbol": sym,
            "income_statement": {
                "annual": format_statement(getattr(t, 'income_stmt', None)),
                "quarterly": format_statement(getattr(t, 'quarterly_income_stmt', None)),
            },
            "balance_sheet": {
                "annual": format_statement(getattr(t, 'balance_sheet', None)),
                "quarterly": format_statement(getattr(t, 'quarterly_balance_sheet', None)),
            },
            "cash_flow": {
                "annual": format_statement(getattr(t, 'cash_flow', None)),
                "quarterly": format_statement(getattr(t, 'quarterly_cash_flow', None)),
            },
            "earnings_history": sanitize_for_json(df_to_json_records(getattr(t, 'earnings_history', None))),
            "earnings_dates": sanitize_for_json(df_to_json_records(getattr(t, 'earnings_dates', None))),
        }
        set_in_cache(cache_key, result, CACHE_TTL_FINANCIALS)
        return result
    except Exception as e:
        logger.error(f"Error fetching financials for {sym}: {e}", exc_info=True)
        return {
            "symbol": sym,
            "income_statement": {"annual": {"periods": [], "metrics": []}, "quarterly": {"periods": [], "metrics": []}},
            "balance_sheet": {"annual": {"periods": [], "metrics": []}, "quarterly": {"periods": [], "metrics": []}},
            "cash_flow": {"annual": {"periods": [], "metrics": []}, "quarterly": {"periods": [], "metrics": []}},
            "earnings_history": [],
            "earnings_dates": [],
            "error": str(e)
        }

def get_ticker_analysts(symbol: str) -> Dict[str, Any]:
    """Fetch Analyst price targets, recommendations, and upgrade/downgrade history."""
    sym = symbol.strip().upper()
    cache_key = f"analyst_{sym}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    yf_sym = to_yf_symbol(sym)

    try:
        t = yf.Ticker(yf_sym)

        # Price targets
        targets = getattr(t, 'analyst_price_targets', {}) or {}

        # Recommendations breakdown
        recs_df = getattr(t, 'recommendations', None)
        recommendations = df_to_json_records(recs_df) if recs_df is not None and not recs_df.empty else []

        # Upgrades & downgrades
        upgrades_df = getattr(t, 'upgrades_downgrades', None)
        upgrades = []
        if upgrades_df is not None and not upgrades_df.empty:
            upgrades = df_to_json_records(upgrades_df.head(20))

        result = {
            "symbol": sym,
            "price_targets": sanitize_for_json(targets),
            "recommendations": recommendations,
            "upgrades_downgrades": upgrades
        }
        set_in_cache(cache_key, result, CACHE_TTL_OVERVIEW)
        return result
    except Exception as e:
        logger.error(f"Error fetching analyst data for {sym}: {e}", exc_info=True)
        return {
            "symbol": sym,
            "price_targets": {},
            "recommendations": [],
            "upgrades_downgrades": [],
            "error": str(e)
        }

def get_ticker_news(symbol: str) -> Dict[str, Any]:
    """Fetch Yahoo Finance news articles."""
    sym = symbol.strip().upper()
    cache_key = f"news_{sym}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    yf_sym = to_yf_symbol(sym)

    try:
        t = yf.Ticker(yf_sym)
        raw_news = getattr(t, 'news', []) or []
        articles = []

        for item in raw_news:
            # Handle new yfinance nested content structure
            content = item.get("content", item)
            
            title = content.get("title")
            if not title:
                continue

            summary = content.get("summary") or content.get("description") or ""
            pub_date = content.get("pubDate") or content.get("displayTime") or item.get("providerPublishTime")
            
            # Provider
            provider_obj = content.get("provider")
            if isinstance(provider_obj, dict):
                provider_name = provider_obj.get("displayName") or "Yahoo Finance"
            else:
                provider_name = item.get("publisher") or "Yahoo Finance"

            # URL
            canonical = content.get("canonicalUrl")
            click_through = content.get("clickThroughUrl")
            url = None
            if isinstance(canonical, dict):
                url = canonical.get("url")
            elif isinstance(canonical, str):
                url = canonical
            if not url and isinstance(click_through, dict):
                url = click_through.get("url")
            elif not url and isinstance(click_through, str):
                url = click_through
            if not url:
                url = item.get("link") or "#"

            # Thumbnail
            thumb_obj = content.get("thumbnail")
            thumb_url = None
            if isinstance(thumb_obj, dict):
                thumb_url = thumb_obj.get("originalUrl")
                if not thumb_url and "resolutions" in thumb_obj and thumb_obj["resolutions"]:
                    thumb_url = thumb_obj["resolutions"][0].get("url")

            articles.append({
                "id": str(item.get("id") or content.get("id") or hash(title)),
                "title": title,
                "summary": summary,
                "provider": provider_name,
                "published_at": str(pub_date),
                "url": url,
                "thumbnail": thumb_url
            })

        result = {
            "symbol": sym,
            "count": len(articles),
            "news": articles
        }
        set_in_cache(cache_key, result, CACHE_TTL_NEWS)
        return result
    except Exception as e:
        logger.error(f"Error fetching news for {sym}: {e}", exc_info=True)
        return {
            "symbol": sym,
            "count": 0,
            "news": [],
            "error": str(e)
        }

def get_ticker_holders(symbol: str) -> Dict[str, Any]:
    """Fetch Major Holders, Institutional Holders, and Insider Transactions."""
    sym = symbol.strip().upper()
    cache_key = f"holders_{sym}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    yf_sym = to_yf_symbol(sym)

    try:
        t = yf.Ticker(yf_sym)

        inst_df = getattr(t, 'institutional_holders', None)
        institutional = df_to_json_records(inst_df.head(15)) if inst_df is not None and not inst_df.empty else []

        insider_df = getattr(t, 'insider_transactions', None)
        insider = df_to_json_records(insider_df.head(20)) if insider_df is not None and not insider_df.empty else []

        major_df = getattr(t, 'major_holders', None)
        major = df_to_json_records(major_df) if major_df is not None and not major_df.empty else []

        result = {
            "symbol": sym,
            "institutional_holders": institutional,
            "insider_transactions": insider,
            "major_holders": major
        }
        set_in_cache(cache_key, result, CACHE_TTL_FINANCIALS)
        return result
    except Exception as e:
        logger.error(f"Error fetching holders for {sym}: {e}", exc_info=True)
        return {
            "symbol": sym,
            "institutional_holders": [],
            "insider_transactions": [],
            "major_holders": [],
            "error": str(e)
        }

def get_ticker_estimates(symbol: str) -> Dict[str, Any]:
    """Fetch analyst earnings estimates, revenue estimates, EPS trend, revisions, and growth forecasts."""
    sym = symbol.strip().upper()
    cache_key = f"estimates_{sym}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    yf_sym = to_yf_symbol(sym)
    try:
        t = yf.Ticker(yf_sym)

        earnings_est = df_to_json_records(getattr(t, 'earnings_estimate', None))
        revenue_est = df_to_json_records(getattr(t, 'revenue_estimate', None))
        eps_trend = df_to_json_records(getattr(t, 'eps_trend', None))
        eps_revisions = df_to_json_records(getattr(t, 'eps_revisions', None))
        growth_est = df_to_json_records(getattr(t, 'growth_estimates', None))

        has_estimates = bool(earnings_est or revenue_est or eps_trend)

        result = {
            "symbol": sym,
            "has_estimates": has_estimates,
            "earnings_estimate": earnings_est,
            "revenue_estimate": revenue_est,
            "eps_trend": eps_trend,
            "eps_revisions": eps_revisions,
            "growth_estimates": growth_est,
        }
        set_in_cache(cache_key, result, CACHE_TTL_OVERVIEW)
        return result
    except Exception as e:
        logger.error(f"Error fetching estimates for {sym}: {e}", exc_info=True)
        return {
            "symbol": sym,
            "has_estimates": False,
            "earnings_estimate": [],
            "revenue_estimate": [],
            "eps_trend": [],
            "eps_revisions": [],
            "growth_estimates": [],
            "error": str(e)
        }


MAX_COMPARE_PEERS = 4
_SYMBOL_RE = re.compile(r"^[A-Z0-9\^][A-Z0-9\.\-\^=/]{0,14}$")


def _clean_compare_symbols(symbol: str, benchmark: str, peers: Optional[List[str]]) -> List[str]:
    """Upper-cased, validated, de-duplicated list: [symbol, benchmark, *peers] (peers capped at MAX_COMPARE_PEERS)."""
    ordered: List[str] = []
    for raw in [symbol, benchmark, *(peers or [])]:
        s = (raw or "").strip().upper()
        if s and _SYMBOL_RE.match(s) and s not in ordered:
            ordered.append(s)
    # symbol and benchmark always kept; peers truncated
    return ordered[: 2 + MAX_COMPARE_PEERS]


def get_relative_strength(
    symbol: str,
    benchmark: str = "SPY",
    period: str = "6mo",
    interval: str = "1d",
    peers: Optional[List[str]] = None,
    adjusted: bool = True,
) -> Dict[str, Any]:
    """
    Normalised % return of `symbol`, `benchmark` and up to 4 `peers`, plus the relative-strength spread.

    All series start at 0% on the first timestamp where every symbol has a close, so lines are comparable.
    return_t = (P_t / P_0 - 1) * 100;  relative_strength_t = return_stock_t - return_benchmark_t (percentage points).
    Times use the same format as /history candles (unix seconds intraday, 'YYYY-MM-DD' daily+).
    """
    symbols = _clean_compare_symbols(symbol, benchmark, peers)
    sym = symbols[0] if symbols else (symbol or "").strip().upper()
    bench = (benchmark or "SPY").strip().upper()
    empty = {
        "symbol": sym,
        "benchmark": bench,
        "period": period,
        "interval": interval,
        "base_time": None,
        "series": {},
        "relative_strength": [],
        "summary": {},
        "missing": [],
    }
    if not symbols:
        return {**empty, "error": "Invalid symbol"}

    cache_key = f"rs_{'_'.join(symbols)}_{bench}_{period}_{interval}_{'adj' if adjusted else 'raw'}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    closes: Dict[str, Dict[Any, float]] = {}
    order: List[Any] = []  # time keys in the main symbol's order
    missing: List[str] = []
    for s in symbols:
        try:
            hist = get_ticker_history(s, period=period, interval=interval, adjusted=adjusted)
        except Exception as e:  # one bad peer must not break the rest
            logger.warning(f"Compare: history failed for {s}: {e}")
            hist = {}
        candles = hist.get("candles") or []
        m: Dict[Any, float] = {}
        for c in candles:
            v = clean_val(c.get("close"))
            if v is not None and v > 0:
                m[c["time"]] = v
        if not m:
            missing.append(s)
            continue
        closes[s] = m
        if s == symbols[0]:
            order = [c["time"] for c in candles if c["time"] in m]

    if symbols[0] not in closes:
        return {**empty, "symbol": sym, "missing": missing, "error": "No price data for the main symbol"}

    present = [s for s in symbols if s in closes]
    base_time = next((t for t in order if all(t in closes[s] for s in present)), None)
    if base_time is None:
        return {**empty, "symbol": sym, "missing": missing, "error": "No overlapping history between the symbols"}

    start = order.index(base_time)
    times = order[start:]
    base = {s: closes[s][base_time] for s in present}
    series: Dict[str, List[Dict[str, Any]]] = {}
    for s in present:
        pts = []
        for t in times:
            p = closes[s].get(t)
            if p is not None:
                pts.append({"time": t, "value": round((p / base[s] - 1) * 100, 3)})
        series[s] = pts

    rs: List[Dict[str, Any]] = []
    if bench in closes:
        bench_by_time = {pt["time"]: pt["value"] for pt in series[bench]}
        for pt in series[symbols[0]]:
            b = bench_by_time.get(pt["time"])
            if b is not None:
                rs.append({"time": pt["time"], "value": round(pt["value"] - b, 3)})

    summary = {s: (pts[-1]["value"] if pts else None) for s, pts in series.items()}
    result = {
        "symbol": symbols[0],
        "benchmark": bench,
        "period": period,
        "interval": interval,
        "base_time": base_time,
        "series": series,
        "relative_strength": rs,
        "summary": summary,
        "missing": missing,
    }
    set_in_cache(cache_key, result, CACHE_TTL_HISTORY)
    return result
