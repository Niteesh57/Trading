"""
Rate-limit aware Finnhub API Service for Stock Universe and Company Profiles
"""
import time
import logging
from typing import Dict, List, Any, Optional
import finnhub
from WorkAround.config import FINNHUB_API_KEY, FINNHUB_RATE_LIMIT_DELAY

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


class FinnhubService:
    def __init__(self, api_key: str = FINNHUB_API_KEY, delay: float = FINNHUB_RATE_LIMIT_DELAY):
        self.api_key = api_key
        self.delay = delay
        self.client = finnhub.Client(api_key=api_key)
        self._last_call_time = 0.0

    def _throttle(self) -> None:
        """Enforce spacing between API calls to stay within free tier rate limits (60 req/min)."""
        elapsed = time.time() - self._last_call_time
        if elapsed < self.delay:
            time.sleep(self.delay - elapsed)
        self._last_call_time = time.time()

    def fetch_us_universe(self) -> List[Dict[str, Any]]:
        """
        Fetch the entire US stock universe (~31,000+ symbols) in a single API call.
        Covers NYSE, NASDAQ, NYSE American (AMEX), BATS, OTC, ADRs, etc.
        """
        self._throttle()
        logger.info("Fetching US Stock Universe from Finnhub API...")
        try:
            raw_symbols = self.client.stock_symbols("US")
            logger.info(f"Received {len(raw_symbols)} symbols from Finnhub.")
            formatted = []
            for item in raw_symbols:
                sym = item.get("symbol")
                if not sym:
                    continue
                formatted.append({
                    "symbol": sym,
                    "display_symbol": item.get("displaySymbol") or sym,
                    "name": item.get("description") or sym,
                    "asset_type": item.get("type") or "Common Stock",
                    "exchange_mic": item.get("mic") or "UNKNOWN",
                    "currency": item.get("currency") or "USD",
                    "figi": item.get("figi"),
                    "share_class_figi": item.get("shareClassFIGI"),
                    "isin": item.get("isin"),
                })
            return formatted
        except Exception as e:
            logger.error(f"Failed to fetch US universe from Finnhub: {e}")
            raise

    def fetch_company_profile(self, symbol: str, max_retries: int = 3) -> Dict[str, Any]:
        """
        Fetch company profile details from Finnhub (company_profile2).
        Returns logo, market cap (in Millions USD), name, industry, weburl, etc.
        Handles rate limits with exponential backoff.
        """
        for attempt in range(max_retries):
            self._throttle()
            try:
                profile = self.client.company_profile2(symbol=symbol)
                return profile or {}
            except finnhub.exceptions.FinnhubAPIException as e:
                if "429" in str(e) or e.status_code == 429:
                    wait_time = 15 * (attempt + 1)
                    logger.warning(f"Rate limited (429) on {symbol}. Backing off for {wait_time}s...")
                    time.sleep(wait_time)
                else:
                    logger.warning(f"Finnhub API error for {symbol}: {e}")
                    return {}
            except Exception as e:
                logger.warning(f"Error fetching profile for {symbol}: {e}")
                return {}
        return {}

    def fetch_quote(self, symbol: str, max_retries: int = 2) -> Dict[str, Any]:
        """
        Fetch real-time / current market quote (price, change, percentage change).
        """
        for attempt in range(max_retries):
            self._throttle()
            try:
                quote = self.client.quote(symbol)
                return quote or {}
            except finnhub.exceptions.FinnhubAPIException as e:
                if "429" in str(e) or e.status_code == 429:
                    time.sleep(10 * (attempt + 1))
                else:
                    return {}
            except Exception:
                return {}
        return {}

    def enrich_symbol(
        self,
        symbol: str,
        existing_meta: Optional[Dict[str, Any]] = None,
        include_quote: bool = True
    ) -> Dict[str, Any]:
        """
        Fetch and compile comprehensive company profile data combining Finnhub Profile2 + Quote
        with any existing metadata (sector, sub-industry, CIK, HQ).
        """
        raw_profile = self.fetch_company_profile(symbol)
        raw_quote = self.fetch_quote(symbol) if include_quote else {}

        meta = existing_meta or {}

        # Finnhub marketCapitalization is reported in millions (e.g. 4977637 for $4.97T)
        mcap = raw_profile.get("marketCapitalization")

        return {
            "symbol": symbol,
            "name": raw_profile.get("name") or meta.get("name") or symbol,
            "market_capitalization": mcap,
            "shares_outstanding": raw_profile.get("shareOutstanding"),
            "floating_shares": raw_profile.get("floatingShare"),
            "logo_url": raw_profile.get("logo"),
            "industry": raw_profile.get("finnhubIndustry"),
            "sector": meta.get("sector"),
            "sub_industry": meta.get("sub_industry"),
            "headquarters": meta.get("headquarters"),
            "cik": meta.get("cik"),
            "ipo_date": raw_profile.get("ipo"),
            "weburl": raw_profile.get("weburl"),
            "phone": raw_profile.get("phone"),
            "exchange": raw_profile.get("exchange"),
            "country": raw_profile.get("country", "US"),
            "currency": raw_profile.get("currency", "USD"),
            "current_price": raw_quote.get("c"),
            "price_change": raw_quote.get("d"),
            "price_change_pct": raw_quote.get("dp"),
        }
