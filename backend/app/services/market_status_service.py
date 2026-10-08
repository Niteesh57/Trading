import time
import logging
from datetime import datetime, timezone
import zoneinfo
from typing import Dict, Any, Optional
import requests

from ..config import FINNHUB_API_KEY

logger = logging.getLogger(__name__)

# In-memory cache for market status to avoid hitting Finnhub on every request
_STATUS_CACHE: Dict[str, Dict[str, Any]] = {}
CACHE_TTL_STATUS = 60  # 60 seconds cache

def _fallback_market_status(exchange: str = "US") -> Dict[str, Any]:
    """Fallback calculation based on US Eastern Time if Finnhub API fails."""
    try:
        ny_tz = zoneinfo.ZoneInfo("America/New_York")
    except Exception:
        ny_tz = timezone.utc

    now_ny = datetime.now(ny_tz)
    weekday = now_ny.weekday()  # 0=Monday, 6=Sunday
    current_time_val = now_ny.hour * 60 + now_ny.minute

    is_open = False
    session = None
    status_label = "Market Closed"

    # Monday through Friday
    if 0 <= weekday <= 4:
        if 570 <= current_time_val < 960:
            is_open = True
            session = "regular"
            status_label = "US Market Open"
        elif 240 <= current_time_val < 570:
            is_open = False
            session = "pre-market"
            status_label = "Pre-Market Trading"
        elif 960 <= current_time_val < 1200:
            is_open = False
            session = "post-market"
            status_label = "After-Hours Trading"
        else:
            is_open = False
            session = None
            status_label = "Market Closed"
    else:
        is_open = False
        session = None
        status_label = "Weekend Closed"

    is_live = is_open or session in ("regular", "pre-market", "post-market")

    return {
        "exchange": exchange,
        "holiday": None,
        "is_open": is_open,
        "session": session,
        "is_live": is_live,
        "status_label": status_label,
        "timezone": "America/New_York",
        "current_time_et": now_ny.strftime("%I:%M:%S %p ET"),
        "t": int(time.time()),
        "source": "fallback_clock",
    }


def get_exchange_status(exchange: str = "US", force_refresh: bool = False) -> Dict[str, Any]:
    """
    Get current market status for a global exchange (default: US) from Finnhub.
    Caches results for 60 seconds.
    """
    now = time.time()
    cache_entry = _STATUS_CACHE.get(exchange)

    if not force_refresh and cache_entry and now < cache_entry["expires_at"]:
        return cache_entry["data"]

    token = FINNHUB_API_KEY
    url = f"https://finnhub.io/api/v1/stock/market-status?exchange={exchange}&token={token}"

    try:
        resp = requests.get(url, timeout=4)
        if resp.status_code == 200:
            raw = resp.json()
            is_open = bool(raw.get("isOpen", False))
            session = raw.get("session")
            holiday = raw.get("holiday")
            
            # Determine human-friendly status label and live status
            if is_open and session == "regular":
                status_label = "US Market Open"
                is_live = True
            elif session == "pre-market":
                status_label = "Pre-Market Trading"
                is_live = True
            elif session == "post-market":
                status_label = "After-Hours Trading"
                is_live = True
            elif holiday:
                status_label = f"Market Holiday: {holiday}"
                is_live = False
            else:
                status_label = "Market Closed"
                is_live = False

            # Format Eastern Time string
            try:
                ny_tz = zoneinfo.ZoneInfo("America/New_York")
                now_ny = datetime.now(ny_tz)
                time_str = now_ny.strftime("%I:%M:%S %p ET")
            except Exception:
                time_str = datetime.now(timezone.utc).strftime("%H:%M:%S UTC")

            result = {
                "exchange": raw.get("exchange", exchange),
                "holiday": holiday,
                "is_open": is_open,
                "session": session,
                "is_live": is_live,
                "status_label": status_label,
                "timezone": raw.get("timezone", "America/New_York"),
                "current_time_et": time_str,
                "t": raw.get("t", int(now)),
                "source": "finnhub",
            }

            _STATUS_CACHE[exchange] = {
                "data": result,
                "expires_at": now + CACHE_TTL_STATUS,
            }
            return result
        else:
            logger.warning(f"Finnhub market-status returned status {resp.status_code}: {resp.text}")
    except Exception as exc:
        logger.warning(f"Failed to query Finnhub market-status for {exchange}: {exc}")

    # Fallback to local clock calculation if Finnhub fails
    fallback_res = _fallback_market_status(exchange)
    _STATUS_CACHE[exchange] = {
        "data": fallback_res,
        "expires_at": now + 15,  # Short 15s retry window on fallback
    }
    return fallback_res


def is_market_live(exchange: str = "US") -> bool:
    """Helper to check if real-time trading is currently active."""
    status = get_exchange_status(exchange)
    return bool(status.get("is_live", False))
