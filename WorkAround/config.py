"""
Configuration for US Stock Universe & Index Scraper Pipeline
"""
import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(override=False)

# Paths
BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = Path(os.getenv("DATABASE_PATH", str(BASE_DIR / "trading.db")))

# Finnhub API Configuration
# Reads from environment variable if present, otherwise uses default key provided in test.py
FINNHUB_API_KEY = os.getenv("FINNHUB_API_KEY", "d3bm6f1r01qqg7bv6regd3bm6f1r01qqg7bv6rf0")

# Request Headers for Web Scraping
HTTP_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.5",
}

# Rate Limiting (Finnhub free tier: max 60 calls/minute; using safe spacing)
FINNHUB_RATE_LIMIT_DELAY = 1.05  # seconds between profile calls to ensure zero 429 errors

# Market Cap Tier Classification (Standard Wall Street Definition in USD)
# Finnhub provides marketCapitalization in Millions USD, so multiply by 1e6 when comparing
MARKET_CAP_TIERS = [
    {
        "tier_code": "MEGA",
        "tier_name": "Mega-Cap",
        "min_cap_usd": 200_000_000_000,  # $200B+
        "max_cap_usd": None,
        "description": "Market capitalization of $200 Billion and greater. Market leaders like Apple, Microsoft, Nvidia, Google.",
    },
    {
        "tier_code": "LARGE",
        "tier_name": "Large-Cap",
        "min_cap_usd": 10_000_000_000,   # $10B - $200B
        "max_cap_usd": 200_000_000_000,
        "description": "Market capitalization between $10 Billion and $200 Billion. Established blue-chip and high-growth corporations.",
    },
    {
        "tier_code": "MID",
        "tier_name": "Mid-Cap",
        "min_cap_usd": 2_000_000_000,    # $2B - $10B
        "max_cap_usd": 10_000_000_000,
        "description": "Market capitalization between $2 Billion and $10 Billion. Mid-range growth companies undergoing expansion.",
    },
    {
        "tier_code": "SMALL",
        "tier_name": "Small-Cap",
        "min_cap_usd": 300_000_000,      # $300M - $2B
        "max_cap_usd": 2_000_000_000,
        "description": "Market capitalization between $300 Million and $2 Billion. High growth potential with higher volatility.",
    },
    {
        "tier_code": "MICRO",
        "tier_name": "Micro-Cap",
        "min_cap_usd": 50_000_000,       # $50M - $300M
        "max_cap_usd": 300_000_000,
        "description": "Market capitalization between $50 Million and $300 Million. Small emerging and niche companies.",
    },
    {
        "tier_code": "NANO",
        "tier_name": "Nano-Cap",
        "min_cap_usd": 0,                # < $50M
        "max_cap_usd": 50_000_000,
        "description": "Market capitalization below $50 Million. Highly speculative and early-stage micro-float equities.",
    },
]

# Benchmark Indices Definitions with Metadata & Logos
INDEX_DEFINITIONS = [
    {
        "index_id": "SP500",
        "symbol": "^GSPC",
        "name": "S&P 500 Index",
        "benchmark_type": "Mega & Large-Cap Blend",
        "market_cap_focus": "Large",
        "provider": "S&P Dow Jones Indices",
        "description": "Benchmark index of 500 leading publicly traded companies in the United States, representing ~80% of available market cap.",
        "icon_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/S%26P_Global_logo.svg/320px-S%26P_Global_logo.svg.png",
        "website": "https://www.spglobal.com/spdji/en/indices/equity/sp-500/",
        "wiki_url": "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies",
    },
    {
        "index_id": "NASDAQ100",
        "symbol": "^NDX",
        "name": "Nasdaq-100 Index",
        "benchmark_type": "Technology & Growth Large-Cap",
        "market_cap_focus": "Large",
        "provider": "Nasdaq, Inc.",
        "description": "Index of 100 of the largest domestic and international non-financial companies listed on the Nasdaq Stock Market.",
        "icon_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Nasdaq_Logo.svg/320px-Nasdaq_Logo.svg.png",
        "website": "https://www.nasdaq.com/market-activity/index/ndx",
        "wiki_url": "https://en.wikipedia.org/wiki/List_of_NASDAQ-100_companies",
    },
    {
        "index_id": "DJIA",
        "symbol": "^DJI",
        "name": "Dow Jones Industrial Average",
        "benchmark_type": "Blue-Chip 30",
        "market_cap_focus": "Mega/Large",
        "provider": "S&P Dow Jones Indices",
        "description": "Price-weighted measurement stock market index of 30 prominent companies listed on stock exchanges in the United States.",
        "icon_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b3/Dow_Jones_Logo.svg/320px-Dow_Jones_Logo.svg.png",
        "website": "https://www.spglobal.com/spdji/en/indices/equity/dow-jones-industrial-average/",
        "wiki_url": "https://en.wikipedia.org/wiki/List_of_Dow_Jones_Industrial_Average_companies",
    },
    {
        "index_id": "SP400",
        "symbol": "^MID",
        "name": "S&P MidCap 400 Index",
        "benchmark_type": "Mid-Cap Blend",
        "market_cap_focus": "Mid",
        "provider": "S&P Dow Jones Indices",
        "description": "Serves as the barometer for the U.S. mid-cap equities sector, measuring the performance of 400 mid-sized companies ($2B - $10B).",
        "icon_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/S%26P_Global_logo.svg/320px-S%26P_Global_logo.svg.png",
        "website": "https://www.spglobal.com/spdji/en/indices/equity/sp-midcap-400/",
        "wiki_url": "https://en.wikipedia.org/wiki/List_of_S%26P_400_companies",
    },
    {
        "index_id": "SP600",
        "symbol": "^SP600",
        "name": "S&P SmallCap 600 Index",
        "benchmark_type": "Small-Cap Blend",
        "market_cap_focus": "Small",
        "provider": "S&P Dow Jones Indices",
        "description": "Measures the small-cap segment of the U.S. equity market, covering roughly 600 small-sized companies ($300M - $2B) meeting liquidity and viability criteria.",
        "icon_url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/S%26P_Global_logo.svg/320px-S%26P_Global_logo.svg.png",
        "website": "https://www.spglobal.com/spdji/en/indices/equity/sp-smallcap-600/",
        "wiki_url": "https://en.wikipedia.org/wiki/List_of_S%26P_600_companies",
    },
]

# Major Exchange MIC Lookup
EXCHANGE_REGISTRY = [
    {"mic": "XNAS", "name": "NASDAQ Stock Market", "country": "US", "currency": "USD", "timezone": "America/New_York"},
    {"mic": "XNYS", "name": "New York Stock Exchange", "country": "US", "currency": "USD", "timezone": "America/New_York"},
    {"mic": "XASE", "name": "NYSE American (AMEX)", "country": "US", "currency": "USD", "timezone": "America/New_York"},
    {"mic": "ARCX", "name": "NYSE Arca", "country": "US", "currency": "USD", "timezone": "America/New_York"},
    {"mic": "BATS", "name": "Cboe BATS Exchange", "country": "US", "currency": "USD", "timezone": "America/New_York"},
    {"mic": "IEXG", "name": "Investors Exchange (IEX)", "country": "US", "currency": "USD", "timezone": "America/New_York"},
    {"mic": "OOTC", "name": "OTC Markets (Over-The-Counter)", "country": "US", "currency": "USD", "timezone": "America/New_York"},
    {"mic": "UNKNOWN", "name": "Other / Unspecified Exchange", "country": "US", "currency": "USD", "timezone": "America/New_York"},
]
