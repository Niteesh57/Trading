"""
Trump Circle & Major Institutions Scraper
Adds to the same SQLite trading.db used by bulk_people_scraper.py:
  1. Trump family & in-laws
  2. Senior administration (Cabinet, cabinet-level, White House staff)
  3. Federal Reserve Board of Governors
  4. Trump-linked companies and the largest institutional investors

Roster verified against Britannica / whitehouse.gov / federalreserve.gov on 2026-09-28.
Rosters change often (Cabinet turnover was heavy in 2026), so keep ROSTER_AS_OF updated.

Design choices:
  * Photos and bios come from the live Wikipedia REST API, not hard-coded URLs.
  * No portfolio holdings are invented. Rows are profiles only; real holdings should
    come from Form 4 / 13F / OGE 278e data through your existing scrapers.
  * People already in the DB (e.g. from the Congress feed) are matched by normalized
    name and updated in place, so no duplicate rows are created.

Usage:
    python trump_circle_scraper.py                       # everything
    python trump_circle_scraper.py --group family
    python trump_circle_scraper.py --group institutions --no-wiki
    python trump_circle_scraper.py --verify-ciks         # sanity-check CIKs against SEC
"""
import re
import sys
import time
import argparse
from pathlib import Path
from urllib.parse import quote
from typing import Dict, List, Optional

import requests

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
for _p in (PROJECT_ROOT, BASE_DIR):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

try:
    import WorkAround.database as db
except ImportError:
    import database as db

ROSTER_AS_OF = "2026-09-28"
HEADERS = {"User-Agent": "MarketIntelligenceBot/2.0 (admin@marketintel.org)", "Accept": "application/json"}
WIKI_SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/{}"
WIKI_SEARCH = "https://en.wikipedia.org/w/api.php"


def P(name, category, role, org, wiki=None, symbol=None, cik=None, itype="INDIVIDUAL"):
    """Compact registry entry."""
    return {"name": name, "category": category, "role": role, "organization": org,
            "wiki": wiki, "company_symbol": symbol, "cik": cik, "investor_type": itype}


# -----------------------------------------------------------------------------
# 1. Trump family & in-laws
# -----------------------------------------------------------------------------
FAMILY = [
    P("Donald Trump Jr.", "Trump Family", "Son of President Trump; EVP, The Trump Organization; co-founder, World Liberty Financial", "The Trump Organization", "Donald_Trump_Jr.", "ABTC"),
    P("Eric Trump", "Trump Family", "Son of President Trump; EVP, The Trump Organization; co-founder, World Liberty Financial & American Bitcoin", "The Trump Organization", "Eric_Trump", "ABTC"),
    P("Ivanka Trump", "Trump Family", "Daughter of President Trump; former Senior Advisor to the President (first term)", "Trump family", "Ivanka_Trump"),
    P("Jared Kushner", "Trump Family", "Son-in-law of President Trump; founder & CEO, Affinity Partners; former Senior Advisor (first term)", "Affinity Partners", "Jared_Kushner"),
    P("Lara Trump", "Trump Family", "Daughter-in-law of President Trump (wife of Eric Trump); media host; former RNC co-chair", "Trump family", "Lara_Trump"),
    P("Tiffany Trump", "Trump Family", "Daughter of President Trump", "Trump family", "Tiffany_Trump"),
    P("Barron Trump", "Trump Family", "Youngest son of President Trump", "Trump family", "Barron_Trump"),
    P("Melania Trump", "Trump Family", "First Lady of the United States", "Executive Branch of the United States", "Melania_Trump"),
    P("Michael Boulos", "Trump Family", "Son-in-law of President Trump (husband of Tiffany Trump); businessman", "Trump family", "Michael_Boulos"),
    P("Massad Boulos", "Trump Family", "Senior Advisor to the President (Arab & African affairs); father of Michael Boulos", "Executive Branch of the United States", "Massad_Boulos"),
    P("Charles Kushner", "Trump Family", "U.S. Ambassador to France; father of Jared Kushner", "U.S. Department of State", "Charles_Kushner"),
    P("Steve Witkoff", "Trump Inner Circle", "Special Envoy (Middle East & peace missions); real-estate developer; father of WLF co-founder Zach Witkoff", "Executive Branch of the United States", "Steve_Witkoff"),
]

# -----------------------------------------------------------------------------
# 2. Senior administration (per Britannica "Second Cabinet of Donald Trump", Aug 21 2026,
#    plus whitehouse.gov and DOJ/DNI appointment records).
#    Deliberately omitted: Secretary of Labor and National Security Adviser
#    (vacant/unclear in sources at time of writing).
# -----------------------------------------------------------------------------
_A = "Trump Administration"
_EOB = "Executive Branch of the United States"
ADMIN = [
    P("J.D. Vance", _A, "Vice President of the United States", _EOB, "JD_Vance", itype="POLITICIAN"),
    P("Marco Rubio", _A, "Secretary of State", "U.S. Department of State", "Marco_Rubio", itype="POLITICIAN"),
    P("Scott Bessent", _A, "Secretary of the Treasury", "U.S. Department of the Treasury", "Scott_Bessent", itype="POLITICIAN"),
    P("Pete Hegseth", _A, "Secretary of Defense", "U.S. Department of Defense", "Pete_Hegseth", itype="POLITICIAN"),
    P("Todd Blanche", _A, "Attorney General (confirmed Aug 2026)", "U.S. Department of Justice", "Todd_Blanche", itype="POLITICIAN"),
    P("Doug Burgum", _A, "Secretary of the Interior", "U.S. Department of the Interior", "Doug_Burgum", itype="POLITICIAN"),
    P("Brooke Rollins", _A, "Secretary of Agriculture", "U.S. Department of Agriculture", "Brooke_Rollins", itype="POLITICIAN"),
    P("Howard Lutnick", _A, "Secretary of Commerce", "U.S. Department of Commerce", "Howard_Lutnick", itype="POLITICIAN"),
    P("Robert F. Kennedy Jr.", _A, "Secretary of Health and Human Services", "U.S. Department of Health and Human Services", "Robert_F._Kennedy_Jr.", itype="POLITICIAN"),
    P("Scott Turner", _A, "Secretary of Housing and Urban Development", "U.S. Department of Housing and Urban Development", "Scott_Turner_(politician)", itype="POLITICIAN"),
    P("Sean Duffy", _A, "Secretary of Transportation", "U.S. Department of Transportation", "Sean_Duffy", itype="POLITICIAN"),
    P("Chris Wright", _A, "Secretary of Energy", "U.S. Department of Energy", None, itype="POLITICIAN"),
    P("Linda McMahon", _A, "Secretary of Education", "U.S. Department of Education", "Linda_McMahon", itype="POLITICIAN"),
    P("Doug Collins", _A, "Secretary of Veterans Affairs", "U.S. Department of Veterans Affairs", "Doug_Collins_(politician)", itype="POLITICIAN"),
    P("Markwayne Mullin", _A, "Secretary of Homeland Security (confirmed Mar 2026; formerly U.S. Senator)", "U.S. Department of Homeland Security", "Markwayne_Mullin", itype="POLITICIAN"),
    P("John Ratcliffe", _A, "Director of the CIA", "Central Intelligence Agency", "John_Ratcliffe", itype="POLITICIAN"),
    P("Jay Clayton", _A, "Director of National Intelligence (since Aug 2026)", "Office of the Director of National Intelligence", "Jay_Clayton", itype="POLITICIAN"),
    P("Kash Patel", _A, "Director of the FBI", "Federal Bureau of Investigation", "Kash_Patel", itype="POLITICIAN"),
    P("Mike Waltz", _A, "U.S. Ambassador to the United Nations", "United States Mission to the UN", "Mike_Waltz", itype="POLITICIAN"),
    P("Matthew Whitaker", _A, "U.S. Ambassador to NATO", "U.S. Mission to NATO", "Matthew_Whitaker", itype="POLITICIAN"),
    P("Mike Huckabee", _A, "U.S. Ambassador to Israel", "U.S. Embassy in Israel", "Mike_Huckabee", itype="POLITICIAN"),
    P("Lee Zeldin", _A, "Administrator of the EPA", "Environmental Protection Agency", "Lee_Zeldin", itype="POLITICIAN"),
    P("Mehmet Oz", _A, "Administrator of the Centers for Medicare & Medicaid Services", "CMS", "Mehmet_Oz", itype="POLITICIAN"),
    P("Kelly Loeffler", _A, "Administrator of the Small Business Administration", "Small Business Administration", "Kelly_Loeffler", itype="POLITICIAN"),
    P("Russell Vought", _A, "Director of the Office of Management and Budget", "Office of Management and Budget", "Russell_Vought", itype="POLITICIAN"),
    P("Jamieson Greer", _A, "U.S. Trade Representative", "Office of the U.S. Trade Representative", "Jamieson_Greer", itype="POLITICIAN"),
    P("Susie Wiles", _A, "White House Chief of Staff", _EOB, "Susie_Wiles", itype="POLITICIAN"),
    P("Stephen Miller", _A, "Deputy Chief of Staff & Homeland Security Advisor", _EOB, "Stephen_Miller_(political_advisor)", itype="POLITICIAN"),
    P("Tom Homan", _A, "Border Czar", _EOB, "Tom_Homan", itype="POLITICIAN"),
    P("David Warrington", _A, "White House Counsel", _EOB, None, itype="POLITICIAN"),
    P("Steven Cheung", _A, "White House Communications Director", _EOB, "Steven_Cheung", itype="POLITICIAN"),
    P("Karoline Leavitt", _A, "White House Press Secretary", _EOB, "Karoline_Leavitt", itype="POLITICIAN"),
    P("Brendan Carr", _A, "Chairman of the FCC", "Federal Communications Commission", "Brendan_Carr", itype="POLITICIAN"),
]

# -----------------------------------------------------------------------------
# 3. Federal Reserve Board of Governors (federalreserve.gov, Sept 2026)
# -----------------------------------------------------------------------------
_F = "Federal Reserve"
_FRB = "Board of Governors of the Federal Reserve System"
FED = [
    P("Kevin Warsh", _F, "Chair (since May 22, 2026)", _FRB, "Kevin_Warsh"),
    P("Philip Jefferson", _F, "Vice Chair", _FRB, "Philip_N._Jefferson"),
    P("Michelle Bowman", _F, "Vice Chair for Supervision", _FRB, "Michelle_Bowman"),
    P("Jerome Powell", _F, "Governor; Chair 2018-2026", _FRB, "Jerome_Powell"),
    P("Christopher Waller", _F, "Governor", _FRB, "Christopher_Waller"),
    P("Michael Barr", _F, "Governor", _FRB, "Michael_Barr_(economist)"),
    P("Lisa Cook", _F, "Governor", _FRB, "Lisa_D._Cook"),
]

# -----------------------------------------------------------------------------
# 4. Institutions: Trump-linked companies + largest institutional investors.
#    CIKs are from memory: run --verify-ciks before trusting them.
# -----------------------------------------------------------------------------
_TL = "Trump-Linked Company"
_II = "Institutional Investor"
INSTITUTIONS = [
    P("Trump Media & Technology Group", _TL, "Public company (Truth Social parent)", "Trump Media & Technology Group", "Trump_Media_%26_Technology_Group", "DJT", "0001849635", "INSTITUTIONAL"),
    P("American Bitcoin Corp.", _TL, "Bitcoin miner / treasury company backed by Eric Trump & Donald Trump Jr.", "American Bitcoin Corp.", "American_Bitcoin", "ABTC", None, "INSTITUTIONAL"),
    P("World Liberty Financial", _TL, "Crypto/DeFi platform co-founded by the Trump family and Witkoff family", "World Liberty Financial", "World_Liberty_Financial", None, None, "INSTITUTIONAL"),
    P("The Trump Organization", _TL, "Private family real-estate and licensing business", "The Trump Organization", "Trump_Organization", None, None, "INSTITUTIONAL"),
    P("Affinity Partners", _TL, "Private equity firm founded by Jared Kushner", "Affinity Partners", "Affinity_Partners", None, None, "INSTITUTIONAL"),
    P("BlackRock", _II, "World's largest asset manager", "BlackRock, Inc.", "BlackRock", "BLK", "0001364742", "INSTITUTIONAL"),
    P("Vanguard Group", _II, "Index fund and ETF giant", "The Vanguard Group", "Vanguard_Group", None, "0000102909", "INSTITUTIONAL"),
    P("State Street", _II, "Custody bank and asset manager (SPDR ETFs)", "State Street Corporation", "State_Street_Corporation", "STT", "0000093751", "INSTITUTIONAL"),
    P("Fidelity Investments", _II, "Asset manager (FMR LLC)", "FMR LLC", "Fidelity_Investments", None, "0000315066", "INSTITUTIONAL"),
    P("Berkshire Hathaway", _II, "Holding company led by Warren Buffett", "Berkshire Hathaway Inc.", "Berkshire_Hathaway", "BRK-B", "0001067983", "INSTITUTIONAL"),
    P("Bridgewater Associates", _II, "Hedge fund founded by Ray Dalio", "Bridgewater Associates", "Bridgewater_Associates", None, "0001350694", "INSTITUTIONAL"),
    P("Citadel", _II, "Hedge fund founded by Ken Griffin", "Citadel Advisors", "Citadel_LLC", None, "0001423053", "INSTITUTIONAL"),
    P("Renaissance Technologies", _II, "Quantitative hedge fund", "Renaissance Technologies", "Renaissance_Technologies", None, "0001037389", "INSTITUTIONAL"),
    P("Two Sigma", _II, "Quantitative investment manager", "Two Sigma Investments", "Two_Sigma", None, "0001179392", "INSTITUTIONAL"),
    P("T. Rowe Price", _II, "Asset manager", "T. Rowe Price Group", "T._Rowe_Price", "TROW", "0001113169", "INSTITUTIONAL"),
    P("JPMorgan Chase", _II, "Largest U.S. bank", "JPMorgan Chase & Co.", "JPMorgan_Chase", "JPM", "0000019617", "INSTITUTIONAL"),
    P("Goldman Sachs", _II, "Investment bank", "The Goldman Sachs Group, Inc.", "Goldman_Sachs", "GS", "0000886982", "INSTITUTIONAL"),
    P("Morgan Stanley", _II, "Investment bank and wealth manager", "Morgan Stanley", "Morgan_Stanley", "MS", "0000895421", "INSTITUTIONAL"),
]

GROUPS: Dict[str, List[dict]] = {
    "family": FAMILY,
    "administration": ADMIN,
    "fed": FED,
    "institutions": INSTITUTIONS,
}


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


class TrumpCircleScraper:
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update(HEADERS)

    # ---- Wikipedia enrichment -------------------------------------------------
    def _wiki_summary(self, title: str) -> Optional[dict]:
        try:
            r = self.session.get(WIKI_SUMMARY.format(quote(title, safe="_()")), timeout=15)
            if r.status_code != 200:
                return None
            d = r.json()
            return None if d.get("type") == "disambiguation" else d
        except Exception:
            return None

    def wiki_lookup(self, title: Optional[str], query: str) -> dict:
        d = self._wiki_summary(title) if title else None
        if not d:  # fall back to search
            try:
                r = self.session.get(WIKI_SEARCH, params={"action": "opensearch", "search": query,
                                                          "limit": 1, "format": "json"}, timeout=15)
                hits = r.json()[1] if r.ok else []
                if hits:
                    d = self._wiki_summary(hits[0].replace(" ", "_"))
            except Exception:
                d = None
        if not d:
            return {}
        return {
            "photo_url": (d.get("thumbnail") or {}).get("source"),
            "extract": d.get("extract"),
            "wikipedia_url": ((d.get("content_urls") or {}).get("desktop") or {}).get("page"),
        }

    # ---- Ingest ---------------------------------------------------------------
    def ingest(self, conn, groups: Optional[List[str]] = None, enrich: bool = True) -> int:
        groups = groups or list(GROUPS)
        rows = conn.execute("SELECT investor_id, name FROM investor_profiles;").fetchall()
        existing = {norm(r["name"]): r["investor_id"] for r in rows}

        total = 0
        for g in groups:
            print(f"\n[*] Ingesting group '{g}' ({len(GROUPS[g])} entries, roster as of {ROSTER_AS_OF})")
            for e in GROUPS[g]:
                inv_id = existing.get(norm(e["name"])) or slugify(e["name"])
                base_bio = f"{e['name']}: {e['role']}, {e['organization']}."
                profile = {
                    "investor_id": inv_id,
                    "name": e["name"],
                    "investor_type": e["investor_type"],
                    "category": e["category"],
                    "role": e["role"],
                    "organization": e["organization"],
                    "company_symbol": e["company_symbol"],
                    "photo_url": None,
                    "bio": base_bio,
                    "wikipedia_url": f"https://en.wikipedia.org/wiki/{e['wiki']}" if e["wiki"] else None,
                }
                if e["cik"]:
                    profile["cik"] = e["cik"]

                if enrich:
                    w = self.wiki_lookup(e["wiki"], e["name"])
                    if w.get("photo_url"):
                        profile["photo_url"] = w["photo_url"]
                    if w.get("wikipedia_url"):
                        profile["wikipedia_url"] = w["wikipedia_url"]
                    if w.get("extract"):
                        profile["bio"] = f"{base_bio} {w['extract']}"
                    time.sleep(0.1)

                db.upsert_investor_profile(conn, profile)
                existing[norm(e["name"])] = inv_id
                total += 1
                print(f"  [+] {e['name']:<32} {e['role'][:60]}")
        print(f"\n[OK] Upserted {total} profiles.")
        return total

    # ---- CIK sanity check -----------------------------------------------------
    def verify_ciks(self) -> None:
        print("\n[*] Verifying CIKs against SEC EDGAR...")
        for e in INSTITUTIONS:
            if not e["cik"]:
                continue
            try:
                r = self.session.get(f"https://data.sec.gov/submissions/CIK{e['cik']}.json", timeout=15)
                sec_name = r.json().get("name", "") if r.ok else ""
            except Exception:
                sec_name = ""
            first = norm(e["name"].split()[0])
            status = "OK      " if first and first in norm(sec_name) else "MISMATCH"
            print(f"  [{status}] {e['name']:<28} CIK {e['cik']} -> {sec_name or 'no response'}")
            time.sleep(0.15)


def main():
    ap = argparse.ArgumentParser(description="Ingest Trump family, senior administration, Fed and major institutions")
    ap.add_argument("--group", choices=list(GROUPS) + ["all"], default="all")
    ap.add_argument("--no-wiki", action="store_true", help="Skip Wikipedia photo/bio enrichment")
    ap.add_argument("--verify-ciks", action="store_true", help="Check institution CIKs against SEC and exit")
    args = ap.parse_args()

    scraper = TrumpCircleScraper()
    if args.verify_ciks:
        scraper.verify_ciks()
        return
    groups = None if args.group == "all" else [args.group]
    with db.get_db() as conn:
        scraper.ingest(conn, groups, enrich=not args.no_wiki)


if __name__ == "__main__":
    main()