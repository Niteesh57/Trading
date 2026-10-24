import logging
from typing import List, Dict, Any, Optional
from ..repositories import watchlist_repository as wl_repo
from ..models.watchlist_model import (
    WatchlistResponse,
    WatchlistQuoteItem
)
from .yfinance_service import get_ticker_overview

logger = logging.getLogger(__name__)


def enrich_symbol_quote(symbol: str) -> WatchlistQuoteItem:
    """Fetch current market price and performance metrics for a watchlist ticker."""
    sym = symbol.strip().upper()
    try:
        ov = get_ticker_overview(sym)
        return WatchlistQuoteItem(
            symbol=sym,
            company_name=ov.get("shortName") or ov.get("name") or sym,
            current_price=float(ov.get("currentPrice") or 0.0),
            change=float(ov.get("priceChange") or 0.0),
            change_percent=float(ov.get("priceChangePct") or 0.0),
            volume=int(ov.get("volume") or 0),
            market_cap=float(ov.get("marketCap") or ov.get("market_capitalization") or 0.0),
            sector=ov.get("sector")
        )
    except Exception as e:
        logger.debug(f"[WatchlistService] Quote enrichment failed for {sym}: {e}")
        return WatchlistQuoteItem(symbol=sym)


def get_user_watchlists(user_id: str) -> List[WatchlistResponse]:
    """Retrieve all watchlists for a user, enriched with real-time quotes."""
    watchlists = wl_repo.get_watchlists_by_user(user_id)
    result: List[WatchlistResponse] = []

    # Cache quotes across watchlists to avoid duplicate yfinance lookups
    quote_cache: Dict[str, WatchlistQuoteItem] = {}

    for wl in watchlists:
        symbols = wl.get("symbols") or []
        quotes: List[WatchlistQuoteItem] = []

        for sym in symbols:
            clean_sym = sym.strip().upper()
            if clean_sym not in quote_cache:
                quote_cache[clean_sym] = enrich_symbol_quote(clean_sym)
            quotes.append(quote_cache[clean_sym])

        result.append(WatchlistResponse(
            id=int(wl["id"]),
            user_id=str(wl["user_id"]),
            name=str(wl["name"]),
            symbols=symbols,
            quotes=quotes,
            is_default=bool(wl.get("is_default", 0)),
            created_at=str(wl.get("created_at") or ""),
            updated_at=wl.get("updated_at")
        ))

    return result


def create_watchlist(user_id: str, name: str, symbols: Optional[List[str]] = None) -> WatchlistResponse:
    """Create a new watchlist and return enriched response."""
    raw = wl_repo.create_watchlist(user_id, name, symbols)
    symbols_list = raw.get("symbols") or []
    quotes = [enrich_symbol_quote(s) for s in symbols_list]

    return WatchlistResponse(
        id=int(raw["id"]),
        user_id=str(raw["user_id"]),
        name=str(raw["name"]),
        symbols=symbols_list,
        quotes=quotes,
        is_default=bool(raw.get("is_default", 0)),
        created_at=str(raw.get("created_at") or ""),
        updated_at=raw.get("updated_at")
    )


def delete_watchlist(user_id: str, watchlist_id: int) -> bool:
    """Delete a watchlist."""
    return wl_repo.delete_watchlist(user_id, watchlist_id)


def add_symbol_to_watchlist(user_id: str, watchlist_id: int, symbol: str) -> WatchlistResponse:
    """Add a symbol to a watchlist and return updated response."""
    raw = wl_repo.add_symbol_to_watchlist(user_id, watchlist_id, symbol)
    symbols_list = raw.get("symbols") or []
    quotes = [enrich_symbol_quote(s) for s in symbols_list]

    return WatchlistResponse(
        id=int(raw["id"]),
        user_id=str(raw["user_id"]),
        name=str(raw["name"]),
        symbols=symbols_list,
        quotes=quotes,
        is_default=bool(raw.get("is_default", 0)),
        created_at=str(raw.get("created_at") or ""),
        updated_at=raw.get("updated_at")
    )


def remove_symbol_from_watchlist(user_id: str, watchlist_id: int, symbol: str) -> WatchlistResponse:
    """Remove a symbol from a watchlist and return updated response."""
    raw = wl_repo.remove_symbol_from_watchlist(user_id, watchlist_id, symbol)
    symbols_list = raw.get("symbols") or []
    quotes = [enrich_symbol_quote(s) for s in symbols_list]

    return WatchlistResponse(
        id=int(raw["id"]),
        user_id=str(raw["user_id"]),
        name=str(raw["name"]),
        symbols=symbols_list,
        quotes=quotes,
        is_default=bool(raw.get("is_default", 0)),
        created_at=str(raw.get("created_at") or ""),
        updated_at=raw.get("updated_at")
    )
