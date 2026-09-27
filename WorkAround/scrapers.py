"""
Index Constituent Scrapers for Major US Benchmarks
(S&P 500, Nasdaq-100, Dow Jones 30, S&P MidCap 400, S&P SmallCap 600)
"""
import io
import re
import requests
import pandas as pd
from typing import Dict, List, Any
from WorkAround.config import HTTP_HEADERS, INDEX_DEFINITIONS


def normalize_symbol(symbol: str) -> str:
    """Normalize symbol format: convert dashes or slashes to dots (e.g. BRK.B) and remove footnotes."""
    if not symbol or not isinstance(symbol, str):
        return ""
    # Remove citation brackets like [1], [a]
    cleaned = re.sub(r"\[.*?\]", "", symbol).strip().upper()
    # Replace slashes or hyphens in share classes (e.g. BRK/B or BRK-B -> BRK.B)
    cleaned = cleaned.replace("/", ".").replace("-", ".")
    return cleaned


class IndexScraper:
    def __init__(self, headers: Dict[str, str] = HTTP_HEADERS):
        self.headers = headers

    def _get_page_tables(self, url: str) -> List[pd.DataFrame]:
        response = requests.get(url, headers=self.headers, timeout=20)
        response.raise_for_status()
        return pd.read_html(io.StringIO(response.text))

    def scrape_sp500(self) -> List[Dict[str, Any]]:
        """Scrape S&P 500 constituents (~503 companies)."""
        url = "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies"
        tables = self._get_page_tables(url)
        df = tables[0]

        results = []
        for _, row in df.iterrows():
            sym = normalize_symbol(str(row.get("Symbol", "")))
            if not sym:
                continue
            date_added = str(row.get("Date added", "")).split(" ")[0].strip()
            if date_added.lower() in ("nan", "nat", ""):
                date_added = None

            results.append({
                "symbol": sym,
                "name": str(row.get("Security", "")).strip(),
                "sector": str(row.get("GICS Sector", "")).strip(),
                "sub_industry": str(row.get("GICS Sub-Industry", "")).strip(),
                "headquarters": str(row.get("Headquarters Location", "")).strip(),
                "cik": str(row.get("CIK", "")).strip(),
                "date_added": date_added,
            })
        return results

    def scrape_nasdaq100(self) -> List[Dict[str, Any]]:
        """Scrape Nasdaq-100 constituents (~101 companies)."""
        url = "https://en.wikipedia.org/wiki/List_of_NASDAQ-100_companies"
        tables = self._get_page_tables(url)
        df = tables[0]

        sym_col = [c for c in df.columns if any(k in str(c).lower() for k in ["ticker", "symbol"])][0]
        name_col = [c for c in df.columns if "company" in str(c).lower()][0]
        sector_col = [c for c in df.columns if "industry" in str(c).lower() or "sector" in str(c).lower()]
        subsector_col = [c for c in df.columns if "subsector" in str(c).lower() or "sub-industry" in str(c).lower()]

        results = []
        for _, row in df.iterrows():
            sym = normalize_symbol(str(row[sym_col]))
            if not sym:
                continue
            sector = str(row[sector_col[0]]).strip() if sector_col else None
            sub_ind = str(row[subsector_col[0]]).strip() if subsector_col else None

            results.append({
                "symbol": sym,
                "name": str(row[name_col]).strip(),
                "sector": sector,
                "sub_industry": sub_ind,
                "headquarters": None,
                "cik": None,
                "date_added": None,
            })
        return results

    def scrape_djia(self) -> List[Dict[str, Any]]:
        """Scrape Dow Jones Industrial Average constituents (30 blue-chip companies)."""
        url = "https://en.wikipedia.org/wiki/List_of_Dow_Jones_Industrial_Average_companies"
        tables = self._get_page_tables(url)
        df = tables[0]

        sym_col = [c for c in df.columns if "symbol" in str(c).lower()][0]
        name_col = [c for c in df.columns if "company" in str(c).lower()][0]
        sector_col = [c for c in df.columns if "sector" in str(c).lower() or "industry" in str(c).lower()]
        date_col = [c for c in df.columns if "date" in str(c).lower()]

        results = []
        for _, row in df.iterrows():
            sym = normalize_symbol(str(row[sym_col]))
            if not sym:
                continue
            sector = str(row[sector_col[0]]).strip() if sector_col else None
            date_added = str(row[date_col[0]]).split(" ")[0].strip() if date_col else None
            if date_added and date_added.lower() in ("nan", "nat", ""):
                date_added = None

            results.append({
                "symbol": sym,
                "name": str(row[name_col]).strip(),
                "sector": sector,
                "sub_industry": None,
                "headquarters": None,
                "cik": None,
                "date_added": date_added,
            })
        return results

    def scrape_sp400_midcap(self) -> List[Dict[str, Any]]:
        """Scrape S&P MidCap 400 constituents (400 mid-range companies)."""
        url = "https://en.wikipedia.org/wiki/List_of_S%26P_400_companies"
        tables = self._get_page_tables(url)
        df = tables[0]

        sym_col = [c for c in df.columns if any(k in str(c).lower() for k in ["symbol", "ticker"])][0]
        name_col = [c for c in df.columns if any(k in str(c).lower() for k in ["security", "company", "name"])][0]
        sector_col = [c for c in df.columns if "sector" in str(c).lower()]
        sub_col = [c for c in df.columns if "sub-industry" in str(c).lower() or "sub industry" in str(c).lower()]
        hq_col = [c for c in df.columns if "headquarters" in str(c).lower()]

        results = []
        for _, row in df.iterrows():
            sym = normalize_symbol(str(row[sym_col]))
            if not sym:
                continue
            sector = str(row[sector_col[0]]).strip() if sector_col else None
            sub_ind = str(row[sub_col[0]]).strip() if sub_col else None
            hq = str(row[hq_col[0]]).strip() if hq_col else None

            results.append({
                "symbol": sym,
                "name": str(row[name_col]).strip(),
                "sector": sector,
                "sub_industry": sub_ind,
                "headquarters": hq,
                "cik": None,
                "date_added": None,
            })
        return results

    def scrape_sp600_smallcap(self) -> List[Dict[str, Any]]:
        """Scrape S&P SmallCap 600 constituents (~603 small-range companies)."""
        url = "https://en.wikipedia.org/wiki/List_of_S%26P_600_companies"
        tables = self._get_page_tables(url)
        df = tables[0]

        sym_col = [c for c in df.columns if any(k in str(c).lower() for k in ["symbol", "ticker"])][0]
        name_col = [c for c in df.columns if any(k in str(c).lower() for k in ["company", "security", "name"])][0]
        sector_col = [c for c in df.columns if "sector" in str(c).lower()]
        sub_col = [c for c in df.columns if "sub-industry" in str(c).lower() or "sub industry" in str(c).lower()]
        cik_col = [c for c in df.columns if "cik" in str(c).lower()]

        results = []
        for _, row in df.iterrows():
            sym = normalize_symbol(str(row[sym_col]))
            if not sym:
                continue
            sector = str(row[sector_col[0]]).strip() if sector_col else None
            sub_ind = str(row[sub_col[0]]).strip() if sub_col else None
            cik = str(row[cik_col[0]]).strip() if cik_col else None

            results.append({
                "symbol": sym,
                "name": str(row[name_col]).strip(),
                "sector": sector,
                "sub_industry": sub_ind,
                "headquarters": None,
                "cik": cik,
                "date_added": None,
            })
        return results

    def scrape_by_index_id(self, index_id: str) -> List[Dict[str, Any]]:
        """Dispatch scraper by index ID."""
        mapping = {
            "SP500": self.scrape_sp500,
            "NASDAQ100": self.scrape_nasdaq100,
            "DJIA": self.scrape_djia,
            "SP400": self.scrape_sp400_midcap,
            "SP600": self.scrape_sp600_smallcap,
        }
        scraper_func = mapping.get(index_id.upper())
        if not scraper_func:
            raise ValueError(f"Unknown index ID: {index_id}. Supported: {list(mapping.keys())}")
        return scraper_func()
