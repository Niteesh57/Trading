"""
Production-grade Stock Synchronization Script using Yahoo Finance
Ingests stock symbols from WorkAround/stock.json, queries Yahoo Finance (yfinance)
for complete fundamental and market data, and updates or inserts into the SQLite
database (stocks and company_profiles tables) satisfying all schema columns.
"""
import os
import sys
import json
import time
import logging
import sqlite3
import argparse
from pathlib import Path
from datetime import datetime, timezone
from typing import Dict, List, Optional, Any, Tuple
from concurrent.futures import ThreadPoolExecutor, as_completed
from tqdm import tqdm

import yfinance as yf

# Add repository root to path
BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

try:
    from WorkAround.config import DATABASE_PATH, MARKET_CAP_TIERS, FINNHUB_API_KEY
    from WorkAround.database import get_db, compute_market_cap_tier
    import finnhub
    finnhub_client = finnhub.Client(api_key=FINNHUB_API_KEY) if FINNHUB_API_KEY else None
except ImportError:
    DATABASE_PATH = BASE_DIR / "trading.db"
    finnhub_client = None
    MARKET_CAP_TIERS = [
        {"tier_code": "MEGA", "min_cap_usd": 200_000_000_000, "max_cap_usd": None},
        {"tier_code": "LARGE", "min_cap_usd": 10_000_000_000, "max_cap_usd": 200_000_000_000},
        {"tier_code": "MID", "min_cap_usd": 2_000_000_000, "max_cap_usd": 10_000_000_000},
        {"tier_code": "SMALL", "min_cap_usd": 300_000_000, "max_cap_usd": 2_000_000_000},
        {"tier_code": "MICRO", "min_cap_usd": 0, "max_cap_usd": 300_000_000},
    ]

    def compute_market_cap_tier(cap_usd: Optional[float]) -> Optional[str]:
        if cap_usd is None or cap_usd <= 0:
            return "NANO"
        if cap_usd >= 200_000_000_000:
            return "MEGA"
        if cap_usd >= 10_000_000_000:
            return "LARGE"
        if cap_usd >= 2_000_000_000:
            return "MID"
        if cap_usd >= 300_000_000:
            return "SMALL"
        if cap_usd >= 50_000_000:
            return "MICRO"
        return "NANO"

# Exchange code mapping from Yahoo Finance to ISO MIC codes
EXCHANGE_MIC_MAP = {
    "NMS": "XNAS",
    "NGM": "XNAS",
    "NCM": "XNAS",
    "NAS": "XNAS",
    "NASDAQ": "XNAS",
    "NYQ": "XNYS",
    "NYS": "XNYS",
    "NYC": "XNYS",
    "NYSE": "XNYS",
    "ASE": "XASE",
    "AMX": "XASE",
    "AMEX": "XASE",
    "BTS": "BATS",
    "BATS": "BATS",
    "BZX": "BATS",
    "PCX": "ARCX",
    "ARCA": "ARCX",
    "PNK": "OOTC",
    "OQX": "OOTC",
    "OBB": "OOTC",
    "OTC": "OOTC",
    "YHD": "UNKNOWN",
}

# Quote type mapping to human-readable asset types
QUOTE_TYPE_MAP = {
    "EQUITY": "Common Stock",
    "ETF": "ETF",
    "MUTUALFUND": "Mutual Fund",
    "INDEX": "Index",
    "CURRENCY": "Currency",
    "CRYPTOCURRENCY": "Crypto",
}

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger("StockSyncYFinance")


def load_symbols_from_json(json_path: Path) -> List[str]:
    """Load and deduplicate stock symbols from stock.json."""
    if not json_path.exists():
        raise FileNotFoundError(f"Stock JSON file not found at: {json_path}")

    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    raw_items = data.get("data", {}).get("data", [])
    symbols = []
    seen = set()
    for item in raw_items:
        sym = item.get("s")
        if sym:
            sym_clean = sym.strip().upper()
            if sym_clean and sym_clean not in seen:
                seen.add(sym_clean)
                symbols.append(sym_clean)

    logger.info(f"Loaded {len(symbols)} unique symbols from {json_path.name}")
    return symbols


def fetch_yfinance_data(symbol: str) -> Optional[Dict[str, Any]]:
    """
    Fetch comprehensive market and fundamental data from Yahoo Finance for a symbol.
    Returns a dictionary structured to satisfy both `stocks` and `company_profiles` tables.
    """
    # Yahoo Finance uses hyphen for share classes (e.g. BRK-A instead of BRK.A)
    yf_symbol = symbol.replace(".", "-")

    try:
        ticker = yf.Ticker(yf_symbol)
        info = ticker.info
        if not info or len(info) <= 2:
            return None

        # Determine Company Name
        name = info.get("longName") or info.get("shortName") or symbol

        # Asset Type
        q_type = info.get("quoteType", "").upper()
        asset_type = QUOTE_TYPE_MAP.get(q_type, q_type or "Common Stock")

        # Exchange MIC
        raw_exchange = info.get("exchange", "")
        exchange_mic = EXCHANGE_MIC_MAP.get(raw_exchange.upper(), "UNKNOWN")

        # Market Capitalization
        mcap = info.get("marketCap")
        if mcap is not None:
            try:
                mcap = float(mcap)
            except (ValueError, TypeError):
                mcap = None

        tier = compute_market_cap_tier(mcap) if mcap else "NANO"

        # Shares
        shares_out = info.get("sharesOutstanding")
        floating_shares = info.get("floatShares")

        # Prices
        current_price = (
            info.get("currentPrice")
            or info.get("regularMarketPrice")
            or info.get("previousClose")
        )
        prev_close = info.get("regularMarketPreviousClose") or info.get("previousClose")
        price_change = info.get("regularMarketChange")
        price_change_pct = info.get("regularMarketChangePercent")

        if price_change is None and current_price and prev_close:
            price_change = current_price - prev_close
        if price_change_pct is None and price_change is not None and prev_close:
            price_change_pct = (price_change / prev_close) * 100.0

        # Headquarters Location
        city = info.get("city")
        state = info.get("state")
        country = info.get("country") or "United States"
        hq_parts = [p for p in [city, state, country] if p]
        headquarters = ", ".join(hq_parts) if hq_parts else None

        # IPO / First Trade Date
        ipo_date = None
        first_trade_ms = info.get("firstTradeDateMilliseconds")
        if first_trade_ms:
            try:
                ipo_date = datetime.fromtimestamp(
                    first_trade_ms / 1000.0, tz=timezone.utc
                ).strftime("%Y-%m-%d")
            except Exception:
                pass

        # CIK
        cik = info.get("cik")
        if cik:
            cik = str(cik).zfill(10)

        # Logo URL: Check Yahoo info first, then Finnhub fallback if provided, else Parqet CDN
        logo_url = info.get("logo_url")
        if not logo_url and finnhub_client:
            try:
                finnhub_profile = finnhub_client.company_profile2(symbol=symbol)
                if finnhub_profile and finnhub_profile.get("logo"):
                    logo_url = finnhub_profile.get("logo")
            except Exception:
                pass

        if not logo_url:
            logo_url = f"https://assets.parqet.com/logos/symbol/{symbol}"

        return {
            "symbol": symbol,
            "display_symbol": symbol,
            "name": name,
            "asset_type": asset_type,
            "exchange_mic": exchange_mic,
            "currency": info.get("currency") or "USD",
            "market_capitalization": mcap,
            "market_cap_tier": tier,
            "shares_outstanding": shares_out,
            "floating_shares": floating_shares,
            "logo_url": logo_url,
            "industry": info.get("industry"),
            "sector": info.get("sector"),
            "sub_industry": info.get("industry"),
            "headquarters": headquarters,
            "cik": cik,
            "ipo_date": ipo_date,
            "weburl": info.get("website"),
            "phone": info.get("phone"),
            "exchange": raw_exchange or exchange_mic,
            "country": country,
            "current_price": current_price,
            "price_change": price_change,
            "price_change_pct": price_change_pct,
        }
    except Exception as e:
        logger.debug(f"Failed to fetch data for {symbol}: {e}")
        return None


def upsert_stock_and_profile(conn: sqlite3.Connection, data: Dict[str, Any]) -> Tuple[bool, bool]:
    """
    Upsert stock into `stocks` and `company_profiles` tables.
    Returns: (is_stock_updated, is_profile_updated)
    """
    cursor = conn.cursor()
    symbol = data["symbol"]

    # 1. Check existing state
    cursor.execute("SELECT symbol FROM stocks WHERE symbol = ?", (symbol,))
    stock_exists = cursor.fetchone() is not None

    cursor.execute("SELECT symbol FROM company_profiles WHERE symbol = ?", (symbol,))
    profile_exists = cursor.fetchone() is not None

    # 2. Ensure exchange exists in exchanges table
    mic = data.get("exchange_mic") or "UNKNOWN"
    cursor.execute(
        "INSERT OR IGNORE INTO exchanges (mic, name, country, currency) VALUES (?, ?, 'US', 'USD')",
        (mic, f"Exchange {mic}"),
    )

    # 3. Upsert into stocks table
    stock_sql = """
    INSERT INTO stocks (
        symbol, display_symbol, name, asset_type, exchange_mic, currency,
        is_active, updated_at
    )
    VALUES (
        :symbol, :display_symbol, :name, :asset_type, :exchange_mic, :currency,
        1, CURRENT_TIMESTAMP
    )
    ON CONFLICT(symbol) DO UPDATE SET
        display_symbol = COALESCE(NULLIF(excluded.display_symbol, ''), stocks.display_symbol),
        name = COALESCE(NULLIF(excluded.name, ''), stocks.name),
        asset_type = COALESCE(NULLIF(excluded.asset_type, ''), stocks.asset_type),
        exchange_mic = CASE 
            WHEN excluded.exchange_mic IS NOT NULL AND excluded.exchange_mic != 'UNKNOWN' 
            THEN excluded.exchange_mic 
            ELSE stocks.exchange_mic 
        END,
        currency = COALESCE(NULLIF(excluded.currency, ''), stocks.currency),
        is_active = 1,
        updated_at = CURRENT_TIMESTAMP;
    """
    cursor.execute(
        stock_sql,
        {
            "symbol": symbol,
            "display_symbol": data.get("display_symbol") or symbol,
            "name": data.get("name") or symbol,
            "asset_type": data.get("asset_type") or "Common Stock",
            "exchange_mic": mic,
            "currency": data.get("currency") or "USD",
        },
    )

    # 4. Upsert into company_profiles table
    profile_sql = """
    INSERT INTO company_profiles (
        symbol, name, market_capitalization, market_cap_tier, shares_outstanding,
        floating_shares, logo_url, industry, sector, sub_industry, headquarters,
        cik, ipo_date, weburl, phone, exchange, country, currency,
        current_price, price_change, price_change_pct, last_profile_sync, updated_at
    )
    VALUES (
        :symbol, :name, :market_capitalization, :market_cap_tier, :shares_outstanding,
        :floating_shares, :logo_url, :industry, :sector, :sub_industry, :headquarters,
        :cik, :ipo_date, :weburl, :phone, :exchange, :country, :currency,
        :current_price, :price_change, :price_change_pct, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
    )
    ON CONFLICT(symbol) DO UPDATE SET
        name = COALESCE(excluded.name, company_profiles.name),
        market_capitalization = COALESCE(excluded.market_capitalization, company_profiles.market_capitalization),
        market_cap_tier = COALESCE(excluded.market_cap_tier, company_profiles.market_cap_tier),
        shares_outstanding = COALESCE(excluded.shares_outstanding, company_profiles.shares_outstanding),
        floating_shares = COALESCE(excluded.floating_shares, company_profiles.floating_shares),
        logo_url = CASE 
            WHEN company_profiles.logo_url IS NOT NULL AND company_profiles.logo_url != '' AND (company_profiles.logo_url LIKE '%finnhub%' OR excluded.logo_url LIKE '%parqet%') THEN company_profiles.logo_url
            WHEN excluded.logo_url IS NOT NULL AND excluded.logo_url != '' THEN excluded.logo_url
            ELSE company_profiles.logo_url
        END,
        industry = COALESCE(excluded.industry, company_profiles.industry),
        sector = COALESCE(excluded.sector, company_profiles.sector),
        sub_industry = COALESCE(excluded.sub_industry, company_profiles.sub_industry),
        headquarters = COALESCE(excluded.headquarters, company_profiles.headquarters),
        cik = COALESCE(excluded.cik, company_profiles.cik),
        ipo_date = COALESCE(excluded.ipo_date, company_profiles.ipo_date),
        weburl = COALESCE(excluded.weburl, company_profiles.weburl),
        phone = COALESCE(excluded.phone, company_profiles.phone),
        exchange = COALESCE(excluded.exchange, company_profiles.exchange),
        country = COALESCE(excluded.country, company_profiles.country),
        currency = COALESCE(excluded.currency, company_profiles.currency),
        current_price = COALESCE(excluded.current_price, company_profiles.current_price),
        price_change = COALESCE(excluded.price_change, company_profiles.price_change),
        price_change_pct = COALESCE(excluded.price_change_pct, company_profiles.price_change_pct),
        last_profile_sync = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP;
    """
    cursor.execute(
        profile_sql,
        {
            "symbol": symbol,
            "name": data.get("name"),
            "market_capitalization": data.get("market_capitalization"),
            "market_cap_tier": data.get("market_cap_tier"),
            "shares_outstanding": data.get("shares_outstanding"),
            "floating_shares": data.get("floating_shares"),
            "logo_url": data.get("logo_url"),
            "industry": data.get("industry"),
            "sector": data.get("sector"),
            "sub_industry": data.get("sub_industry"),
            "headquarters": data.get("headquarters"),
            "cik": data.get("cik"),
            "ipo_date": data.get("ipo_date"),
            "weburl": data.get("weburl"),
            "phone": data.get("phone"),
            "exchange": data.get("exchange"),
            "country": data.get("country", "United States"),
            "currency": data.get("currency", "USD"),
            "current_price": data.get("current_price"),
            "price_change": data.get("price_change"),
            "price_change_pct": data.get("price_change_pct"),
        },
    )

    return stock_exists, profile_exists


def sync_stocks(
    json_path: Path = BASE_DIR / "stock.json",
    db_path: Path = DATABASE_PATH,
    workers: int = 8,
    batch_size: int = 25,
    limit: Optional[int] = None,
    specific_symbols: Optional[List[str]] = None,
) -> Dict[str, int]:
    """
    Orchestrate fetching from Yahoo Finance and syncing into database.
    """
    if specific_symbols:
        symbols = [s.strip().upper() for s in specific_symbols]
    else:
        symbols = load_symbols_from_json(json_path)

    if limit and limit > 0:
        symbols = symbols[:limit]
        logger.info(f"Limiting execution to first {limit} symbols.")

    total = len(symbols)
    logger.info(f"Starting synchronization for {total} stocks using {workers} concurrent workers...")

    stats = {
        "total": total,
        "processed": 0,
        "updated_stocks": 0,
        "inserted_stocks": 0,
        "updated_profiles": 0,
        "inserted_profiles": 0,
        "failed_or_empty": 0,
    }

    # Process in batches
    for i in range(0, total, batch_size):
        chunk = symbols[i : i + batch_size]
        fetched_results = []

        with ThreadPoolExecutor(max_workers=workers) as executor:
            future_to_sym = {executor.submit(fetch_yfinance_data, sym): sym for sym in chunk}
            for future in as_completed(future_to_sym):
                sym = future_to_sym[future]
                try:
                    res = future.result()
                    if res:
                        fetched_results.append(res)
                    else:
                        stats["failed_or_empty"] += 1
                except Exception as e:
                    logger.debug(f"Error fetching {sym}: {e}")
                    stats["failed_or_empty"] += 1

        # Commit batch to database
        if fetched_results:
            conn = sqlite3.connect(str(db_path), timeout=30.0)
            conn.execute("PRAGMA journal_mode = WAL;")
            conn.execute("PRAGMA synchronous = NORMAL;")
            try:
                with conn:
                    for item in fetched_results:
                        stk_existed, prof_existed = upsert_stock_and_profile(conn, item)
                        if stk_existed:
                            stats["updated_stocks"] += 1
                        else:
                            stats["inserted_stocks"] += 1

                        if prof_existed:
                            stats["updated_profiles"] += 1
                        else:
                            stats["inserted_profiles"] += 1
            except Exception as e:
                logger.error(f"Failed to commit batch to database: {e}")
            finally:
                conn.close()

        stats["processed"] += len(chunk)
        logger.info(
            f"Progress: {stats['processed']}/{total} ({(stats['processed']/total)*100:.1f}%) | "
            f"Stocks: +{stats['inserted_stocks']} ins, ~{stats['updated_stocks']} upd | "
            f"Profiles: +{stats['inserted_profiles']} ins, ~{stats['updated_profiles']} upd | "
            f"Skipped/No Data: {stats['failed_or_empty']}"
        )

    logger.info("=" * 60)
    logger.info("SYNCHRONIZATION COMPLETE")
    logger.info(f"Total symbols checked:     {stats['total']}")
    logger.info(f"Stocks updated:            {stats['updated_stocks']}")
    logger.info(f"Stocks newly inserted:     {stats['inserted_stocks']}")
    logger.info(f"Profiles updated:          {stats['updated_profiles']}")
    logger.info(f"Profiles newly inserted:   {stats['inserted_profiles']}")
    logger.info(f"No data / delisted:        {stats['failed_or_empty']}")
    logger.info("=" * 60)
    return stats


def main():
    parser = argparse.ArgumentParser(
        description="Sync stock universe from stock.json using Yahoo Finance fundamental data."
    )
    parser.add_argument(
        "--json-path",
        type=Path,
        default=BASE_DIR / "stock.json",
        help="Path to stock.json file (default: WorkAround/stock.json)",
    )
    parser.add_argument(
        "--db-path",
        type=Path,
        default=DATABASE_PATH,
        help="Path to SQLite database (default: WorkAround/trading.db)",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=8,
        help="Number of concurrent worker threads for yfinance queries (default: 8)",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=25,
        help="Batch commit size (default: 25)",
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Limit number of symbols to process (useful for testing)",
    )
    parser.add_argument(
        "--symbols",
        type=str,
        default=None,
        help="Comma-separated list of symbols to process specifically (e.g. AAPL,MSFT,A)",
    )

    args = parser.parse_args()

    symbols_list = [s.strip().upper() for s in args.symbols.split(",")] if args.symbols else None

    sync_stocks(
        json_path=args.json_path,
        db_path=args.db_path,
        workers=args.workers,
        batch_size=args.batch_size,
        limit=args.limit,
        specific_symbols=symbols_list,
    )


if __name__ == "__main__":
    main()
