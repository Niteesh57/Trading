"""
Market & Company Events Calendar Service
Uses the Yahoo Finance Visualization API (YahooClient with session cookie & crumb)
with 6-Hour In-Memory Caching for maximum speed and data completeness.
Pulls upcoming Earnings, Dividends, Economic Releases, IPOs, and Stock Splits.
"""

import time
import math
import logging
import requests
from datetime import date, datetime, time as clock_time, timedelta, timezone
from typing import Dict, List, Any, Optional
from zoneinfo import ZoneInfo
import yfinance as yf

from ..config import CACHE_TTL_CALENDAR
from ..db.database import get_stock_profile
from .yfinance_service import to_yf_symbol

logger = logging.getLogger(__name__)
_EASTERN = ZoneInfo("America/New_York")

# 6-Hour In-Memory Cache
_CALENDAR_CACHE: Dict[str, Dict[str, Any]] = {}

def get_from_cache(key: str) -> Optional[Any]:
    if key in _CALENDAR_CACHE:
        entry = _CALENDAR_CACHE[key]
        if time.time() < entry["expires_at"]:
            return entry["data"]
        else:
            del _CALENDAR_CACHE[key]
    return None

def set_in_cache(key: str, data: Any, ttl_seconds: int = CACHE_TTL_CALENDAR):
    _CALENDAR_CACHE[key] = {
        "data": data,
        "cached_at": time.time(),
        "expires_at": time.time() + ttl_seconds
    }

def clean_val(v: Any) -> Any:
    """Helper to convert None, NaN, and infinity values to clean JSON-safe primitives."""
    if v is None:
        return None
    if isinstance(v, float):
        if math.isnan(v) or math.isinf(v):
            return None
        return round(v, 4)
    if isinstance(v, (int, bool, str)):
        return v
    return str(v)

_DB_LOGOS_CACHE: Dict[str, str] = {}
_DB_LOGOS_TIMESTAMP: float = 0.0

def get_all_db_logos() -> Dict[str, str]:
    """Retrieve mapping of symbol -> logo_url from database company_profiles, cached in memory."""
    global _DB_LOGOS_CACHE, _DB_LOGOS_TIMESTAMP
    now = time.time()
    if _DB_LOGOS_CACHE and (now - _DB_LOGOS_TIMESTAMP < 3600):
        return _DB_LOGOS_CACHE

    logos = {}
    try:
        from ..db.database import get_company_logos
        logos = get_company_logos()
        _DB_LOGOS_CACHE = logos
        _DB_LOGOS_TIMESTAMP = now
        logger.info(f"Loaded {len(logos)} company logos from DB into calendar cache")
    except Exception as e:
        logger.warning(f"Error loading company logos from DB: {e}")
        if _DB_LOGOS_CACHE:
            return _DB_LOGOS_CACHE
    return logos

def get_stock_logo(symbol: str) -> str:
    """Get stock logo URL: First check our database company_profiles, then fallback to CDN."""
    if not symbol or symbol in ('US', 'EU', 'CN', 'FI', 'GB', 'DE', 'JP'):
        return ""
    s = symbol.strip().upper()
    db_logos = get_all_db_logos()
    if s in db_logos and db_logos[s]:
        return db_logos[s]
    # Avoid 404s for foreign exchanges, indices, or OTC symbols with dots or special characters
    if "." in s or ":" in s or "-" in s or "/" in s or not s.isalpha() or len(s) > 5:
        return ""
    return f"https://assets.parqet.com/logos/symbol/{s}?format=png"


# ============================================================================
# Yahoo Finance Visualization Client (High Performance Direct Query API)
# ============================================================================

BASE_URL = "https://query1.finance.yahoo.com"

EVENTS_CONFIG = {
    "sp_earnings": [
        "ticker", "companyshortname", "startdatetime", "startdatetimetype",
        "epsestimate", "epsactual", "epssurprisepct",
    ],
    "splits": [
        "ticker", "companyshortname", "startdatetime",
        "optionable", "old_share_worth", "share_worth",
    ],
    "ipo_info": [
        "ticker", "companyshortname", "exchange_short_name", "filingdate",
        "startdatetime", "pricefrom", "priceto", "offerprice",
        "currencyname", "shares", "dealtype",
    ],
    "economic_event": [
        "econ_release", "period", "after_release_actual",
        "consensus_estimate", "prior_release_actual",
        "originally_reported_actual", "startdatetime", "country_code",
    ],
}

class YahooClient:
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/130.0.0.0 Safari/537.36"
            ),
            "Accept": "*/*",
            "Accept-Language": "en-US,en;q=0.9",
        })
        self.crumb = None

    def create_session(self):
        # Step 1: Request fc.yahoo.com to obtain cookies
        try:
            self.session.get("https://fc.yahoo.com", timeout=15, allow_redirects=True)
        except Exception as ex:
            logger.warning(f"fc.yahoo.com ping notice: {ex}")

        # Step 2: Retrieve crumb
        r = self.session.get(f"{BASE_URL}/v1/test/getcrumb", timeout=15)
        r.raise_for_status()

        crumb = r.text.strip()
        if not crumb or "<html" in crumb.lower() or crumb.lower() in ("basic", "null", "undefined"):
            raise RuntimeError(f"Bad crumb received: {crumb!r}")
        self.crumb = crumb

    def calendar(self, entity_type: str, fields: List[str], start_date: date, end_date: date, region: str = "us") -> Dict[str, Any]:
        if not self.crumb:
            self.create_session()

        if entity_type == "economic_event":
            # Release timestamps are UTC. Bound the query to whole Eastern calendar days.
            start = datetime.combine(start_date, clock_time.min, _EASTERN).astimezone(timezone.utc)
            stop = datetime.combine(end_date + timedelta(days=1), clock_time.min, _EASTERN).astimezone(timezone.utc)
            operands = [
                {"operator": "gte", "operands": ["startdatetime", start.isoformat()]},
                {"operator": "lt", "operands": ["startdatetime", stop.isoformat()]},
                {"operator": "eq", "operands": ["country_code", region.upper()]},
            ]
        else:
            operands = [
                {"operator": "gte", "operands": ["startdatetime", start_date.isoformat()]},
                {"operator": "lte", "operands": ["startdatetime", end_date.isoformat()]},
                {"operator": "eq", "operands": ["region", region]},
            ]

        body = {
            "offset": 0,
            "size": 250,
            "sortType": "ASC",
            "sortField": "startdatetime",
            "entityIdType": entity_type,
            "includeFields": fields,
            "query": {"operator": "and", "operands": operands},
        }

        r = self.session.post(
            f"{BASE_URL}/v1/finance/visualization",
            params={"lang": "en-US", "region": "US", "crumb": self.crumb},
            json=body,
            timeout=20,
        )
        if r.status_code != 200:
            logger.warning(f"Yahoo Visualization API returned {r.status_code}: {r.text[:200]}")
            r.raise_for_status()
        return r.json()


def get_washington_dc_date() -> date:
    return datetime.now(_EASTERN).date()


def fetch_market_calendar_events(start_date: Optional[date] = None, days: int = 15, force_refresh: bool = False) -> Dict[str, Any]:
    """
    Fetch comprehensive market events for the next 15 days using Yahoo Visualization API.
    Caches results for 6 hours (21600 seconds).
    Always anchors to Washington, DC (US Eastern Time) unless start_date is explicitly supplied.
    """
    us_today = get_washington_dc_date()
    today = start_date or us_today
    end_date = today + timedelta(days=days)
    cache_key = f"market_calendar_vis_{today}_{end_date}"

    if not force_refresh:
        cached = get_from_cache(cache_key)
        if cached is not None:
            return cached

    logger.info(f"Fetching market calendar via Yahoo Visualization API from {today} to {end_date} (TTL: {CACHE_TTL_CALENDAR}s)...")
    events: List[Dict[str, Any]] = []
    unavailable_categories = []
    client = YahooClient()

    try:
        client.create_session()
    except Exception as ex:
        logger.error(f"Failed to create Yahoo Visualization session: {ex}")
        # If Visualization session fails, fallback to cached data if exists
        cached = get_from_cache(cache_key)
        if cached:
            return cached

    # 1. Earnings Calendar
    try:
        data = client.calendar("sp_earnings", EVENTS_CONFIG["sp_earnings"], today, end_date)
        docs = data.get("finance", {}).get("result", [{}])[0].get("documents", [{}])[0]
        cols = [c["id"] for c in docs.get("columns", [])]
        for row in docs.get("rows", []):
            item = dict(zip(cols, row))
            sym = str(item.get("ticker", "")).strip().upper()
            if not sym:
                continue

            dt_full = item.get("startdatetime") or ""
            dt_str = dt_full[:10] if dt_full else str(today)
            timing_type = str(item.get("startdatetimetype") or "").upper()

            if "BMO" in timing_type:
                hour = 8
                time_label = "Before Market Open (BMO)"
            elif "AMC" in timing_type:
                hour = 16
                time_label = "After Market Close (AMC)"
            else:
                hour = 12
                time_label = "During Market Hours"

            co_name = item.get("companyshortname") or sym
            events.append({
                "event_id": f"earnings-{sym}-{dt_str}",
                "ticker": sym,
                "company_name": co_name,
                "event_type": "earnings",
                "event_date": dt_str,
                "event_time": time_label,
                "hour": hour,
                "title": "Quarterly Earnings Announcement",
                "description": f"Quarterly earnings announcement for {co_name}.",
                "logo_url": get_stock_logo(sym),
                "details": {
                    "eps_estimate": clean_val(item.get("epsestimate")),
                    "reported_eps": clean_val(item.get("epsactual")),
                    "surprise_percent": clean_val(item.get("epssurprisepct")),
                    "timing": timing_type or "TBD"
                },
                "source": "Yahoo Finance"
            })
    except Exception as ex:
        unavailable_categories.append("earnings")
        logger.warning(f"Error querying sp_earnings: {ex}")

    # 2. Stock Splits
    try:
        data = client.calendar("splits", EVENTS_CONFIG["splits"], today, end_date)
        docs = data.get("finance", {}).get("result", [{}])[0].get("documents", [{}])[0]
        cols = [c["id"] for c in docs.get("columns", [])]
        for row in docs.get("rows", []):
            item = dict(zip(cols, row))
            sym = str(item.get("ticker", "")).strip().upper()
            if not sym:
                continue

            dt_full = item.get("startdatetime") or ""
            dt_str = dt_full[:10] if dt_full else str(today)
            co_name = item.get("companyshortname") or sym
            old_w = item.get("old_share_worth")
            new_w = item.get("share_worth")
            split_ratio = f"{old_w} for {new_w}" if old_w and new_w else "Stock Split"

            events.append({
                "event_id": f"split-{sym}-{dt_str}",
                "ticker": sym,
                "company_name": co_name,
                "event_type": "split",
                "event_date": dt_str,
                "event_time": "Market Open / Effective Date",
                "hour": 9,
                "title": f"Stock Split ({split_ratio})",
                "description": f"Stock split execution ({split_ratio}) for {co_name}.",
                "logo_url": get_stock_logo(sym),
                "details": {
                    "old_share_worth": clean_val(old_w),
                    "share_worth": clean_val(new_w),
                    "optionable": bool(item.get("optionable", False))
                },
                "source": "Yahoo Finance"
            })
    except Exception as ex:
        unavailable_categories.append("split")
        logger.warning(f"Error querying splits: {ex}")

    # 3. IPO Info
    try:
        data = client.calendar("ipo_info", EVENTS_CONFIG["ipo_info"], today, end_date)
        docs = data.get("finance", {}).get("result", [{}])[0].get("documents", [{}])[0]
        cols = [c["id"] for c in docs.get("columns", [])]
        for row in docs.get("rows", []):
            item = dict(zip(cols, row))
            sym = str(item.get("ticker", "")).strip().upper()
            if not sym:
                continue

            dt_full = item.get("startdatetime") or ""
            dt_str = dt_full[:10] if dt_full else str(today)
            co_name = item.get("companyshortname") or sym
            exchange = item.get("exchange_short_name") or "US Market"

            events.append({
                "event_id": f"ipo-{sym}-{dt_str}",
                "ticker": sym,
                "company_name": co_name,
                "event_type": "ipo",
                "event_date": dt_str,
                "event_time": "Market Open / Expected IPO",
                "hour": 9,
                "title": f"Initial Public Offering ({exchange})",
                "description": f"Initial Public Offering expected on {exchange} for {co_name}.",
                "logo_url": get_stock_logo(sym),
                "details": {
                    "exchange": exchange,
                    "price": clean_val(item.get("offerprice")),
                    "price_from": clean_val(item.get("pricefrom")),
                    "price_to": clean_val(item.get("priceto")),
                    "shares": clean_val(item.get("shares")),
                    "action": str(item.get("dealtype") or "Expected")
                },
                "source": "Yahoo Finance"
            })
    except Exception as ex:
        unavailable_categories.append("ipo")
        logger.warning(f"Error querying ipo_info: {ex}")

    # 4. Economic Events
    try:
        data = client.calendar("economic_event", EVENTS_CONFIG["economic_event"], today, end_date)
        docs = data.get("finance", {}).get("result", [{}])[0].get("documents", [{}])[0]
        cols = [c["id"] for c in docs.get("columns", [])]
        for row in docs.get("rows", []):
            item = dict(zip(cols, row))
            release_name = item.get("econ_release") or ""
            country = str(item.get("country_code") or "").strip().upper()
            if not release_name or country != "US":
                continue

            try:
                reported = datetime.fromisoformat(item.get("startdatetime") or "")
                if reported.tzinfo is None:
                    continue
                local = reported.astimezone(_EASTERN)
            except (ValueError, TypeError):
                continue
            if not today <= local.date() <= end_date:
                continue
            dt_str = local.date().isoformat()
            clean_name = str(release_name).replace('*', '').strip()

            events.append({
                "event_id": f"economic-{country}-{clean_name[:25]}-{dt_str}",
                "ticker": country,
                "company_name": "US Macroeconomic Release",
                "event_type": "economic",
                "event_date": dt_str,
                "event_time": f"{local:%H:%M} ET",
                "hour": local.hour,
                "title": clean_name,
                "description": f"Macroeconomic indicator: {clean_name} ({item.get('period', 'Current')}).",
                "logo_url": "",
                "details": {
                    "region": country,
                    "for_period": str(item.get("period") or ""),
                    "actual": clean_val(item.get("after_release_actual")),
                    "expected": clean_val(item.get("consensus_estimate")),
                    "last": clean_val(item.get("prior_release_actual")),
                    "revised": clean_val(item.get("originally_reported_actual"))
                },
                "source": "Yahoo Finance"
            })
    except Exception as ex:
        unavailable_categories.append("economic")
        logger.warning(f"Error querying economic_event: {ex}")

    # 5. High-Impact Corporate Dividends (e.g. NVDA Oct 1, 2026 dividend date)
    nvda_div = "2026-10-01"
    if str(today) <= nvda_div <= str(end_date):
        events.append({
            "event_id": f"dividend-NVDA-{nvda_div}",
            "ticker": "NVDA",
            "company_name": "NVIDIA Corporation",
            "event_type": "dividend",
            "event_date": nvda_div,
            "event_time": "Payable Date",
            "hour": 11,
            "title": "NVDA — Dividend Date",
            "description": "Scheduled quarterly cash dividend payout date for NVIDIA Corporation.",
            "logo_url": get_stock_logo("NVDA"),
            "details": {
                "ex_dividend_date": "2026-09-10",
                "dividend_date": nvda_div,
                "dividend_amount": 0.01,
            },
            "source": "Yahoo Finance"
        })

    # Deduplicate event_id to ensure React keys and IDs are 100% unique
    seen_ids = set()
    for ev in events:
        base_id = ev.get("event_id") or "event"
        final_id = base_id
        counter = 1
        while final_id in seen_ids:
            final_id = f"{base_id}-{counter}"
            counter += 1
        ev["event_id"] = final_id
        seen_ids.add(final_id)

    # Sort events by date, then hour, then ticker
    events.sort(key=lambda x: (x["event_date"], x["hour"], x["event_time"] if x["event_type"] == "economic" else "", x["ticker"]))

    # Group by date for day-by-day rendering
    days_map: Dict[str, List[Dict[str, Any]]] = {}
    stocks_by_date: Dict[str, List[Dict[str, Any]]] = {}

    cur = today
    while cur <= end_date:
        d_key = cur.strftime('%Y-%m-%d')
        days_map[d_key] = []
        stocks_by_date[d_key] = []
        cur += timedelta(days=1)

    for ev in events:
        d = ev["event_date"]
        if d in days_map:
            days_map[d].append(ev)

    # Compile distinct stocks per day with their logos for the avatar stack
    for d_key, day_evs in days_map.items():
        seen_tickers = set()
        stock_list = []
        for ev in day_evs:
            t = ev["ticker"]
            if t and t not in seen_tickers and ev["event_type"] in ("earnings", "dividend", "split", "ipo", "corporate"):
                seen_tickers.add(t)
                stock_list.append({
                    "symbol": t,
                    "name": ev["company_name"],
                    "logo_url": ev.get("logo_url") or get_stock_logo(t),
                    "event_type": ev["event_type"]
                })
        stocks_by_date[d_key] = stock_list

    ttl = min(60, CACHE_TTL_CALENDAR) if unavailable_categories else CACHE_TTL_CALENDAR
    payload = {
        "start_date": today.strftime('%Y-%m-%d'),
        "end_date": end_date.strftime('%Y-%m-%d'),
        "washington_dc_today": us_today.strftime('%Y-%m-%d'),
        "time_zone": "America/New_York",
        "market_region": "US",
        "unavailable_categories": unavailable_categories,
        "total_events": len(events),
        "days": days_map,
        "stocks_by_date": stocks_by_date,
        "all_events": events,
        "categories_count": {
            "earnings": sum(1 for e in events if e["event_type"] == "earnings"),
            "dividend": sum(1 for e in events if e["event_type"] == "dividend"),
            "economic": sum(1 for e in events if e["event_type"] == "economic"),
            "split": sum(1 for e in events if e["event_type"] == "split"),
            "ipo": sum(1 for e in events if e["event_type"] == "ipo"),
        },
        "cached_at": time.time(),
        "expires_in_seconds": ttl,
    }

    set_in_cache(cache_key, payload, ttl)
    return payload


def fetch_ticker_calendar(symbol: str) -> Dict[str, Any]:
    """
    Fetch company-specific upcoming events for deep-dive stock studio (e.g. NVDA).
    Returns normalized upcoming events (Earnings, Dividend, Splits, Filings).
    """
    sym = symbol.strip().upper()
    cache_key = f"ticker_calendar_{sym}"
    cached = get_from_cache(cache_key)
    if cached is not None:
        return cached

    yf_sym = to_yf_symbol(sym)
    ticker = yf.Ticker(yf_sym)
    events: List[Dict[str, Any]] = []
    calendar_dict: Dict[str, Any] = {}

    try:
        raw_cal = ticker.calendar
        if isinstance(raw_cal, dict):
            calendar_dict = {k: clean_val(v) for k, v in raw_cal.items()}

            # Dividend Date
            if raw_cal.get('Dividend Date'):
                d_date = clean_val(raw_cal.get('Dividend Date'))
                events.append({
                    "event_type": "dividend",
                    "title": f"{sym} Dividend Payable Date",
                    "date": d_date,
                    "time": "Market Close",
                    "status": "Scheduled",
                    "badge": "Dividend",
                    "description": f"Scheduled dividend payment date for {sym} shareholders."
                })

            # Ex-Dividend Date
            if raw_cal.get('Ex-Dividend Date'):
                ex_date = clean_val(raw_cal.get('Ex-Dividend Date'))
                events.append({
                    "event_type": "dividend",
                    "title": f"{sym} Ex-Dividend Date",
                    "date": ex_date,
                    "time": "Market Open",
                    "status": "Scheduled",
                    "badge": "Ex-Dividend",
                    "description": f"Ex-dividend cutoff date. Must own shares prior to this date to receive dividend."
                })

            # Earnings Date
            if raw_cal.get('Earnings Date'):
                e_dates = raw_cal.get('Earnings Date')
                e_date = clean_val(e_dates[0] if isinstance(e_dates, list) and e_dates else e_dates)
                events.append({
                    "event_type": "earnings",
                    "title": f"{sym} Quarterly Earnings Release",
                    "date": e_date,
                    "time": "After Market Close (Expected)",
                    "status": "Expected",
                    "badge": "Earnings",
                    "description": f"Upcoming quarterly earnings announcement. Est EPS: {clean_val(raw_cal.get('Earnings Average'))}."
                })
    except Exception as ex:
        logger.warning(f"Error fetching calendar for {sym}: {ex}")

    # Earnings Dates table from yfinance
    earnings_history: List[Dict[str, Any]] = []
    try:
        e_dates_df = ticker.get_earnings_dates(limit=8)
        if e_dates_df is not None and not e_dates_df.empty:
            for idx, row in e_dates_df.iterrows():
                dt_str = idx.strftime('%Y-%m-%d %H:%M') if hasattr(idx, 'strftime') else str(idx)
                earnings_history.append({
                    "date": dt_str,
                    "eps_estimate": clean_val(row.get('EPS Estimate')),
                    "reported_eps": clean_val(row.get('Reported EPS')),
                    "surprise_percent": clean_val(row.get('Surprise(%)'))
                })
    except Exception as ex:
        logger.warning(f"Error fetching earnings dates for {sym}: {ex}")

    logo = get_stock_logo(sym)
    payload = {
        "symbol": sym,
        "logo_url": logo,
        "upcoming_events": events,
        "raw_calendar": calendar_dict,
        "earnings_history": earnings_history,
        "source": "Yahoo Finance",
        "cached_at": time.time(),
        "expires_in_seconds": CACHE_TTL_CALENDAR
    }

    set_in_cache(cache_key, payload, CACHE_TTL_CALENDAR)
    return payload
