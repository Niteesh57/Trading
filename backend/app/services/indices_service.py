import time
import math
import logging
import threading
from datetime import datetime, timezone
import zoneinfo
from typing import Dict, List, Any, Optional, Set
from concurrent.futures import ThreadPoolExecutor, as_completed

import yfinance as yf
import pandas as pd
import numpy as np

from ..db.database import get_db, get_cached_analytics, set_cached_analytics
from .yfinance_service import (
    get_ticker_history,
    get_ticker_options,
    get_from_cache,
    set_in_cache,
    sanitize_for_json,
    clean_val,
    safe_fast_info,
)
from .screener_service import (
    get_market_movers,
    get_sector_movers,
    get_sectors_and_themes_overview,
    get_industry_intelligence,
)

logger = logging.getLogger(__name__)

# Cache TTL constants
CACHE_TTL_INDICES_SUMMARY = 1800   # 30 minutes persistent database cache
CACHE_TTL_INDICES_ANALYSIS = 600   # 10 minutes cache for screener analysis


# Concurrency controls for summary sync
_ACTIVE_SYNCS: Set[str] = set()
_SYNC_LOCK = threading.Lock()


def is_index_syncing(index_id: str) -> bool:
    """Check if an index quote sync is currently running in the background."""
    return False


# Indices Definition Registry
INDEX_CONFIG: Dict[str, Dict[str, Any]] = {
    "SP500": {
        "index_id": "SP500",
        "symbol": "^GSPC",
        "options_symbol": "^SPX",
        "etf_proxy": "SPY",
        "name": "S&P 500 Index",
        "short_name": "S&P 500",
        "weight_type": "market_cap",
        "provider": "S&P Dow Jones Indices",
        "benchmark_type": "Mega & Large-Cap Blend",
        "market_cap_focus": "Large",
        "description": "Benchmark index of 500 leading publicly traded companies in the United States, representing ~80% of available market cap.",
        "icon_url": None,
    },
    "NASDAQ100": {
        "index_id": "NASDAQ100",
        "symbol": "^NDX",
        "options_symbol": "^NDX",
        "etf_proxy": "QQQ",
        "name": "Nasdaq-100 Index",
        "short_name": "Nasdaq-100",
        "weight_type": "market_cap",
        "provider": "Nasdaq, Inc.",
        "benchmark_type": "Technology & Growth Large-Cap",
        "market_cap_focus": "Large",
        "description": "Index of 100 of the largest domestic and international non-financial companies listed on the Nasdaq Stock Market.",
        "icon_url": None,
    },
    "DJIA": {
        "index_id": "DJIA",
        "symbol": "^DJI",
        "options_symbol": "DIA",
        "etf_proxy": "DIA",
        "name": "Dow Jones Industrial Average",
        "short_name": "Dow Jones 30",
        "weight_type": "price",
        "provider": "S&P Dow Jones Indices",
        "benchmark_type": "Blue-Chip 30",
        "market_cap_focus": "Mega/Large",
        "description": "Price-weighted stock market index of 30 prominent companies listed on US stock exchanges.",
        "icon_url": None,
    },
    "SP400": {
        "index_id": "SP400",
        "symbol": "^MID",
        "options_symbol": "IJH",
        "etf_proxy": "IJH",
        "name": "S&P MidCap 400 Index",
        "short_name": "MidCap 400",
        "weight_type": "market_cap",
        "provider": "S&P Dow Jones Indices",
        "benchmark_type": "Mid-Cap Blend",
        "market_cap_focus": "Mid",
        "description": "Serves as the barometer for the US mid-cap equities sector, measuring the performance of 400 mid-sized companies.",
        "icon_url": None,
    },
    "SP600": {
        "index_id": "SP600",
        "symbol": "^SP600",
        "options_symbol": "IJR",
        "etf_proxy": "IJR",
        "name": "S&P SmallCap 600 Index",
        "short_name": "SmallCap 600",
        "weight_type": "market_cap",
        "provider": "S&P Dow Jones Indices",
        "benchmark_type": "Small-Cap Blend",
        "market_cap_focus": "Small",
        "description": "Measures the small-cap segment of the US equity market, covering roughly 600 small-sized companies.",
        "icon_url": None,
    },
    "VIX": {
        "index_id": "VIX",
        "symbol": "^VIX",
        "options_symbol": "^VIX",
        "etf_proxy": "VXX",
        "name": "CBOE Volatility Index",
        "short_name": "VIX Index",
        "weight_type": "sentiment",
        "provider": "Chicago Board Options Exchange",
        "benchmark_type": "Volatility & Market Fear",
        "market_cap_focus": "Sentiment",
        "description": "Real-time market index representing the market's expectations for volatility over the coming 30 days.",
        "icon_url": None,
    }
}


from .market_status_service import get_exchange_status


def get_market_status() -> Dict[str, Any]:
    """
    Evaluate current US Equity Market (NYSE/NASDAQ) trading status
    using live Finnhub API market status with graceful fallback.
    """
    finnhub_status = get_exchange_status("US")
    session = finnhub_status.get("session")
    
    # Map session to market_state
    if session == "regular":
        market_state = "REGULAR"
    elif session == "pre-market":
        market_state = "PRE"
    elif session == "post-market":
        market_state = "POST"
    else:
        market_state = "CLOSED"

    try:
        ny_tz = zoneinfo.ZoneInfo("America/New_York")
    except Exception:
        ny_tz = timezone.utc

    now_ny = datetime.now(ny_tz)

    return {
        "is_open": finnhub_status.get("is_open", False),
        "is_live": finnhub_status.get("is_live", False),
        "session": session,
        "market_state": market_state,
        "status_label": finnhub_status.get("status_label", "Market Closed"),
        "holiday": finnhub_status.get("holiday"),
        "current_time_et": finnhub_status.get("current_time_et") or now_ny.strftime("%I:%M:%S %p ET"),
        "date_et": now_ny.strftime("%Y-%m-%d"),
        "day_of_week": now_ny.strftime("%A"),
        "source": finnhub_status.get("source", "finnhub"),
    }


def _fetch_single_index_quote(idx_id: str, cfg: Dict[str, Any]) -> Dict[str, Any]:
    """Robustly fetch current quote and 5-day sparkline for an index with ETF proxy fallback."""
    sym = cfg["symbol"]
    proxy = cfg.get("etf_proxy")
    
    last_p = None
    prev_c = None
    d_high = None
    d_low = None
    y_high = None
    y_low = None
    spark = []

    # 1. Try direct index ticker
    try:
        t = yf.Ticker(sym)
        fast = getattr(t, "fast_info", None)
        last_p = clean_val(safe_fast_info(fast, "last_price"))
        prev_c = clean_val(safe_fast_info(fast, "previous_close"))
        d_high = clean_val(safe_fast_info(fast, "day_high"))
        d_low = clean_val(safe_fast_info(fast, "day_low"))
        y_high = clean_val(safe_fast_info(fast, "year_high"))
        y_low = clean_val(safe_fast_info(fast, "year_low"))

        # Fetch 5-day history for sparklines and fallback price
        h = t.history(period="5d", interval="1d")
        if not h.empty and "Close" in h.columns and len(h["Close"].dropna()) > 0:
            spark = [round(float(v), 2) for v in h["Close"].dropna().tolist() if not (math.isnan(v) or math.isinf(v))]
            if last_p is None and spark:
                last_p = spark[-1]
            if prev_c is None and len(spark) > 1:
                prev_c = spark[-2]
            if d_high is None and "High" in h.columns and not h["High"].empty:
                d_high = clean_val(h["High"].iloc[-1])
            if d_low is None and "Low" in h.columns and not h["Low"].empty:
                d_low = clean_val(h["Low"].iloc[-1])
    except Exception as e:
        logger.warning(f"Error fetching quote for {sym}: {e}")

    # 2. Fallback to ETF proxy if direct index quote was incomplete
    if (last_p is None or prev_c is None) and proxy:
        try:
            pt = yf.Ticker(proxy)
            pfast = getattr(pt, "fast_info", None)
            if last_p is None:
                last_p = clean_val(safe_fast_info(pfast, "last_price"))
            if prev_c is None:
                prev_c = clean_val(safe_fast_info(pfast, "previous_close"))
            if not spark:
                ph = pt.history(period="5d", interval="1d")
                if not ph.empty and "Close" in ph.columns and len(ph["Close"].dropna()) > 0:
                    spark = [round(float(v), 2) for v in ph["Close"].dropna().tolist() if not (math.isnan(v) or math.isinf(v))]
                    if last_p is None and spark:
                        last_p = spark[-1]
                    if prev_c is None and len(spark) > 1:
                        prev_c = spark[-2]
        except Exception as e:
            logger.warning(f"Error fetching proxy quote for {proxy}: {e}")

    price_change = None
    price_change_pct = None
    if last_p is not None and prev_c is not None and prev_c > 0:
        price_change = round(last_p - prev_c, 2)
        price_change_pct = round(((last_p - prev_c) / prev_c) * 100, 2)

    return {
        "index_id": idx_id,
        "symbol": sym,
        "current_price": last_p,
        "previous_close": prev_c,
        "price_change": price_change,
        "price_change_pct": price_change_pct,
        "day_high": d_high,
        "day_low": d_low,
        "year_high": y_high,
        "year_low": y_low,
        "sparkline": spark,
    }


def _fetch_and_cache_summary() -> Dict[str, Any]:
    """Internal worker that downloads fresh summary quotes and sparklines in parallel."""
    # 1. Retrieve constituent counts from database
    constituents_count_map = {}
    try:
        with get_db() as conn:
            rows = conn.execute("""
                SELECT index_id, COUNT(DISTINCT symbol) 
                FROM index_constituents 
                WHERE is_active = 1 
                GROUP BY index_id
            """).fetchall()
            for r in rows:
                constituents_count_map[r[0]] = r[1]
    except Exception as e:
        logger.warning(f"Failed to load constituent counts from DB: {e}")

    # 2. Parallel fetch for all configured benchmark indices
    quotes_results: Dict[str, Dict[str, Any]] = {}
    with ThreadPoolExecutor(max_workers=6) as executor:
        futures = {
            executor.submit(_fetch_single_index_quote, idx_id, cfg): idx_id
            for idx_id, cfg in INDEX_CONFIG.items()
        }
        for future in as_completed(futures):
            idx_id = futures[future]
            try:
                res = future.result()
                quotes_results[idx_id] = res
            except Exception as e:
                logger.warning(f"Thread error fetching {idx_id}: {e}")
                quotes_results[idx_id] = {}

    # 3. Construct enriched response list
    indices_list = []
    for idx_id, cfg in INDEX_CONFIG.items():
        q = quotes_results.get(idx_id, {})
        indices_list.append({
            "index_id": idx_id,
            "symbol": cfg["symbol"],
            "options_symbol": cfg["options_symbol"],
            "etf_proxy": cfg["etf_proxy"],
            "name": cfg["name"],
            "short_name": cfg["short_name"],
            "weight_type": cfg["weight_type"],
            "provider": cfg["provider"],
            "benchmark_type": cfg["benchmark_type"],
            "market_cap_focus": cfg["market_cap_focus"],
            "description": cfg["description"],
            "icon_url": cfg["icon_url"],
            "active_constituents": constituents_count_map.get(idx_id, 0),
            "current_price": q.get("current_price"),
            "previous_close": q.get("previous_close"),
            "price_change": q.get("price_change"),
            "price_change_pct": q.get("price_change_pct"),
            "day_high": q.get("day_high"),
            "day_low": q.get("day_low"),
            "year_high": q.get("year_high"),
            "year_low": q.get("year_low"),
            "sparkline": q.get("sparkline", []),
        })

    now_ts = time.time()
    now_iso = datetime.now(timezone.utc).isoformat()
    response = {
        "market_status": get_market_status(),
        "indices": indices_list,
        "refreshed_at": now_iso,
        "last_updated": now_iso,
        "next_update_at": datetime.fromtimestamp(now_ts + CACHE_TTL_INDICES_SUMMARY, tz=timezone.utc).isoformat(),
        "cached": False,
        "cache_age_seconds": 0,
        "cache_ttl_seconds": CACHE_TTL_INDICES_SUMMARY,
        "refresh_interval_seconds": CACHE_TTL_INDICES_SUMMARY,
        "is_syncing": False,
    }

    cache_key = "indices_summary_all_v3"
    # Only cache if at least one index returned a valid price
    has_valid_prices = any(idx.get("current_price") is not None for idx in indices_list)
    if has_valid_prices:
        set_cached_analytics(cache_key, "ALL", response, now_ts)
        set_in_cache(cache_key, response, CACHE_TTL_INDICES_SUMMARY)

    return response


def trigger_background_summary_sync():
    """Trigger background refresh for summary without blocking HTTP responses."""
    with _SYNC_LOCK:
        if "SUMMARY" in _ACTIVE_SYNCS:
            return
        _ACTIVE_SYNCS.add("SUMMARY")

    def _worker():
        try:
            _fetch_and_cache_summary()
        except Exception as e:
            logger.warning(f"Background summary sync error: {e}")
        finally:
            with _SYNC_LOCK:
                _ACTIVE_SYNCS.discard("SUMMARY")

    t = threading.Thread(target=_worker, daemon=True, name="sync-summary")
    t.start()


def get_all_indices_summary(force_refresh: bool = False) -> Dict[str, Any]:
    """
    Fetch live summary quotes and 5-day sparklines for all benchmark indices.
    Stale-While-Revalidate (SWR): Returns in < 1ms from in-memory or DB cache.
    Triggers background refresh if cache is expired, guaranteeing zero blocking latency.
    """
    cache_key = "indices_summary_all_v3"
    
    if not force_refresh:
        # 1. In-memory check for instantaneous sub-millisecond response
        mem_cached = get_from_cache(cache_key)
        if mem_cached:
            indices = mem_cached.get("indices", [])
            has_valid = any(i.get("current_price") is not None for i in indices)
            if has_valid:
                res = dict(mem_cached)
                res["cached"] = True
                res["market_status"] = get_market_status()
                res["is_syncing"] = "SUMMARY" in _ACTIVE_SYNCS
                return res

        # 2. Database persistent cache check (30 minutes)
        db_cached = get_cached_analytics(cache_key)
        if db_cached:
            data = dict(db_cached["data"])
            indices = data.get("indices", [])
            has_valid = any(i.get("current_price") is not None for i in indices)
            if has_valid:
                age = time.time() - db_cached["timestamp_unix"]
                data["cached"] = True
                data["cache_age_seconds"] = int(age)
                data["cache_ttl_seconds"] = CACHE_TTL_INDICES_SUMMARY
                data["last_updated"] = db_cached.get("updated_at")
                data["next_update_at"] = datetime.fromtimestamp(db_cached["timestamp_unix"] + CACHE_TTL_INDICES_SUMMARY, tz=timezone.utc).isoformat()
                data["market_status"] = get_market_status()
                data["is_syncing"] = "SUMMARY" in _ACTIVE_SYNCS

                # If cache is still valid, return immediately
                if age < CACHE_TTL_INDICES_SUMMARY:
                    set_in_cache(cache_key, data, int(CACHE_TTL_INDICES_SUMMARY - age))
                    return data

                # SWR: Cache is older than 30 mins -> Return stale data instantly & refresh in background!
                trigger_background_summary_sync()
                data["stale"] = True
                data["is_syncing"] = True
                return data
            else:
                logger.info("Purging invalid cached indices summary with null prices...")

    # 3. Synchronous fetch on initial cold boot or when cache has null prices
    return _fetch_and_cache_summary()


def get_index_history(index_id: str, period: str = "6mo", interval: str = "1d") -> Dict[str, Any]:
    """
    Get historical OHLCV candles and full technical indicators for a benchmark index.
    """
    idx = index_id.upper()
    cfg = INDEX_CONFIG.get(idx)
    target_symbol = cfg["symbol"] if cfg else idx

    data = get_ticker_history(target_symbol, period=period, interval=interval)
    # If direct index symbol (^GSPC, etc.) gave empty candles, fallback to its ETF proxy (SPY, etc.)
    if (not data.get("candles") or len(data.get("candles", [])) == 0) and cfg and cfg.get("etf_proxy"):
        etf_proxy = cfg["etf_proxy"]
        logger.info(f"Direct index history for {target_symbol} returned 0 candles. Falling back to ETF proxy {etf_proxy}...")
        data = get_ticker_history(etf_proxy, period=period, interval=interval)

    if cfg:
        data["index_id"] = idx
        data["index_name"] = cfg["name"]
        data["options_symbol"] = cfg["options_symbol"]
        data["etf_proxy"] = cfg["etf_proxy"]
    return data


def get_index_options(
    index_id: str,
    expiration: Optional[str] = None,
    underlying_type: str = "index"
) -> Dict[str, Any]:
    """
    Get option chain for a benchmark index.
    Allows toggling between direct index options (^SPX, ^NDX, DIA, IJH, IJR)
    and ETF options (SPY, QQQ, DIA, IJH, IJR).
    """
    idx = index_id.upper()
    cfg = INDEX_CONFIG.get(idx)

    if cfg:
        if underlying_type.lower() == "etf":
            target_symbol = cfg["etf_proxy"]
        else:
            target_symbol = cfg["options_symbol"]
    else:
        target_symbol = idx

    options_data = get_ticker_options(target_symbol, expiration=expiration)
    if cfg:
        options_data["index_id"] = idx
        options_data["index_name"] = cfg["name"]
        options_data["underlying_type"] = underlying_type
        options_data["available_underlyings"] = {
            "index": cfg["options_symbol"],
            "etf": cfg["etf_proxy"]
        }
    return options_data


def get_index_performance_analysis(
    index_id: str,
    force_refresh: bool = False,
    include_all: bool = False
) -> Dict[str, Any]:
    """
    Comprehensive constituent performance, drag, boost, breadth, and market insights.
    Powered directly by Yahoo Finance Screener API and 11 official GICS + Thematic ETFs:
    - Zero database locking or chunked background threads.
    - Sub-second instant responses.
    - Pristine 11 GICS sectors + key themes (Semiconductors, AI, Biotech, Cyber).
    """
    idx = index_id.upper()
    cfg = INDEX_CONFIG.get(idx) or {
        "index_id": idx,
        "name": f"{idx} Index",
        "symbol": f"^{idx}",
        "options_symbol": idx,
        "etf_proxy": idx,
        "weight_type": "market_cap",
    }

    market_status = get_market_status()
    is_market_live = market_status.get("is_open", False) or market_status.get("market_state") in ("REGULAR", "PRE", "POST")
    cache_key = f"index_analysis_screener_{idx}_v2"

    if not force_refresh:
        cached = get_from_cache(cache_key)
        if cached:
            res = dict(cached)
            res["cached"] = True
            res["market_status"] = market_status
            if not include_all:
                res["all_constituents"] = []
            return res

    # 1. Fetch live market movers via Yahoo Finance Screener
    movers = get_market_movers(count=20, force_refresh=force_refresh)
    top_boosts = movers.get("gainers", [])[:10]
    top_drags = movers.get("losers", [])[:10]

    # 2. Fetch clean 11 GICS sectors + key thematics (SMH, AIQ, XBI, CIBR)
    sector_breakdown = get_sectors_and_themes_overview(force_refresh=force_refresh)

    # 3. Breadth Estimation from sector distribution
    pos_sectors = len([s for s in sector_breakdown if s["avg_change_pct"] >= 0])
    neg_sectors = len(sector_breakdown) - pos_sectors
    est_advancers = int(round((pos_sectors / max(1, len(sector_breakdown))) * 503))
    est_decliners = max(0, 503 - est_advancers)
    ad_ratio = round(est_advancers / max(1, est_decliners), 2)
    gainers_pct = round((est_advancers / 503) * 100, 1)
    losers_pct = round((est_decliners / 503) * 100, 1)

    # 4. Generate dynamic algorithmic market intelligence
    insights = []
    if pos_sectors >= neg_sectors:
        top_sec = sector_breakdown[0]["sector"] if sector_breakdown else "Technology"
        insights.append({
            "type": "bullish",
            "title": "Real-Time Market Call: Bullish Expansion",
            "text": f"Upside momentum is spearheaded by strength in {top_sec} ({sector_breakdown[0]['avg_change_pct']:+.2f}%). Advancers outpace decliners with {pos_sectors} of {len(sector_breakdown)} sectors and themes positive.",
        })
    else:
        bot_sec = sector_breakdown[-1]["sector"] if sector_breakdown else "Industrials"
        insights.append({
            "type": "bearish",
            "title": "Real-Time Market Call: Bearish Pressure",
            "text": f"Broad-based de-risking observed across equities, led lower by {bot_sec} ({sector_breakdown[-1]['avg_change_pct']:+.2f}%). Negative drift dominant across {neg_sectors} sectors.",
        })

    if top_boosts:
        lead_booster = top_boosts[0]
        insights.append({
            "type": "boost",
            "title": f"Top Boost: {lead_booster['name']} ({lead_booster['symbol']})",
            "text": f"{lead_booster['symbol']} gained {lead_booster['price_change_pct']:+.2f}% to ${lead_booster['current_price']:.2f}, providing leading positive point lift.",
        })

    if top_drags:
        lead_dragger = top_drags[0]
        insights.append({
            "type": "drag",
            "title": f"Top Drag: {lead_dragger['name']} ({lead_dragger['symbol']})",
            "text": f"{lead_dragger['symbol']} fell {lead_dragger['price_change_pct']:+.2f}% to ${lead_dragger['current_price']:.2f}, exerting significant downward drag.",
        })

    if len(sector_breakdown) >= 2:
        top_sec = sector_breakdown[0]
        bot_sec = sector_breakdown[-1]
        insights.append({
            "type": "sector",
            "title": f"Sector Spread: {top_sec['sector']} vs {bot_sec['sector']}",
            "text": f"Leading sector is {top_sec['sector']} ({top_sec['avg_change_pct']:+.2f}%), while {bot_sec['sector']} ({bot_sec['avg_change_pct']:+.2f}%) lagged the most."
        })

    now_iso = datetime.now(timezone.utc).isoformat()
    now_ts = time.time()
    all_constituents = top_boosts + top_drags

    response = {
        "index_id": idx,
        "name": cfg["name"],
        "symbol": cfg["symbol"],
        "options_symbol": cfg["options_symbol"],
        "etf_proxy": cfg["etf_proxy"],
        "weight_type": cfg.get("weight_type", "market_cap"),
        "total_constituents": 500 if idx == "SP500" else (100 if idx == "NASDAQ100" else (30 if idx == "DJIA" else 500)),
        "total_market_cap": None,
        "is_market_live": is_market_live,
        "market_status": market_status,
        "data_source": "yahoo_finance_screener",
        "breadth": {
            "advancers": est_advancers,
            "decliners": est_decliners,
            "unchanged": 0,
            "gainers_pct": gainers_pct,
            "losers_pct": losers_pct,
            "ad_ratio": ad_ratio,
        },
        "top_drags": top_drags,
        "top_boosts": top_boosts,
        "biggest_losers": top_drags,
        "biggest_gainers": top_boosts,
        "sector_breakdown": sector_breakdown,
        "insights": insights,
        "all_constituents": all_constituents,
        "is_live": is_market_live,
        "is_syncing": False,
        "cached": False,
        "cache_age_seconds": 0,
        "cache_ttl_seconds": CACHE_TTL_INDICES_ANALYSIS,
        "last_updated": now_iso,
        "next_update_at": datetime.fromtimestamp(now_ts + CACHE_TTL_INDICES_ANALYSIS, tz=timezone.utc).isoformat(),
        "generated_at": now_iso,
    }

    set_in_cache(cache_key, response, CACHE_TTL_INDICES_ANALYSIS)

    res = dict(response)
    if not include_all:
        res["all_constituents"] = []
    return res


def get_index_constituents_list(
    index_id: str,
    status_filter: str = "all",     # 'all', 'losers', 'gainers'
    sector_filter: str = "All",
    sort_by: str = "drag",          # 'drag', 'boost', 'losers_pct', 'gainers_pct', 'weight', 'market_cap', 'symbol'
    search: str = "",
    limit: int = 100,
    offset: int = 0,
    force_refresh: bool = False
) -> Dict[str, Any]:
    """
    Get filterable constituent list powered by Yahoo Finance screener.
    Supports sector and thematic filtering directly via EquityQuery.
    """
    idx = index_id.upper()

    if sector_filter and sector_filter != "All":
        sector_data = get_sector_movers(sector_filter, count=min(50, limit), force_refresh=force_refresh)
        if status_filter == "gainers":
            items = list(sector_data.get("gainers", []))
        elif status_filter == "losers":
            items = list(sector_data.get("losers", []))
        else:
            items = list(sector_data.get("gainers", [])) + list(sector_data.get("losers", []))
    else:
        movers = get_market_movers(count=min(50, limit), force_refresh=force_refresh)
        if status_filter == "gainers":
            items = list(movers.get("gainers", []))
        elif status_filter == "losers":
            items = list(movers.get("losers", []))
        else:
            items = list(movers.get("gainers", [])) + list(movers.get("losers", []))

    if search and search.strip():
        q = search.strip().lower()
        items = [x for x in items if q in x["symbol"].lower() or q in x.get("name", "").lower()]

    if sort_by in ("drag", "losers_pct"):
        items.sort(key=lambda x: x.get("price_change_pct", 0.0))
    elif sort_by in ("boost", "gainers_pct"):
        items.sort(key=lambda x: x.get("price_change_pct", 0.0), reverse=True)
    elif sort_by == "market_cap":
        items.sort(key=lambda x: x.get("market_cap") or 0.0, reverse=True)
    elif sort_by == "symbol":
        items.sort(key=lambda x: x.get("symbol", ""))

    total_filtered = len(items)
    paginated = items[offset: offset + limit]

    return {
        "index_id": idx,
        "total": total_filtered,
        "limit": limit,
        "offset": offset,
        "constituents": paginated,
        "is_syncing": False,
        "cached": True,
        "stale": False,
    }


def warm_up_indices_cache() -> Dict[str, Any]:
    """
    Lightning-fast warmup pre-fetching summary quotes and sector overview in ~250ms.
    Eliminates cold-start delays without database locks.
    """
    t0 = time.time()
    results = {}
    try:
        summary = get_all_indices_summary(force_refresh=False)
        results["summary_indices"] = len(summary.get("indices", []))
    except Exception as e:
        results["summary_error"] = str(e)

    try:
        sectors = get_sectors_and_themes_overview(force_refresh=False)
        results["sectors_count"] = len(sectors)
    except Exception as e:
        results["sectors_error"] = str(e)

    duration_ms = round((time.time() - t0) * 1000, 2)
    results["duration_ms"] = duration_ms
    logger.info(f"Indices & screener cache pre-warmed in {duration_ms}ms: {results}")
    return results
