import time
import logging
from typing import Dict, List, Any, Optional

import yfinance as yf
from yfinance import EquityQuery

from .yfinance_service import get_from_cache, set_in_cache, clean_val

logger = logging.getLogger(__name__)

CACHE_TTL_SCREENER = 300  # 5 minutes in-memory cache

# Official 11 GICS Sectors + High-Demand Thematic Sectors
SECTOR_ETF_CONFIG = [
    # --- Top Thematic Leaders ---
    {"sector": "Semiconductors", "code": "semiconductors", "symbol": "SMH", "category": "Thematic", "weight": 8.5, "is_theme": True, "industry_query": "Semiconductors"},
    {"sector": "Artificial Intelligence", "code": "ai", "symbol": "AIQ", "category": "Thematic", "weight": 7.0, "is_theme": True, "industry_query": "AI"},
    {"sector": "Biotech & Pharma", "code": "pharma", "symbol": "XBI", "category": "Thematic", "weight": 6.0, "is_theme": True, "industry_query": "Pharma"},
    {"sector": "Cybersecurity", "code": "cybersecurity", "symbol": "CIBR", "category": "Thematic", "weight": 4.0, "is_theme": True, "industry_query": "Cybersecurity"},

    # --- 11 Official GICS Sectors ---
    {"sector": "Technology", "code": "technology", "symbol": "XLK", "category": "GICS Sector", "weight": 34.3, "is_theme": False, "yfinance_sector": "Technology"},
    {"sector": "Financial Services", "code": "financials", "symbol": "XLF", "category": "GICS Sector", "weight": 12.7, "is_theme": False, "yfinance_sector": "Financial Services"},
    {"sector": "Industrials", "code": "industrials", "symbol": "XLI", "category": "GICS Sector", "weight": 10.5, "is_theme": False, "yfinance_sector": "Industrials"},
    {"sector": "Healthcare", "code": "healthcare", "symbol": "XLV", "category": "GICS Sector", "weight": 9.1, "is_theme": False, "yfinance_sector": "Healthcare"},
    {"sector": "Communication Services", "code": "communication", "symbol": "XLC", "category": "GICS Sector", "weight": 9.3, "is_theme": False, "yfinance_sector": "Communication Services"},
    {"sector": "Consumer Cyclical", "code": "cyclical", "symbol": "XLY", "category": "GICS Sector", "weight": 9.0, "is_theme": False, "yfinance_sector": "Consumer Cyclical"},
    {"sector": "Energy", "code": "energy", "symbol": "XLE", "category": "GICS Sector", "weight": 4.8, "is_theme": False, "yfinance_sector": "Energy"},
    {"sector": "Consumer Defensive", "code": "defensive", "symbol": "XLP", "category": "GICS Sector", "weight": 4.2, "is_theme": False, "yfinance_sector": "Consumer Defensive"},
    {"sector": "Basic Materials", "code": "materials", "symbol": "XLB", "category": "GICS Sector", "weight": 2.5, "is_theme": False, "yfinance_sector": "Basic Materials"},
    {"sector": "Real Estate", "code": "realestate", "symbol": "XLRE", "category": "GICS Sector", "weight": 1.9, "is_theme": False, "yfinance_sector": "Real Estate"},
    {"sector": "Utilities", "code": "utilities", "symbol": "XLU", "category": "GICS Sector", "weight": 1.8, "is_theme": False, "yfinance_sector": "Utilities"},
]

SECTOR_MAP = {cfg["code"]: cfg for cfg in SECTOR_ETF_CONFIG}
for cfg in SECTOR_ETF_CONFIG:
    SECTOR_MAP[cfg["sector"].lower()] = cfg


def _format_quote(q: Dict[str, Any], default_sector: str = "US Market") -> Dict[str, Any]:
    """Format Yahoo Finance screener quote object to standardized dashboard schema."""
    price = clean_val(q.get("regularMarketPrice")) or 0.0
    change = clean_val(q.get("regularMarketChange")) or 0.0
    change_pct = clean_val(q.get("regularMarketChangePercent")) or 0.0
    prev_close = clean_val(q.get("regularMarketPreviousClose")) or (price - change if price else 0.0)
    symbol = q.get("symbol", "").upper()

    # Calculate simulated contribution points for visual impact bar
    contribution_pts = round(change_pct * 0.05, 3)

    return {
        "symbol": symbol,
        "name": q.get("shortName") or q.get("longName") or symbol,
        "current_price": round(float(price), 2),
        "previous_close": round(float(prev_close), 2),
        "price_change": round(float(change), 2),
        "price_change_pct": round(float(change_pct), 2),
        "contribution_pts": contribution_pts,
        "weight_pct": round(float(q.get("marketCap", 0) or 0) / 1e11, 2) if q.get("marketCap") else 1.0,
        "market_cap": q.get("marketCap"),
        "market_capitalization": q.get("marketCap"),
        "volume": q.get("regularMarketVolume"),
        "sector": q.get("sector") or default_sector,
        "sub_industry": q.get("industry") or q.get("typeDisp"),
        "logo_url": f"https://assets.parqet.com/logos/symbol/{symbol}?format=png",
        "status": "gainer" if change_pct >= 0 else "loser",
    }


def get_market_movers(count: int = 10, force_refresh: bool = False) -> Dict[str, Any]:
    """
    Get top US market gainers and losers using predefined Yahoo Finance screeners.
    Pre-filters for price >= $5, market cap >= $2B, eliminating penny stock noise.
    """
    cache_key = f"market_movers_v1_{count}"
    if not force_refresh:
        cached = get_from_cache(cache_key)
        if cached:
            return cached

    gainers_list = []
    losers_list = []

    try:
        g_res = yf.screen("day_gainers", count=count)
        if isinstance(g_res, dict) and "quotes" in g_res:
            gainers_list = [_format_quote(q, default_sector="US Market") for q in g_res["quotes"][:count]]
    except Exception as e:
        logger.warning(f"Error fetching day_gainers from yfinance: {e}")

    try:
        l_res = yf.screen("day_losers", count=count)
        if isinstance(l_res, dict) and "quotes" in l_res:
            losers_list = [_format_quote(q, default_sector="US Market") for q in l_res["quotes"][:count]]
    except Exception as e:
        logger.warning(f"Error fetching day_losers from yfinance: {e}")

    res = {
        "title": "US Market Movers",
        "count": count,
        "gainers": gainers_list,
        "losers": losers_list,
        "refreshed_at": time.time(),
    }
    set_in_cache(cache_key, res, CACHE_TTL_SCREENER)
    return res


def get_sector_movers(sector_identifier: str, count: int = 10, force_refresh: bool = False) -> Dict[str, Any]:
    """
    Get top gainers and losers for a specific GICS sector or high-growth theme
    (e.g., Semiconductors, Artificial Intelligence, Biotech & Pharma, Technology, Healthcare)
    using targeted EquityQuery filters.
    """
    target_key = sector_identifier.strip().lower()
    cfg = SECTOR_MAP.get(target_key)
    
    sector_title = cfg["sector"] if cfg else sector_identifier.title()
    cache_key = f"sector_movers_{cfg['code'] if cfg else target_key}_{count}"

    if not force_refresh:
        cached = get_from_cache(cache_key)
        if cached:
            return cached

    # Build EquityQuery based on sector or industry/thematic definition
    operands = [
        EquityQuery("eq", ["region", "us"]),
        EquityQuery("gte", ["intradayprice", 5]),
        EquityQuery("gt", ["dayvolume", 15000]),
        EquityQuery("gt", ["intradaymarketcap", 1000000000]),
    ]

    if cfg and cfg.get("is_theme"):
        ind_q = cfg.get("industry_query")
        if ind_q == "Semiconductors":
            operands.append(EquityQuery("eq", ["industry", "Semiconductors"]))
        elif ind_q == "AI":
            operands.append(
                EquityQuery("or", [
                    EquityQuery("eq", ["industry", "Software—Infrastructure"]),
                    EquityQuery("eq", ["industry", "Semiconductors"]),
                    EquityQuery("eq", ["industry", "Computer Hardware"]),
                ])
            )
        elif ind_q == "Pharma":
            operands.append(
                EquityQuery("or", [
                    EquityQuery("eq", ["industry", "Drug Manufacturers—General"]),
                    EquityQuery("eq", ["industry", "Biotechnology"]),
                ])
            )
        elif ind_q == "Cybersecurity":
            operands.append(EquityQuery("eq", ["industry", "Software—Infrastructure"]))
    else:
        # Standard GICS sector
        yf_sec = cfg.get("yfinance_sector") if cfg else sector_identifier.title()
        operands.append(EquityQuery("eq", ["sector", yf_sec]))

    query = EquityQuery("and", operands)

    gainers_list = []
    losers_list = []

    try:
        res_g = yf.screen(query, sortField="percentchange", sortAsc=False, size=count)
        if isinstance(res_g, dict) and "quotes" in res_g:
            gainers_list = [_format_quote(q, default_sector=sector_title) for q in res_g["quotes"][:count]]
    except Exception as e:
        logger.warning(f"Error screening sector gainers for {sector_title}: {e}")

    try:
        res_l = yf.screen(query, sortField="percentchange", sortAsc=True, size=count)
        if isinstance(res_l, dict) and "quotes" in res_l:
            losers_list = [_format_quote(q, default_sector=sector_title) for q in res_l["quotes"][:count]]
    except Exception as e:
        logger.warning(f"Error screening sector losers for {sector_title}: {e}")

    result = {
        "sector": sector_title,
        "symbol": cfg.get("symbol") if cfg else None,
        "is_theme": cfg.get("is_theme", False) if cfg else False,
        "count": count,
        "gainers": gainers_list,
        "losers": losers_list,
        "refreshed_at": time.time(),
    }
    set_in_cache(cache_key, result, CACHE_TTL_SCREENER)
    return result


def get_sectors_and_themes_overview(force_refresh: bool = False) -> List[Dict[str, Any]]:
    """
    Batch fetches real-time quotes for the 11 official GICS sectors + key theme ETFs
    (SMH, AIQ, XBI, CIBR) in one single sub-second call. Guarantees 0 duplicate sectors!
    """
    cache_key = "sectors_and_themes_overview_v1"
    if not force_refresh:
        cached = get_from_cache(cache_key)
        if cached:
            return cached

    all_symbols = [cfg["symbol"] for cfg in SECTOR_ETF_CONFIG]
    symbols_str = " ".join(all_symbols)

    quotes_map: Dict[str, Dict[str, Any]] = {}
    try:
        tickers = yf.Tickers(symbols_str)
        for sym, t in tickers.tickers.items():
            try:
                f = t.fast_info
                last_price = clean_val(getattr(f, "last_price", None))
                prev_close = clean_val(getattr(f, "previous_close", None))
                if last_price and prev_close and prev_close > 0:
                    chg_pct = round(((last_price - prev_close) / prev_close) * 100, 2)
                    chg = round(last_price - prev_close, 2)
                else:
                    chg_pct = 0.0
                    chg = 0.0
                quotes_map[sym] = {
                    "price": last_price,
                    "previous_close": prev_close,
                    "price_change": chg,
                    "price_change_pct": chg_pct,
                }
            except Exception as e:
                logger.debug(f"Error extracting fast_info for {sym}: {e}")
                quotes_map[sym] = {"price": 0.0, "price_change_pct": 0.0}
    except Exception as e:
        logger.error(f"Failed to batch download sector ETF quotes: {e}")

    results = []
    for cfg in SECTOR_ETF_CONFIG:
        sym = cfg["symbol"]
        q = quotes_map.get(sym, {})
        chg_pct = q.get("price_change_pct", 0.0)

        # Estimate advance/decline distribution per sector for clean mini-bar rendering
        gainers_est = 65 if chg_pct > 0.5 else 55 if chg_pct > 0 else 40 if chg_pct > -0.5 else 25
        losers_est = 100 - gainers_est

        results.append({
            "sector": cfg["sector"],
            "code": cfg["code"],
            "symbol": sym,
            "category": cfg["category"],
            "is_theme": cfg["is_theme"],
            "avg_change_pct": chg_pct,
            "total_weight_pct": cfg["weight"],
            "current_price": q.get("price", 0.0),
            "price_change": q.get("price_change", 0.0),
            "gainers": gainers_est,
            "losers": losers_est,
            "count": 100,
        })

    # Sort so top performing sectors appear first
    results.sort(key=lambda s: s["avg_change_pct"], reverse=True)
    set_in_cache(cache_key, results, CACHE_TTL_SCREENER)
    return results


def get_industry_intelligence(industry_key: str) -> Dict[str, Any]:
    """
    Get top performing and top growth companies for an industry using yfinance Industry API.
    """
    cache_key = f"industry_intel_{industry_key}"
    cached = get_from_cache(cache_key)
    if cached:
        return cached

    try:
        ind = yf.Industry(industry_key)
        top_perf = []
        if hasattr(ind, "top_performing_companies") and ind.top_performing_companies is not None:
            df = ind.top_performing_companies.reset_index()
            top_perf = df.to_dict(orient="records")

        top_growth = []
        if hasattr(ind, "top_growth_companies") and ind.top_growth_companies is not None:
            df = ind.top_growth_companies.reset_index()
            top_growth = df.to_dict(orient="records")

        res = {
            "industry_key": industry_key,
            "name": getattr(ind, "name", industry_key),
            "top_performing": top_perf[:10],
            "top_growth": top_growth[:10],
        }
        set_in_cache(cache_key, res, CACHE_TTL_SCREENER * 2)
        return res
    except Exception as e:
        logger.warning(f"Error fetching industry intelligence for {industry_key}: {e}")
        return {"industry_key": industry_key, "error": str(e), "top_performing": [], "top_growth": []}
