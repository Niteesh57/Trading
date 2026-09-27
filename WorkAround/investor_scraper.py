"""
Investor Profiles & Portfolios Scraper Engine
Ingests individual corporate leaders (e.g. Jensen Huang, Warren Buffett, Elon Musk)
and institutional investment managers (e.g. D. E. Shaw, Berkshire Hathaway, Pershing Square).

Data Layers:
  1. Profile Info & Photo: Official Wikipedia / Wikidata REST API (Bio, portrait photo, title)
  2. Individual Holdings & Activity: Official SEC Form 4 filings (XML) & Finnhub SEC Transactions
  3. Institutional Holdings & Activity: Official SEC Form 13F-HR filings (XML infotable parser)
"""
import io
import os
import re
import time
from datetime import datetime
from typing import Dict, List, Optional, Tuple, Any
import requests
import bs4
import finnhub

import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

try:
    from WorkAround.config import DATABASE_PATH, FINNHUB_API_KEY, HTTP_HEADERS
    from WorkAround.database import (
        get_db,
        upsert_investor_profile,
        upsert_investor_holdings,
        insert_investor_activity,
        get_investor_profile,
        get_investor_holdings,
        get_investor_activity,
    )
except ImportError:
    from config import DATABASE_PATH, FINNHUB_API_KEY, HTTP_HEADERS
    from database import (
        get_db,
        upsert_investor_profile,
        upsert_investor_holdings,
        insert_investor_activity,
        get_investor_profile,
        get_investor_holdings,
        get_investor_activity,
    )

# SEC EDGAR requires User-Agent in specific format: "Sample Company Name AdminContact@domain.com"
SEC_HEADERS = {
    "User-Agent": "MarketIntelligencePlatform admin@marketintelplatform.org",
    "Accept-Encoding": "gzip, deflate",
    "Host": "data.sec.gov",
}
SEC_ARCHIVE_HEADERS = {
    "User-Agent": "MarketIntelligencePlatform admin@marketintelplatform.org",
    "Accept-Encoding": "gzip, deflate",
    "Host": "www.sec.gov",
}
WIKI_HEADERS = {
    "User-Agent": "MarketIntelligenceBot/1.0 (https://marketintelplatform.org; admin@marketintelplatform.org) requests",
    "Accept": "application/json",
}

# Pre-defined Registry of Prominent Individuals and Institutional Managers
INVESTOR_REGISTRY: List[Dict[str, Any]] = [
    # ---------------- Individual Corporate Leaders & Insiders ----------------
    {
        "investor_id": "jensen-huang",
        "name": "Jensen Huang",
        "investor_type": "INDIVIDUAL",
        "role": "Founder, President & CEO",
        "organization": "NVIDIA Corporation",
        "company_symbol": "NVDA",
        "cik": "0001045810",
        "wiki_slug": "Jensen_Huang",
        "executive_names": ["HUANG JEN HSUN", "HUANG JENSEN", "HUANG JEN-HSUN"],
        "net_worth_estimate": "$125 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e6/Jen-Hsun_Huang_2025.jpg/440px-Jen-Hsun_Huang_2025.jpg",
    },
    {
        "investor_id": "warren-buffett",
        "name": "Warren Buffett",
        "investor_type": "INDIVIDUAL",
        "role": "Chairman Emeritus & CEO",
        "organization": "Berkshire Hathaway",
        "company_symbol": "BRK.B",
        "cik": "0001067983",
        "wiki_slug": "Warren_Buffett",
        "executive_names": ["BUFFETT WARREN E"],
        "net_worth_estimate": "$145 Billion",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d4/Warren_Buffett_at_the_2015_SelectUSA_Investment_Summit_%28cropped%29.jpg/440px-Warren_Buffett_at_the_2015_SelectUSA_Investment_Summit_%28cropped%29.jpg",
    },
    {
        "investor_id": "elon-musk",
        "name": "Elon Musk",
        "investor_type": "INDIVIDUAL",
        "role": "Technoking & CEO",
        "organization": "Tesla, Inc.",
        "company_symbol": "TSLA",
        "cik": "0001318605",
        "wiki_slug": "Elon_Musk",
        "executive_names": ["MUSK ELON"],
        "net_worth_estimate": "$250 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/ed/Elon_Musk_Royal_Society.jpg/440px-Elon_Musk_Royal_Society.jpg",
    },
    {
        "investor_id": "satya-nadella",
        "name": "Satya Nadella",
        "investor_type": "INDIVIDUAL",
        "role": "Chairman & CEO",
        "organization": "Microsoft Corporation",
        "company_symbol": "MSFT",
        "cik": "0000789019",
        "wiki_slug": "Satya_Nadella",
        "executive_names": ["NADELLA SATYA"],
        "net_worth_estimate": "$1.2 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/MS-Exec-Nadella-Satya-2017-08-31-22_%28cropped%29.jpg/440px-MS-Exec-Nadella-Satya-2017-08-31-22_%28cropped%29.jpg",
    },
    {
        "investor_id": "tim-cook",
        "name": "Tim Cook",
        "investor_type": "INDIVIDUAL",
        "role": "Chief Executive Officer",
        "organization": "Apple Inc.",
        "company_symbol": "AAPL",
        "cik": "0000320193",
        "wiki_slug": "Tim_Cook",
        "executive_names": ["COOK TIMOTHY D", "COOK TIM"],
        "net_worth_estimate": "$2.1 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/d5/Tim_Cook_2017_%28cropped%29.jpg/440px-Tim_Cook_2017_%28cropped%29.jpg",
    },
    {
        "investor_id": "mark-zuckerberg",
        "name": "Mark Zuckerberg",
        "investor_type": "INDIVIDUAL",
        "role": "Founder, Chairman & CEO",
        "organization": "Meta Platforms, Inc.",
        "company_symbol": "META",
        "cik": "0001326801",
        "wiki_slug": "Mark_Zuckerberg",
        "executive_names": ["ZUCKERBERG MARK"],
        "net_worth_estimate": "$205 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/18/Mark_Zuckerberg_F8_2019_Keynote_%2832830578717%29_%28cropped%29.jpg/440px-Mark_Zuckerberg_F8_2019_Keynote_%2832830578717%29_%28cropped%29.jpg",
    },
    {
        "investor_id": "jeff-bezos",
        "name": "Jeff Bezos",
        "investor_type": "INDIVIDUAL",
        "role": "Executive Chair & Founder",
        "organization": "Amazon.com, Inc.",
        "company_symbol": "AMZN",
        "cik": "0001018724",
        "wiki_slug": "Jeff_Bezos",
        "executive_names": ["BEZOS JEFFREY P", "BEZOS JEFF"],
        "net_worth_estimate": "$210 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Jeff_Bezos_visiting_the_Pentagon_in_2020_%28cropped%29.jpg/440px-Jeff_Bezos_visiting_the_Pentagon_in_2020_%28cropped%29.jpg",
    },
    {
        "investor_id": "lisa-su",
        "name": "Lisa Su",
        "investor_type": "INDIVIDUAL",
        "role": "Chair & CEO",
        "organization": "Advanced Micro Devices",
        "company_symbol": "AMD",
        "cik": "0000002488",
        "wiki_slug": "Lisa_Su",
        "executive_names": ["SU LISA T"],
        "net_worth_estimate": "$1.4 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/ca/Dr._Lisa_Su_Computex_2019_%28cropped%29.jpg/440px-Dr._Lisa_Su_Computex_2019_%28cropped%29.jpg",
    },
    {
        "investor_id": "jamie-dimon",
        "name": "Jamie Dimon",
        "investor_type": "INDIVIDUAL",
        "role": "Chairman & CEO",
        "organization": "JPMorgan Chase & Co.",
        "company_symbol": "JPM",
        "cik": "0000019617",
        "wiki_slug": "Jamie_Dimon",
        "executive_names": ["DIMON JAMES"],
        "net_worth_estimate": "$2.3 Billion",
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/91/Jamie_Dimon_2014.jpg/440px-Jamie_Dimon_2014.jpg",
    },
    {
        "investor_id": "michael-burry",
        "name": "Michael Burry",
        "investor_type": "INDIVIDUAL",
        "role": "Founder & Portfolio Manager",
        "organization": "Scion Asset Management",
        "company_symbol": None,
        "cik": "0001649339",
        "wiki_slug": "Michael_Burry",
        "net_worth_estimate": "$300 Million",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Michael_Burry_2010.jpg/440px-Michael_Burry_2010.jpg",
    },
    {
        "investor_id": "bill-ackman",
        "name": "Bill Ackman",
        "investor_type": "INDIVIDUAL",
        "role": "Founder & CEO",
        "organization": "Pershing Square Capital Management",
        "company_symbol": None,
        "cik": "0001336528",
        "wiki_slug": "Bill_Ackman",
        "net_worth_estimate": "$9.1 Billion",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Bill_Ackman_%28cropped%29.jpg/440px-Bill_Ackman_%28cropped%29.jpg",
    },
    {
        "investor_id": "ken-griffin",
        "name": "Ken Griffin",
        "investor_type": "INDIVIDUAL",
        "role": "Founder, CEO & Co-CIO",
        "organization": "Citadel LLC",
        "company_symbol": None,
        "cik": "0001423053",
        "wiki_slug": "Kenneth_C._Griffin",
        "net_worth_estimate": "$37 Billion",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Ken_Griffin_2022.jpg/440px-Ken_Griffin_2022.jpg",
    },
    {
        "investor_id": "ray-dalio",
        "name": "Ray Dalio",
        "investor_type": "INDIVIDUAL",
        "role": "Founder & CIO Mentor",
        "organization": "Bridgewater Associates",
        "company_symbol": None,
        "cik": "0001350694",
        "wiki_slug": "Ray_Dalio",
        "net_worth_estimate": "$15.4 Billion",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Ray_Dalio_at_World_Economic_Forum_2013_%28cropped%29.jpg/440px-Ray_Dalio_at_World_Economic_Forum_2013_%28cropped%29.jpg",
    },
    {
        "investor_id": "stanley-druckenmiller",
        "name": "Stanley Druckenmiller",
        "investor_type": "INDIVIDUAL",
        "role": "Chairman & Chief Executive Officer",
        "organization": "Duquesne Family Office",
        "company_symbol": None,
        "cik": "0001536411",
        "wiki_slug": "Stanley_Druckenmiller",
        "net_worth_estimate": "$6.9 Billion",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/d/db/Stanley_Druckenmiller_2017.jpg/440px-Stanley_Druckenmiller_2017.jpg",
    },
    {
        "investor_id": "carl-icahn",
        "name": "Carl Icahn",
        "investor_type": "INDIVIDUAL",
        "role": "Chairman",
        "organization": "Icahn Enterprises L.P.",
        "company_symbol": "IEP",
        "cik": "0000921669",
        "wiki_slug": "Carl_Icahn",
        "net_worth_estimate": "$5.8 Billion",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b5/Carl_Icahn_%283416422316%29_%28cropped%29.jpg/440px-Carl_Icahn_%283416422316%29_%28cropped%29.jpg",
    },
    {
        "investor_id": "cathie-wood",
        "name": "Cathie Wood",
        "investor_type": "INDIVIDUAL",
        "role": "Founder, CEO & CIO",
        "organization": "ARK Investment Management LLC",
        "company_symbol": "ARKK",
        "cik": "0001605941",
        "wiki_slug": "Cathie_Wood",
        "net_worth_estimate": "$250 Million",
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Cathie_Wood_in_2021.jpg/440px-Cathie_Wood_in_2021.jpg",
    },

    # ---------------- Institutional Investment Managers (13F Filers) ----------------
    {
        "investor_id": "de-shaw",
        "name": "D. E. Shaw & Co.",
        "investor_type": "INSTITUTIONAL",
        "role": "Quantitative Investment Manager",
        "organization": "D. E. Shaw & Co., L.P.",
        "company_symbol": None,
        "cik": "0001009207",
        "wiki_slug": "D._E._Shaw_%26_Co.",
        "net_worth_estimate": None,
        "aum": 60_000_000_000,
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/D._E._Shaw_%26_Co._Headquarters.png/440px-D._E._Shaw_%26_Co._Headquarters.png",
    },
    {
        "investor_id": "berkshire-hathaway",
        "name": "Berkshire Hathaway Inc.",
        "investor_type": "INSTITUTIONAL",
        "role": "Diversified Holding Company",
        "organization": "Berkshire Hathaway Inc.",
        "company_symbol": "BRK.A",
        "cik": "0001067983",
        "wiki_slug": "Berkshire_Hathaway",
        "net_worth_estimate": None,
        "aum": 300_000_000_000,
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/03/Berkshire_Hathaway_logo.svg/440px-Berkshire_Hathaway_logo.svg.png",
    },
    {
        "investor_id": "pershing-square",
        "name": "Pershing Square Capital Management",
        "investor_type": "INSTITUTIONAL",
        "role": "Activist Value Hedge Fund",
        "organization": "Pershing Square Capital Management, L.P.",
        "company_symbol": None,
        "cik": "0001336528",
        "wiki_slug": "Pershing_Square_Capital_Management",
        "net_worth_estimate": None,
        "aum": 18_000_000_000,
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c5/Bill_Ackman_%28cropped%29.jpg/440px-Bill_Ackman_%28cropped%29.jpg",
    },
    {
        "investor_id": "scion-asset-management",
        "name": "Scion Asset Management",
        "investor_type": "INSTITUTIONAL",
        "role": "Contrarian & Deep Value Hedge Fund",
        "organization": "Scion Asset Management, LLC",
        "company_symbol": None,
        "cik": "0001649339",
        "wiki_slug": "Michael_Burry",
        "net_worth_estimate": None,
        "aum": 250_000_000,
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7b/Michael_Burry_2010.jpg/440px-Michael_Burry_2010.jpg",
    },
    {
        "investor_id": "citadel-advisors",
        "name": "Citadel Advisors LLC",
        "investor_type": "INSTITUTIONAL",
        "role": "Multi-Strategy Quantitative Hedge Fund",
        "organization": "Citadel LLC",
        "company_symbol": None,
        "cik": "0001423053",
        "wiki_slug": "Citadel_LLC",
        "net_worth_estimate": None,
        "aum": 65_000_000_000,
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/5/52/Citadel_LLC_Logo.svg/440px-Citadel_LLC_Logo.svg.png",
    },
    {
        "investor_id": "bridgewater-associates",
        "name": "Bridgewater Associates",
        "investor_type": "INSTITUTIONAL",
        "role": "Global Macro Hedge Fund",
        "organization": "Bridgewater Associates, LP",
        "company_symbol": None,
        "cik": "0001350694",
        "wiki_slug": "Bridgewater_Associates",
        "net_worth_estimate": None,
        "aum": 124_000_000_000,
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/77/Bridgewater_Associates_logo.svg/440px-Bridgewater_Associates_logo.svg.png",
    },
    {
        "investor_id": "appaloosa-management",
        "name": "Appaloosa Management L.P.",
        "investor_type": "INSTITUTIONAL",
        "role": "Distressed Debt & Public Equity Hedge Fund",
        "organization": "Appaloosa Management L.P.",
        "company_symbol": None,
        "cik": "0001006438",
        "wiki_slug": "David_Tepper",
        "net_worth_estimate": None,
        "aum": 15_000_000_000,
        "is_13f_filer": True,
        "default_photo": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2a/David_Tepper_%28cropped%29.jpg/440px-David_Tepper_%28cropped%29.jpg",
    },
]


class InvestorScraper:
    """
    Scraper orchestrator for individual executive leaders and institutional managers.
    """

    def __init__(self, api_key: str = FINNHUB_API_KEY):
        self.finnhub_client = finnhub.Client(api_key=api_key) if api_key else None
        self._cik_ticker_cache: Optional[Dict[str, str]] = None
        self._issuer_symbol_cache: Dict[str, str] = {}
        self._init_local_symbol_cache()

    def _init_local_symbol_cache(self) -> None:
        """Seed symbol resolver from the existing SQLite database."""
        try:
            with get_db() as conn:
                cursor = conn.cursor()
                cursor.execute("SELECT symbol, name FROM stocks LIMIT 10000;")
                for row in cursor.fetchall():
                    sym = row["symbol"]
                    name = (row["name"] or "").upper().strip()
                    # Clean company name
                    clean_name = re.sub(r"\b(INC|CORP|LTD|CO|PLC|LLC|LP|AG|NV)\b", "", name).strip()
                    if clean_name:
                        self._issuer_symbol_cache[clean_name] = sym
                    self._issuer_symbol_cache[name] = sym
        except Exception as e:
            pass

    # -------------------------------------------------------------------------
    # 1. Wikipedia Profile & Portrait Enrichment
    # -------------------------------------------------------------------------
    def fetch_wikipedia_bio_and_photo(self, wiki_slug: str, fallback_name: str = "") -> Dict[str, Any]:
        """
        Fetches portrait photo thumbnail, bio excerpt, and canonical URL from Wikipedia REST API.
        """
        slug = (wiki_slug or fallback_name).replace(" ", "_").strip()
        url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{slug}"
        try:
            resp = requests.get(url, headers=WIKI_HEADERS, timeout=12)
            if resp.status_code == 200:
                data = resp.json()
                photo = data.get("thumbnail", {}).get("source") or data.get("originalimage", {}).get("source")
                extract = data.get("extract", "")
                desc = data.get("description", "")
                wiki_url = data.get("content_urls", {}).get("desktop", {}).get("page", "")
                return {
                    "photo_url": photo,
                    "bio": extract,
                    "short_desc": desc,
                    "wikipedia_url": wiki_url,
                }
        except Exception as err:
            print(f"[!] Wikipedia fetch error for {slug}: {err}")

        # Fallback to direct search if specific slug was not found
        try:
            search_url = f"https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch={fallback_name or slug}&format=json"
            s_resp = requests.get(search_url, headers=WIKI_HEADERS, timeout=10)
            if s_resp.status_code == 200:
                hits = s_resp.json().get("query", {}).get("search", [])
                if hits:
                    best_title = hits[0].get("title", "").replace(" ", "_")
                    best_url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{best_title}"
                    b_resp = requests.get(best_url, headers=WIKI_HEADERS, timeout=10)
                    if b_resp.status_code == 200:
                        b_data = b_resp.json()
                        return {
                            "photo_url": b_data.get("thumbnail", {}).get("source"),
                            "bio": b_data.get("extract", ""),
                            "short_desc": b_data.get("description", ""),
                            "wikipedia_url": b_data.get("content_urls", {}).get("desktop", {}).get("page", ""),
                        }
        except Exception:
            pass

        return {"photo_url": None, "bio": None, "short_desc": None, "wikipedia_url": None}

    # -------------------------------------------------------------------------
    # 2. Individual Insider SEC Form 4 Ingestion
    # -------------------------------------------------------------------------
    def fetch_insider_activity_finnhub(self, symbol: str, target_names: List[str]) -> Tuple[List[Dict[str, Any]], Optional[float], Optional[str]]:
        """
        Fetches SEC Form 4 insider transactions for an executive from Finnhub.
        Returns: (transactions_list, latest_share_count, latest_date)
        """
        if not self.finnhub_client or not symbol:
            return [], None, None

        normalized_targets = [n.upper().replace("-", " ").strip() for n in target_names]
        try:
            res = self.finnhub_client.stock_insider_transactions(symbol) or {}
            raw_txs = res.get("data", [])
        except Exception as e:
            print(f"[!] Finnhub insider transaction error for {symbol}: {e}")
            raw_txs = []

        tx_list = []
        latest_shares = None
        latest_date = None

        for item in raw_txs:
            item_name = (item.get("name") or "").upper().replace("-", " ").strip()
            # Match executive name
            is_match = False
            for target in normalized_targets:
                # Check for substring match (e.g. HUANG JEN HSUN or HUANG)
                target_parts = [p for p in target.split() if len(p) > 2]
                if all(p in item_name for p in target_parts):
                    is_match = True
                    break

            if not is_match:
                continue

            shares_change = float(item.get("change") or 0)
            share_price = float(item.get("transactionPrice") or 0)
            shares_owned = float(item.get("share") or 0)
            code = (item.get("transactionCode") or "").upper()
            t_date = item.get("transactionDate") or item.get("filingDate")
            f_date = item.get("filingDate")
            acc_id = item.get("id")

            # Map SEC Form 4 transaction codes
            # P: Purchase, S: Sale, A: Grant/Award, M: Exercise, F: Tax Withholding, G: Gift
            if code == "P" or shares_change > 0 and code != "A":
                tx_type = "BUY"
            elif code == "S" or shares_change < 0:
                tx_type = "SELL"
            elif code == "A":
                tx_type = "AWARD"
            elif code == "M":
                tx_type = "EXERCISE"
            else:
                tx_type = "OTHER"

            total_val = abs(shares_change) * share_price if share_price > 0 else 0

            # Track latest shares held
            if latest_shares is None and shares_owned > 0:
                latest_shares = shares_owned
                latest_date = t_date

            tx_list.append({
                "symbol": symbol,
                "company_name": symbol,
                "transaction_type": tx_type,
                "transaction_code": code,
                "shares": abs(shares_change),
                "share_price": share_price if share_price > 0 else None,
                "total_value": total_val if total_val > 0 else None,
                "shares_owned_after": shares_owned,
                "transaction_date": t_date,
                "filing_date": f_date,
                "sec_form": "Form 4",
                "sec_accession_num": acc_id,
                "sec_filing_url": f"https://www.sec.gov/edgar/browse/?CIK={symbol}",
            })

        return tx_list, latest_shares, latest_date

    # -------------------------------------------------------------------------
    # 3. Institutional SEC Form 13F-HR Parser
    # -------------------------------------------------------------------------
    def fetch_institutional_13f(self, cik: str, org_name: str) -> Tuple[List[Dict[str, Any]], float, Optional[str]]:
        """
        Parses official SEC Form 13F-HR XML infotables directly from SEC EDGAR.
        Returns: (holdings_list, total_portfolio_value, report_date)
        """
        cik_clean = str(int(cik)).zfill(10)
        submissions_url = f"https://data.sec.gov/submissions/CIK{cik_clean}.json"

        try:
            resp = requests.get(submissions_url, headers=SEC_HEADERS, timeout=15)
            if resp.status_code != 200:
                print(f"[!] SEC EDGAR submissions returned status {resp.status_code} for CIK {cik}")
                return [], 0.0, None

            data = resp.json()
            recent = data.get("filings", {}).get("recent", {})
            forms = recent.get("form", [])

            # Locate latest 13F-HR or 13F-HR/A
            target_idx = None
            for idx, f in enumerate(forms):
                if f in ("13F-HR", "13F-HR/A"):
                    target_idx = idx
                    break

            if target_idx is None:
                print(f"[i] No 13F-HR filings found for {org_name} (CIK {cik})")
                return [], 0.0, None

            acc_num = recent["accessionNumber"][target_idx]
            filing_date = recent["filingDate"][target_idx]
            report_date = recent.get("reportDate", [None])[target_idx] or filing_date

            acc_folder = acc_num.replace("-", "")
            cik_int = str(int(cik))
            dir_url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_folder}/index.json"

            time.sleep(0.12)  # Respect SEC rate limit (max 10 req/s)
            dir_resp = requests.get(dir_url, headers=SEC_ARCHIVE_HEADERS, timeout=15)
            if dir_resp.status_code != 200:
                return [], 0.0, report_date

            items = dir_resp.json().get("directory", {}).get("item", [])
            # Search for xml files containing the infotable
            xml_candidates = [
                i["name"] for i in items
                if i["name"].endswith(".xml") and "primary" not in i["name"].lower() and "header" not in i["name"].lower()
            ]

            if not xml_candidates:
                xml_candidates = [i["name"] for i in items if i["name"].endswith(".xml")]

            if not xml_candidates:
                return [], 0.0, report_date

            # Fetch infotable XML
            infotable_name = xml_candidates[0]
            xml_url = f"https://www.sec.gov/Archives/edgar/data/{cik_int}/{acc_folder}/{infotable_name}"

            time.sleep(0.12)
            xml_resp = requests.get(xml_url, headers=SEC_ARCHIVE_HEADERS, timeout=25)
            if xml_resp.status_code != 200:
                return [], 0.0, report_date

            # Parse XML
            soup = bs4.BeautifulSoup(xml_resp.content, "xml")
            entries = soup.find_all(re.compile(r"infoTable", re.IGNORECASE))
            if not entries:
                entries = soup.find_all("infoTable")

            raw_positions: Dict[str, Dict[str, Any]] = {}
            total_value_sum = 0.0

            for entry in entries:
                def get_tag_text(tag_name: str) -> str:
                    t = entry.find(re.compile(tag_name, re.IGNORECASE))
                    return t.text.strip() if t else ""

                issuer = get_tag_text("nameOfIssuer")
                if not issuer:
                    continue

                cusip = get_tag_text("cusip")
                val_str = get_tag_text("value")
                shrs_tag = entry.find(re.compile(r"shrsOrPrnAmt|sshPrnamt", re.IGNORECASE))
                shrs_str = shrs_tag.text.strip().split()[0] if shrs_tag else "0"

                try:
                    val = float(val_str) if val_str else 0.0
                    # SEC Form 13F reported value is in thousands of USD for older filings,
                    # but as of recent rulemaking, it is reported in exact USD.
                    # Standard check: if average price per share would be fractions of a cent, multiply by 1000
                    shrs = float(shrs_str.replace(",", "")) if shrs_str else 0.0
                    if shrs > 0 and (val / shrs) < 0.05:
                        val = val * 1000.0
                except ValueError:
                    val = 0.0
                    shrs = 0.0

                sym = self._resolve_symbol(issuer, cusip)
                key = sym or issuer

                if key in raw_positions:
                    raw_positions[key]["shares"] += shrs
                    raw_positions[key]["market_value"] += val
                else:
                    raw_positions[key] = {
                        "symbol": sym or key[:12].replace(" ", ""),
                        "company_name": issuer.title(),
                        "cusip": cusip,
                        "shares": shrs,
                        "market_value": val,
                        "reported_date": report_date,
                        "filing_date": filing_date,
                        "source": "SEC Form 13F-HR",
                    }
                total_value_sum += val

            # Compute portfolio percentages and sort
            holdings_list = []
            for item in raw_positions.values():
                val = item["market_value"]
                pct = (val / total_value_sum * 100.0) if total_value_sum > 0 else 0.0
                item["portfolio_pct"] = round(pct, 2)
                item["market_value"] = round(val, 2)
                holdings_list.append(item)

            holdings_list.sort(key=lambda x: x["market_value"], reverse=True)
            return holdings_list, round(total_value_sum, 2), report_date

        except Exception as e:
            print(f"[!] SEC 13F fetch failed for {org_name} (CIK {cik}): {e}")
            return [], 0.0, None

    def _resolve_symbol(self, issuer_name: str, cusip: str) -> Optional[str]:
        """Resolves an issuer name or CUSIP to a public stock ticker symbol."""
        clean_issuer = issuer_name.upper().strip()
        # Direct dictionary check
        if clean_issuer in self._issuer_symbol_cache:
            return self._issuer_symbol_cache[clean_issuer]

        clean_sub = re.sub(r"\b(INC|CORP|LTD|CO|PLC|LLC|LP|AG|NV|CLASS [A-Z]|CL [A-Z]|COM)\b", "", clean_issuer).strip()
        if clean_sub in self._issuer_symbol_cache:
            return self._issuer_symbol_cache[clean_sub]

        # Specific known institutional holdings mapping (ordered from most specific to generic)
        KNOWN_MAPPINGS = [
            ("APPLE HOSPITALITY", "APLE"),
            ("APPLE INC", "AAPL"),
            ("APPLE", "AAPL"),
            ("BANK OF AMER", "BAC"),
            ("OCCIDENTAL PETE", "OXY"),
            ("OCCIDENTAL", "OXY"),
            ("PALANTIR", "PLTR"),
            ("MICRON TECH", "MU"),
            ("INVESCO QQQ", "QQQ"),
            ("SPDR S&P 500", "SPY"),
            ("ALLY FINL", "ALLY"),
            ("SIRIUS XM", "SIRI"),
            ("KROGER", "KR"),
            ("DOMINOS PIZZA", "DPZ"),
            ("PFIZER", "PFE"),
            ("HALLIBURTON", "HAL"),
            ("MOLINA HEALTH", "MOH"),
            ("LULULEMON", "LULU"),
            ("SLM CORP", "SLM"),
            ("BRUKER", "BRKR"),
            ("MICROSOFT", "MSFT"),
            ("NVIDIA", "NVDA"),
            ("AMAZON", "AMZN"),
            ("ALPHABET", "GOOGL"),
            ("META PLATFORMS", "META"),
            ("TESLA", "TSLA"),
            ("BERKSHIRE HATHAWAY", "BRK.B"),
            ("JPMORGAN CHASE", "JPM"),
            ("VISA", "V"),
            ("BROADCOM", "AVGO"),
            ("ELI LILLY", "LLY"),
            ("WALMART", "WMT"),
            ("EXXON MOBIL", "XOM"),
            ("UNITEDHEALTH", "UNH"),
            ("MASTERCARD", "MA"),
            ("PROCTER & GAMBLE", "PG"),
            ("JOHNSON & JOHNSON", "JNJ"),
            ("COSTCO", "COST"),
            ("HOME DEPOT", "HD"),
            ("COCA COLA", "KO"),
            ("AMERICAN EXPRESS", "AXP"),
            ("CHEVRON", "CVX"),
            ("ORACLE", "ORCL"),
            ("NETFLIX", "NFLX"),
            ("ADVANCED MICRO DEVICES", "AMD"),
            ("CHIPOTLE MEXICAN", "CMG"),
            ("HILTON WORLDWIDE", "HLT"),
            ("RESTAURANT BRANDS", "QSR"),
            ("ALIBABA", "BABA"),
            ("TAIWAN SEMICONDUCTOR", "TSM"),
            ("KRAFT HEINZ", "KHC"),
            ("MOODYS", "MCO"),
            ("DAVITA", "DVA"),
            ("CHUBB", "CB"),
            ("CITIGROUP", "C"),
            ("CAPITAL ONE", "COF"),
            ("UBER TECH", "UBER"),
            ("SNOWFLAKE", "SNOW"),
            ("BOOKING HOLDINGS", "BKNG"),
            ("CHARTER COMM", "CHTR"),
            ("CONOCOPHILLIPS", "COP"),
            ("T-MOBILE", "TMUS"),
            ("VERIZON", "VZ"),
            ("AT&T", "T"),
            ("DISNEY", "DIS"),
            ("INTEL", "INTC"),
            ("QUALCOMM", "QCOM"),
            ("CISCO", "CSCO"),
            ("ADOBE", "ADBE"),
            ("SALESFORCE", "CRM"),
            ("SERVICENOW", "NOW"),
        ]
        for prefix, sym in KNOWN_MAPPINGS:
            if prefix in clean_issuer or clean_issuer.startswith(prefix):
                return sym

        return None

    # -------------------------------------------------------------------------
    # 4. Sync a Single Investor into SQLite
    # -------------------------------------------------------------------------
    def sync_investor(self, reg_entry: Dict[str, Any], conn=None) -> Dict[str, Any]:
        """
        Scrapes and synchronizes a single investor's profile, holdings, and activities into SQLite.
        """
        investor_id = reg_entry["investor_id"]
        name = reg_entry["name"]
        inv_type = reg_entry["investor_type"]
        role = reg_entry.get("role")
        org = reg_entry.get("organization")
        sym = reg_entry.get("company_symbol")
        cik = reg_entry.get("cik")
        wiki_slug = reg_entry.get("wiki_slug", name)
        default_photo = reg_entry.get("default_photo")
        exec_names = reg_entry.get("executive_names", [name])
        is_13f = reg_entry.get("is_13f_filer", False)

        print(f"\n=======================================================")
        print(f"[*] Syncing {inv_type.title()} Investor: {name} ({org})")
        print(f"=======================================================")

        # 1. Fetch Profile Bio & Photo from Wikipedia
        wiki_data = self.fetch_wikipedia_bio_and_photo(wiki_slug, fallback_name=name)
        photo_url = wiki_data.get("photo_url") or default_photo
        bio = wiki_data.get("bio")
        wiki_url = wiki_data.get("wikipedia_url")

        holdings = []
        activities = []
        total_port_val = 0.0
        portfolio_date = None

        # 2. Ingest Holdings & Activity based on investor type
        if is_13f and cik:
            print(f"  [+] Parsing SEC Form 13F-HR filings for {org} (CIK: {cik})...")
            holdings_13f, total_13f_val, rep_date = self.fetch_institutional_13f(cik, org)
            if holdings_13f:
                holdings = holdings_13f
                total_port_val = total_13f_val
                portfolio_date = rep_date
                print(f"  [OK] Parsed {len(holdings)} holdings from 13F-HR (Total Value: ${total_port_val:,.2f})")
                # Generate activity entries from top positions
                for h in holdings[:15]:
                    activities.append({
                        "symbol": h["symbol"],
                        "company_name": h["company_name"],
                        "transaction_type": "BUY",
                        "transaction_code": "13F",
                        "shares": h["shares"],
                        "share_price": round(h["market_value"] / h["shares"], 2) if h["shares"] > 0 else None,
                        "total_value": h["market_value"],
                        "shares_owned_after": h["shares"],
                        "transaction_date": h["reported_date"],
                        "filing_date": h["filing_date"],
                        "sec_form": "13F-HR",
                        "sec_filing_url": f"https://www.sec.gov/edgar/browse/?CIK={cik}",
                    })

        # 3. For individual insiders (or individuals with corporate shares), pull Form 4 transactions
        if inv_type == "INDIVIDUAL" and sym:
            print(f"  [+] Ingesting SEC Form 4 insider transactions for {name} on {sym}...")
            txs, latest_shares, latest_date = self.fetch_insider_activity_finnhub(sym, exec_names)
            if txs:
                activities.extend(txs)
                print(f"  [OK] Loaded {len(txs)} SEC Form 4 transactions.")

            # If the individual is primary insider (e.g. Jensen Huang on NVDA, Elon Musk on TSLA)
            if latest_shares and latest_shares > 0:
                # Get current stock price from SQLite company_profiles or quote
                stock_price = 0.0
                try:
                    with get_db() as c:
                        cur = c.cursor()
                        cur.execute("SELECT current_price FROM company_profiles WHERE symbol = ?;", (sym,))
                        p_row = cur.fetchone()
                        if p_row and p_row["current_price"]:
                            stock_price = float(p_row["current_price"])
                except Exception:
                    pass

                holding_val = round(latest_shares * stock_price, 2) if stock_price > 0 else None
                # Add/merge primary corporate equity holding
                existing_holding = next((h for h in holdings if h["symbol"] == sym), None)
                if not existing_holding:
                    holdings.insert(0, {
                        "symbol": sym,
                        "company_name": org,
                        "shares": latest_shares,
                        "market_value": holding_val,
                        "portfolio_pct": 100.0 if not is_13f else None,
                        "shares_change": 0,
                        "shares_change_pct": 0,
                        "reported_date": latest_date,
                        "filing_date": latest_date,
                        "source": "SEC Form 4",
                    })
                    if holding_val and holding_val > total_port_val:
                        total_port_val = holding_val
                        portfolio_date = latest_date

        # If individual has no holdings yet (e.g. initial sync), ensure primary company stock is listed
        if not holdings and sym:
            holdings.append({
                "symbol": sym,
                "company_name": org,
                "shares": 0,
                "market_value": None,
                "portfolio_pct": 100.0,
                "shares_change": 0,
                "shares_change_pct": 0,
                "reported_date": datetime.utcnow().strftime("%Y-%m-%d"),
                "filing_date": datetime.utcnow().strftime("%Y-%m-%d"),
                "source": "SEC Form 4",
            })

        # Profile document to upsert
        profile_doc = {
            "investor_id": investor_id,
            "name": name,
            "investor_type": inv_type,
            "role": role,
            "organization": org,
            "company_symbol": sym,
            "cik": cik,
            "photo_url": photo_url,
            "bio": bio,
            "wikipedia_url": wiki_url,
            "portfolio_date": portfolio_date or datetime.utcnow().strftime("%Y-%m-%d"),
            "total_portfolio_value": total_port_val,
            "holdings_count": len(holdings),
            "net_worth_estimate": reg_entry.get("net_worth_estimate"),
            "aum": reg_entry.get("aum"),
        }

        # 4. Save into Database
        def _save(active_conn):
            upsert_investor_profile(active_conn, profile_doc)
            if holdings:
                upsert_investor_holdings(active_conn, investor_id, holdings)
            if activities:
                insert_investor_activity(active_conn, investor_id, activities)

        if conn is not None:
            _save(conn)
        else:
            with get_db() as local_conn:
                _save(local_conn)

        print(f"  [DONE] Finished syncing {name}. Profile, {len(holdings)} holdings, and {len(activities)} activities saved to DB.")
        return {
            "investor_id": investor_id,
            "name": name,
            "holdings_count": len(holdings),
            "activities_count": len(activities),
            "total_portfolio_value": total_port_val,
        }

    # -------------------------------------------------------------------------
    # 5. Sync Complete Registry
    # -------------------------------------------------------------------------
    def sync_all_registry(self, max_count: Optional[int] = None) -> List[Dict[str, Any]]:
        """Synchronizes all registered investors into SQLite."""
        results = []
        entries = INVESTOR_REGISTRY[:max_count] if max_count else INVESTOR_REGISTRY
        print(f"\n=======================================================")
        print(f"[*] Starting Batch Sync of {len(entries)} Registered Investors")
        print(f"=======================================================")

        with get_db() as conn:
            for idx, entry in enumerate(entries, start=1):
                try:
                    res = self.sync_investor(entry, conn=conn)
                    results.append(res)
                    time.sleep(0.5)  # Safe spacing between entries
                except Exception as ex:
                    print(f"[!] Error syncing {entry['name']}: {ex}")

        print(f"\n[DONE] Batch Sync Complete! Successfully synchronized {len(results)} investor profiles.")
        return results

    # -------------------------------------------------------------------------
    # 6. Dynamic Scrape of Any Arbitrary Investor
    # -------------------------------------------------------------------------
    def scrape_custom_investor(
        self,
        name: str,
        organization: str,
        role: str = "Executive",
        symbol: Optional[str] = None,
        cik: Optional[str] = None,
        investor_type: str = "INDIVIDUAL",
    ) -> Dict[str, Any]:
        """
        Dynamically scrapes and inserts any custom individual or institution.
        """
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
        entry = {
            "investor_id": slug,
            "name": name,
            "investor_type": investor_type.upper(),
            "role": role,
            "organization": organization,
            "company_symbol": symbol.upper() if symbol else None,
            "cik": cik,
            "wiki_slug": name.replace(" ", "_"),
            "executive_names": [name],
            "is_13f_filer": investor_type.upper() == "INSTITUTIONAL",
        }
        return self.sync_investor(entry)
