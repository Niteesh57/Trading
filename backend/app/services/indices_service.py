import time
import math
import logging
from datetime import datetime, timezone
import zoneinfo
from typing import Dict, List, Any, Optional

import yfinance as yf
import pandas as pd
import numpy as np

from ..db.database import get_db
from .yfinance_service import (
    get_ticker_history,
    get_ticker_options,
    get_from_cache,
    set_in_cache,
    sanitize_for_json,
    clean_val,
)

logger = logging.getLogger(__name__)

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

CACHE_TTL_INDICES_SUMMARY = 45  # 45 seconds for smooth 1-minute auto-refresh
CACHE_TTL_INDICES_ANALYSIS = 60 # 60 seconds


def get_market_status() -> Dict[str, Any]:
    """
    Evaluate current US Equity Market (NYSE/NASDAQ) trading status.
    Market Hours: Mon-Fri 09:30 - 16:00 US Eastern Time.
    Pre-market: 04:00 - 09:30 ET.
    Post-market: 16:00 - 20:00 ET.
    """
    try:
        ny_tz = zoneinfo.ZoneInfo("America/New_York")
    except Exception:
        ny_tz = timezone.utc

    now_ny = datetime.now(ny_tz)
    weekday = now_ny.weekday()  # 0=Monday, 6=Sunday
    current_time_val = now_ny.hour * 60 + now_ny.minute

    is_open = False
    market_state = "CLOSED"
    status_label = "Market Closed"

    # Monday through Friday
    if 0 <= weekday <= 4:
        # Regular trading: 9:30 AM (570) to 4:00 PM (960)
        if 570 <= current_time_val < 960:
            is_open = True
            market_state = "REGULAR"
            status_label = "US Market Open"
        elif 240 <= current_time_val < 570:
            is_open = False
            market_state = "PRE"
            status_label = "Pre-Market Trading"
        elif 960 <= current_time_val < 1200:
            is_open = False
            market_state = "POST"
            status_label = "After-Hours Trading"
        else:
            is_open = False
            market_state = "CLOSED"
            status_label = "Market Closed"
    else:
        is_open = False
        market_state = "CLOSED"
        status_label = "Weekend Closed"

    return {
        "is_open": is_open,
        "market_state": market_state,
        "status_label": status_label,
        "current_time_et": now_ny.strftime("%I:%M:%S %p ET"),
        "date_et": now_ny.strftime("%Y-%m-%d"),
        "day_of_week": now_ny.strftime("%A"),
    }


def get_all_indices_summary() -> Dict[str, Any]:
    """
    Fetch live summary quotes and 5-day sparklines for all benchmark indices.
    Cached for 45s to support 1-minute auto-refresh with optimal performance.
    """
    cache_key = "indices_summary_all_v2"
    cached = get_from_cache(cache_key)
    if cached:
        # Update current live clock inside cached result
        cached["market_status"] = get_market_status()
        return cached

    symbols = [cfg["symbol"] for cfg in INDEX_CONFIG.values()]
    symbols_str = " ".join(symbols)

    quotes_map: Dict[str, Dict[str, Any]] = {}
    sparklines_map: Dict[str, List[float]] = {}

    # 1. Fetch real-time fast_info in batch
    try:
        tickers = yf.Tickers(symbols_str)
        for sym, t in tickers.tickers.items():
            try:
                f = t.fast_info
                last_price = clean_val(getattr(f, "last_price", None))
                prev_close = clean_val(getattr(f, "previous_close", None))
                day_high = clean_val(getattr(f, "day_high", None))
                day_low = clean_val(getattr(f, "day_low", None))
                year_high = clean_val(getattr(f, "year_high", None))
                year_low = clean_val(getattr(f, "year_low", None))

                price_change = None
                price_change_pct = None
                if last_price is not None and prev_close is not None and prev_close > 0:
                    price_change = round(last_price - prev_close, 2)
                    price_change_pct = round(((last_price - prev_close) / prev_close) * 100, 2)

                quotes_map[sym] = {
                    "current_price": last_price,
                    "previous_close": prev_close,
                    "price_change": price_change,
                    "price_change_pct": price_change_pct,
                    "day_high": day_high,
                    "day_low": day_low,
                    "year_high": year_high,
                    "year_low": year_low,
                }
            except Exception as e:
                logger.warning(f"Error fetching fast_info for {sym}: {e}")
                quotes_map[sym] = {}
    except Exception as e:
        logger.error(f"Failed to fetch batch tickers fast_info: {e}")

    # 2. Fetch 5-day sparklines batch
    try:
        hist_df = yf.download(
            symbols,
            period="5d",
            interval="1d",
            progress=False,
            auto_adjust=True
        )
        if isinstance(hist_df, pd.DataFrame) and "Close" in hist_df.columns:
            close_df = hist_df["Close"]
            for sym in symbols:
                if sym in close_df.columns:
                    series = close_df[sym].dropna().tolist()
                    clean_series = [round(float(v), 2) for v in series if not (math.isnan(v) or math.isinf(v))]
                    sparklines_map[sym] = clean_series
    except Exception as e:
        logger.warning(f"Failed to download 5d sparklines: {e}")

    # 3. Retrieve constituent counts from SQLite database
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

    # 4. Construct enriched response list
    indices_list = []
    for idx_id, cfg in INDEX_CONFIG.items():
        sym = cfg["symbol"]
        q = quotes_map.get(sym, {})
        sparkline = sparklines_map.get(sym, [])

        # Fallback values if quote failed
        current_price = q.get("current_price")
        prev_close = q.get("previous_close")
        if (current_price is None or prev_close is None) and sparkline:
            current_price = sparkline[-1] if sparkline else None
            prev_close = sparkline[-2] if len(sparkline) > 1 else current_price
            if current_price and prev_close:
                q["price_change"] = round(current_price - prev_close, 2)
                q["price_change_pct"] = round(((current_price - prev_close) / prev_close) * 100, 2)

        indices_list.append({
            "index_id": idx_id,
            "symbol": sym,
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
            "current_price": current_price,
            "previous_close": prev_close,
            "price_change": q.get("price_change"),
            "price_change_pct": q.get("price_change_pct"),
            "day_high": q.get("day_high"),
            "day_low": q.get("day_low"),
            "year_high": q.get("year_high"),
            "year_low": q.get("year_low"),
            "sparkline": sparkline,
        })

    response = {
        "market_status": get_market_status(),
        "indices": indices_list,
        "refreshed_at": datetime.now(timezone.utc).isoformat(),
        "refresh_interval_seconds": 60,
    }

    set_in_cache(cache_key, response, CACHE_TTL_INDICES_SUMMARY)
    return response


def get_index_history(index_id: str, period: str = "6mo", interval: str = "1d") -> Dict[str, Any]:
    """
    Get historical OHLCV candles and full technical indicators for a benchmark index.
    """
    idx = index_id.upper()
    cfg = INDEX_CONFIG.get(idx)
    target_symbol = cfg["symbol"] if cfg else idx

    data = get_ticker_history(target_symbol, period=period, interval=interval)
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


def get_index_performance_analysis(index_id: str) -> Dict[str, Any]:
    """
    Comprehensive constituent performance, drag, boost, breadth, and market insights.
    Calculates:
      1. Advances / Declines breadth (Gainers vs Losers count and %)
      2. Weights: Market-cap weighted or price-weighted (DJIA)
      3. Point Drag / Boost Contribution = (Weight * DayChangePct) / 100
      4. Top 10 Drags (Worst losers dragging index down with red highlight)
      5. Top 10 Boosts (Top gainers lifting index up with green highlight)
      6. Biggest % Losers & Gainers
      7. Sector performance breakdown
      8. Natural language algorithmic market insights
    """
    idx = index_id.upper()
    cfg = INDEX_CONFIG.get(idx)
    if not cfg:
        # Default fallback config if unknown index
        cfg = {
            "index_id": idx,
            "symbol": f"^{idx}",
            "options_symbol": idx,
            "etf_proxy": idx,
            "name": f"{idx} Index",
            "weight_type": "market_cap",
            "icon_url": None,
            "description": f"Index {idx}"
        }

    cache_key = f"index_analysis_{idx}_v3"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    # Handle Volatility Index (VIX) gracefully: VIX has no stock constituents
    if idx == "VIX" or cfg.get("weight_type") == "sentiment":
        vix_summary = get_all_indices_summary()
        vix_item = next((i for i in vix_summary.get("indices", []) if i.get("index_id") == "VIX"), None)
        vix_val = vix_item["current_price"] if (vix_item and vix_item.get("current_price")) else 16.13
        vix_change = vix_item["price_change_pct"] if (vix_item and vix_item.get("price_change_pct")) else 0.0

        regime = "Low Volatility / Complacency" if vix_val < 15 else "Normal Volatility Regime" if vix_val < 22 else "Elevated Fear / Hedging" if vix_val < 30 else "Extreme Panic / Liquidation"
        regime_type = "bullish" if vix_val < 18 else "neutral" if vix_val < 25 else "bearish"

        insights = [
            {
                "type": regime_type,
                "title": f"Volatility Regime: {regime}",
                "text": f"VIX is trading at {vix_val:.2f} ({vix_change:+.2f}%). Reflects 30-day forward annualized market volatility derived from S&P 500 option variance.",
            },
            {
                "type": "bullish" if vix_val < 20 else "bearish",
                "title": "Institutional Hedging Demand",
                "text": "Options pricing reflects " + ("calm, steady equity hedging conditions." if vix_val < 20 else "increased tail-risk protection demand across institutional books."),
            },
            {
                "type": "neutral",
                "title": "Baseline Expectations",
                "text": "Long-term historical median VIX level is ~17.5. Sub-15 indicates complacency, while surges above 28 signal heightened downside turbulence.",
            }
        ]

        res = {
            "index_id": "VIX",
            "name": cfg["name"],
            "is_volatility_index": True,
            "total_constituents": 0,
            "breadth": {
                "advancers": 0,
                "decliners": 0,
                "unchanged": 0,
                "ad_ratio": 1.0,
                "gainers_pct": 0,
                "losers_pct": 0,
            },
            "top_drags": [],
            "top_boosts": [],
            "top_gainers_pct": [],
            "top_losers_pct": [],
            "sector_performance": [],
            "insights": insights,
            "total_market_cap": None,
        }
        set_in_cache(cache_key, res, CACHE_TTL_INDICES_ANALYSIS)
        return res

    weight_type = cfg.get("weight_type", "market_cap")

    # Fetch all active constituents from SQLite database
    sql = """
    SELECT 
        c.symbol,
        COALESCE(p.name, s.name, c.symbol) AS name,
        p.current_price,
        p.price_change,
        p.price_change_pct,
        p.market_capitalization,
        COALESCE(p.sector, c.sector, 'Other') AS sector,
        p.sub_industry,
        p.logo_url
    FROM index_constituents c
    JOIN stocks s ON c.symbol = s.symbol
    LEFT JOIN company_profiles p ON c.symbol = p.symbol
    WHERE c.index_id = ? AND c.is_active = 1;
    """

    with get_db() as conn:
        rows = [dict(r) for r in conn.execute(sql, (idx,)).fetchall()]

    if not rows:
        return {
            "index_id": idx,
            "name": cfg["name"],
            "error": f"No active constituents found for index {idx}",
            "total_constituents": 0,
        }

    total_constituents = len(rows)

    # Calculate total base for weighting
    if weight_type == "price":
        # DJIA is price-weighted
        total_weight_base = sum((r["current_price"] or 0) for r in rows)
    else:
        # Standard market-cap weighted (S&P 500, Nasdaq-100, MidCap, SmallCap)
        total_weight_base = sum((r["market_capitalization"] or 0) for r in rows)

    total_market_cap = sum((r["market_capitalization"] or 0) for r in rows)

    # Process items and compute weight & contribution
    items = []
    advancers = 0
    decliners = 0
    unchanged = 0

    sector_groups: Dict[str, Dict[str, Any]] = {}

    for r in rows:
        sym = r["symbol"]
        price = clean_val(r["current_price"])
        pct_change = clean_val(r["price_change_pct"]) or 0.0
        cap = clean_val(r["market_capitalization"]) or 0.0
        sector = r["sector"] or "Other"

        # Calculate weight
        if weight_type == "price":
            weight = ((price or 0.0) / total_weight_base * 100.0) if total_weight_base > 0 else 0.0
        else:
            weight = (cap / total_weight_base * 100.0) if total_weight_base > 0 else 0.0

        # Contribution = (Weight % * Day Change %) / 100
        contrib = (weight * pct_change) / 100.0

        # Breadth tally
        if pct_change > 0.01:
            advancers += 1
            status = "gainer"
        elif pct_change < -0.01:
            decliners += 1
            status = "loser"
        else:
            unchanged += 1
            status = "flat"

        item = {
            "symbol": sym,
            "name": r["name"],
            "current_price": price,
            "price_change": clean_val(r["price_change"]),
            "price_change_pct": round(pct_change, 2),
            "market_capitalization": cap,
            "sector": sector,
            "sub_industry": r["sub_industry"],
            "logo_url": r["logo_url"],
            "weight_pct": round(weight, 3),
            "contribution_pts": round(contrib, 4),
            "status": status,
        }
        items.append(item)

        # Sector aggregation
        if sector not in sector_groups:
            sector_groups[sector] = {
                "sector": sector,
                "count": 0,
                "gainers": 0,
                "losers": 0,
                "total_cap": 0.0,
                "total_weight": 0.0,
                "changes": [],
            }
        sec_g = sector_groups[sector]
        sec_g["count"] += 1
        sec_g["total_cap"] += cap
        sec_g["total_weight"] += weight
        sec_g["changes"].append(pct_change)
        if status == "gainer":
            sec_g["gainers"] += 1
        elif status == "loser":
            sec_g["losers"] += 1

    # Sector summary
    sector_summary = []
    for sec, data in sector_groups.items():
        avg_change = float(np.mean(data["changes"])) if data["changes"] else 0.0
        sector_summary.append({
            "sector": sec,
            "count": data["count"],
            "gainers": data["gainers"],
            "losers": data["losers"],
            "avg_change_pct": round(avg_change, 2),
            "total_weight_pct": round(data["total_weight"], 2),
            "total_market_cap": data["total_cap"],
        })
    sector_summary.sort(key=lambda s: s["avg_change_pct"], reverse=True)

    # Rank Top Drags (most negative contribution)
    top_drags = sorted([x for x in items if x["contribution_pts"] < 0], key=lambda x: x["contribution_pts"])[:10]

    # Rank Top Boosts (most positive contribution)
    top_boosts = sorted([x for x in items if x["contribution_pts"] > 0], key=lambda x: x["contribution_pts"], reverse=True)[:10]

    # Rank Biggest % Losers
    biggest_losers = sorted(items, key=lambda x: x["price_change_pct"])[:10]

    # Rank Biggest % Gainers
    biggest_gainers = sorted(items, key=lambda x: x["price_change_pct"], reverse=True)[:10]

    # Calculate Market Breadth metrics
    ad_ratio = round(advancers / decliners, 2) if decliners > 0 else float(advancers)
    gainers_pct = round((advancers / total_constituents) * 100, 1) if total_constituents else 0.0
    losers_pct = round((decliners / total_constituents) * 100, 1) if total_constituents else 0.0

    # Generate Automated Market Insights
    insights = []
    # 1. Breadth Insight
    if advancers > decliners * 1.5:
        insights.append({
            "type": "bullish",
            "title": "Strong Bullish Breadth",
            "text": f"Advancers lead decliners {advancers} to {decliners} ({ad_ratio}:1 A/D ratio), with {gainers_pct}% of the index trading higher."
        })
    elif decliners > advancers * 1.5:
        insights.append({
            "type": "bearish",
            "title": "Bearish Market Pressure",
            "text": f"Decliners dominate advancers {decliners} to {advancers} ({losers_pct}% down), indicating broad-based selling across constituents."
        })
    else:
        insights.append({
            "type": "neutral",
            "title": "Balanced Market Breadth",
            "text": f"Even distribution with {advancers} advancers vs {decliners} decliners ({unchanged} flat)."
        })

    # 2. Key Drag Insight
    if top_drags:
        lead_dragger = top_drags[0]
        dragger_names = ", ".join([f"{d['symbol']} ({d['price_change_pct']}%)" for d in top_drags[:2]])
        insights.append({
            "type": "drag",
            "title": f"Top Drag: {lead_dragger['name']}",
            "text": f"Index downward momentum is led by {dragger_names}, accounting for {abs(lead_dragger['contribution_pts']):.3f} pts of weighted drag."
        })

    # 3. Key Boost Insight
    if top_boosts:
        lead_booster = top_boosts[0]
        booster_names = ", ".join([f"{b['symbol']} (+{b['price_change_pct']}%)" for b in top_boosts[:2]])
        insights.append({
            "type": "boost",
            "title": f"Top Boost: {lead_booster['name']}",
            "text": f"Index lift is spearheaded by {booster_names}, providing +{lead_booster['contribution_pts']:.3f} pts of positive support."
        })

    # 4. Sector Insight
    if sector_summary:
        top_sec = sector_summary[0]
        bot_sec = sector_summary[-1]
        insights.append({
            "type": "sector",
            "title": f"Sector Spread: {top_sec['sector']} vs {bot_sec['sector']}",
            "text": f"Leading sector is {top_sec['sector']} (+{top_sec['avg_change_pct']}%), while {bot_sec['sector']} ({bot_sec['avg_change_pct']}%) lagged the most."
        })

    response = {
        "index_id": idx,
        "name": cfg["name"],
        "symbol": cfg["symbol"],
        "options_symbol": cfg["options_symbol"],
        "etf_proxy": cfg["etf_proxy"],
        "weight_type": weight_type,
        "total_constituents": total_constituents,
        "total_market_cap": total_market_cap,
        "breadth": {
            "advancers": advancers,
            "decliners": decliners,
            "unchanged": unchanged,
            "gainers_pct": gainers_pct,
            "losers_pct": losers_pct,
            "ad_ratio": ad_ratio,
        },
        "top_drags": top_drags,
        "top_boosts": top_boosts,
        "biggest_losers": biggest_losers,
        "biggest_gainers": biggest_gainers,
        "sector_breakdown": sector_summary,
        "insights": insights,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }

    set_in_cache(cache_key, response, CACHE_TTL_INDICES_ANALYSIS)
    return response


def get_index_constituents_list(
    index_id: str,
    status_filter: str = "all",     # 'all', 'losers', 'gainers'
    sector_filter: str = "All",
    sort_by: str = "drag",          # 'drag', 'boost', 'losers_pct', 'gainers_pct', 'weight', 'market_cap', 'symbol'
    search: str = "",
    limit: int = 100,
    offset: int = 0
) -> Dict[str, Any]:
    """
    Get filterable, sortable list of all constituents with live performance metrics.
    """
    analysis = get_index_performance_analysis(index_id)
    if "error" in analysis:
        return analysis

    idx = index_id.upper()
    if idx == "VIX" or analysis.get("is_volatility_index"):
        return {
            "index_id": idx,
            "total": 0,
            "limit": limit,
            "offset": offset,
            "constituents": []
        }

    cfg = INDEX_CONFIG.get(idx, {})
    weight_type = cfg.get("weight_type", "market_cap")

    sql = """
    SELECT 
        c.symbol,
        COALESCE(p.name, s.name, c.symbol) AS name,
        p.current_price,
        p.price_change,
        p.price_change_pct,
        p.market_capitalization,
        COALESCE(p.sector, c.sector, 'Other') AS sector,
        p.sub_industry,
        p.logo_url
    FROM index_constituents c
    JOIN stocks s ON c.symbol = s.symbol
    LEFT JOIN company_profiles p ON c.symbol = p.symbol
    WHERE c.index_id = ? AND c.is_active = 1;
    """

    with get_db() as conn:
        rows = [dict(r) for r in conn.execute(sql, (idx,)).fetchall()]

    if weight_type == "price":
        total_weight_base = sum((r["current_price"] or 0) for r in rows)
    else:
        total_weight_base = sum((r["market_capitalization"] or 0) for r in rows)

    items = []
    for r in rows:
        sym = r["symbol"]
        name = r["name"]
        price = clean_val(r["current_price"])
        pct_change = clean_val(r["price_change_pct"]) or 0.0
        cap = clean_val(r["market_capitalization"]) or 0.0
        sector = r["sector"] or "Other"

        if weight_type == "price":
            weight = ((price or 0.0) / total_weight_base * 100.0) if total_weight_base > 0 else 0.0
        else:
            weight = (cap / total_weight_base * 100.0) if total_weight_base > 0 else 0.0

        contrib = (weight * pct_change) / 100.0

        if pct_change > 0.01:
            status = "gainer"
        elif pct_change < -0.01:
            status = "loser"
        else:
            status = "flat"

        # Apply Filters
        if status_filter == "losers" and status != "loser":
            continue
        if status_filter == "gainers" and status != "gainer":
            continue
        if sector_filter and sector_filter != "All" and sector != sector_filter:
            continue
        if search:
            q = search.lower().strip()
            if q not in sym.lower() and q not in name.lower():
                continue

        items.append({
            "symbol": sym,
            "name": name,
            "current_price": price,
            "price_change": clean_val(r["price_change"]),
            "price_change_pct": round(pct_change, 2),
            "market_capitalization": cap,
            "sector": sector,
            "sub_industry": r["sub_industry"],
            "logo_url": r["logo_url"],
            "weight_pct": round(weight, 3),
            "contribution_pts": round(contrib, 4),
            "status": status,
        })

    # Sort
    if sort_by == "drag":
        items.sort(key=lambda x: x["contribution_pts"])
    elif sort_by == "boost":
        items.sort(key=lambda x: x["contribution_pts"], reverse=True)
    elif sort_by == "losers_pct":
        items.sort(key=lambda x: x["price_change_pct"])
    elif sort_by == "gainers_pct":
        items.sort(key=lambda x: x["price_change_pct"], reverse=True)
    elif sort_by == "weight":
        items.sort(key=lambda x: x["weight_pct"], reverse=True)
    elif sort_by == "market_cap":
        items.sort(key=lambda x: x["market_capitalization"] or 0, reverse=True)
    elif sort_by == "symbol":
        items.sort(key=lambda x: x["symbol"])

    total_filtered = len(items)
    paginated = items[offset: offset + limit]

    return {
        "index_id": idx,
        "total": total_filtered,
        "limit": limit,
        "offset": offset,
        "constituents": paginated
    }
