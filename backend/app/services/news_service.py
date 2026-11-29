"""
Market News Service (Finnhub API)
Fetches real-time market news across categories (general, forex, crypto, merger)
with in-memory caching and pagination support.
"""

import time
import logging
import requests
from datetime import datetime, timezone
from typing import Dict, List, Any, Optional

from ..config import FINNHUB_API_KEY, CACHE_TTL_NEWS

logger = logging.getLogger(__name__)

# In-memory news cache: { cache_key: { "data": [...], "expires_at": float } }
_NEWS_CACHE: Dict[str, Dict[str, Any]] = {}

VALID_CATEGORIES = ["general", "forex", "crypto", "merger"]


def _format_time_ago(unix_timestamp: int) -> str:
    """Format Unix timestamp into a user-friendly relative time string (e.g., '14m ago')."""
    try:
        now_ts = int(time.time())
        diff_sec = max(0, now_ts - unix_timestamp)
        if diff_sec < 60:
            return "Just now"
        elif diff_sec < 3600:
            mins = diff_sec // 60
            return f"{mins}m ago"
        elif diff_sec < 86400:
            hours = diff_sec // 3600
            return f"{hours}h ago"
        elif diff_sec < 604800:
            days = diff_sec // 86400
            return f"{days}d ago"
        else:
            dt = datetime.fromtimestamp(unix_timestamp, tz=timezone.utc)
            return dt.strftime("%b %d, %Y")
    except Exception:
        return ""


def _parse_related_symbols(related_str: str) -> List[str]:
    """Parse comma-separated or space-separated ticker symbols from related field."""
    if not related_str:
        return []
    symbols = []
    for item in related_str.replace(",", " ").split():
        clean = item.strip().upper()
        if clean and len(clean) <= 6 and clean.isalnum():
            symbols.append(clean)
    return symbols[:5]


def fetch_finnhub_news(category: str = "general", min_id: int = 0, force_refresh: bool = False) -> List[Dict[str, Any]]:
    """
    Fetch market news from Finnhub API for a given category.
    Results are cached in memory for CACHE_TTL_NEWS seconds.
    """
    cat = category.lower().strip()
    if cat not in VALID_CATEGORIES:
        cat = "general"

    cache_key = f"finnhub_news_{cat}_{min_id}"
    now = time.time()

    if not force_refresh and cache_key in _NEWS_CACHE:
        entry = _NEWS_CACHE[cache_key]
        if now < entry["expires_at"]:
            return entry["data"]

    url = f"https://finnhub.io/api/v1/news?category={cat}&token={FINNHUB_API_KEY}"
    if min_id > 0:
        url += f"&minId={min_id}"

    try:
        resp = requests.get(url, timeout=12)
        if resp.status_code != 200:
            logger.warning(f"Finnhub API returned status {resp.status_code}: {resp.text[:120]}")
            if cache_key in _NEWS_CACHE:
                return _NEWS_CACHE[cache_key]["data"]
            return []

        raw_items = resp.json()
        if not isinstance(raw_items, list):
            logger.warning(f"Unexpected Finnhub response format: {type(raw_items)}")
            return []

        normalized: List[Dict[str, Any]] = []
        for item in raw_items:
            headline = (item.get("headline") or "").strip()
            if not headline:
                continue

            ts = item.get("datetime")
            if not isinstance(ts, int) or not 0 < ts <= 253402300799:
                ts = None
            related_syms = _parse_related_symbols(item.get("related") or "")

            normalized.append({
                "id": item.get("id"),
                "headline": headline,
                "summary": (item.get("summary") or "").strip(),
                "source": (item.get("source") or "MarketWire").strip(),
                "url": item.get("url") or "",
                "image": item.get("image") or "",
                "category": (item.get("category") or cat).capitalize(),
                "datetime": ts,
                "time_ago": _format_time_ago(ts) if ts else "",
                "related_symbols": related_syms,
            })

        _NEWS_CACHE[cache_key] = {
            "data": normalized,
            "expires_at": now + CACHE_TTL_NEWS,
            "cached_at": now,
        }
        return normalized

    except Exception as ex:
        logger.error(f"Error fetching Finnhub news for {cat}: {ex}", exc_info=True)
        if cache_key in _NEWS_CACHE:
            return _NEWS_CACHE[cache_key]["data"]
        return []


def get_paginated_market_news(
    category: str = "general",
    page: int = 1,
    limit: int = 15,
    min_id: int = 0,
    force_refresh: bool = False
) -> Dict[str, Any]:
    """
    Get paginated market news items with metadata for infinite scroll/pagination.
    """
    all_articles = fetch_finnhub_news(category=category, min_id=min_id, force_refresh=force_refresh)
    total = len(all_articles)

    p = max(1, page)
    lim = max(1, min(limit, 50))
    start_idx = (p - 1) * lim
    end_idx = start_idx + lim

    page_items = all_articles[start_idx:end_idx]
    has_more = end_idx < total

    return {
        "items": page_items,
        "page": p,
        "limit": lim,
        "total": total,
        "has_more": has_more,
        "category": category,
        "categories": [
            {"id": "general", "label": "Top Market News", "badge": "Macro"},
            {"id": "merger", "label": "M&A & Deals", "badge": "Mergers"},
            {"id": "crypto", "label": "Crypto & Web3", "badge": "Digital Assets"},
            {"id": "forex", "label": "Forex & FX", "badge": "Currencies"},
        ],
        "cached_at": time.time(),
    }
