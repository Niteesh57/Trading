"""
Interactive Test & CLI Tool for Individual People & Investor Portfolios
Run:
  python test_investors.py                         # Demonstrates Jensen Huang, D. E. Shaw, and Warren Buffett
  python test_investors.py --investor jensen-huang # Shows complete profile, holdings, and SEC activity
  python test_investors.py --investor de-shaw      # Shows institutional 13F portfolio
  python test_investors.py --list                  # Lists all investors currently saved in database
  python test_investors.py --sync-all              # Batch synchronizes all registered investors
"""
import sys
import argparse
from pathlib import Path
from datetime import datetime

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

try:
    from WorkAround.config import DATABASE_PATH
    import WorkAround.database as db
    from WorkAround.investor_scraper import InvestorScraper, INVESTOR_REGISTRY
except ImportError:
    from config import DATABASE_PATH
    import database as db
    from investor_scraper import InvestorScraper, INVESTOR_REGISTRY


def print_investor_card(investor_id: str) -> None:
    """Renders a beautifully formatted profile, holdings table, and recent activity feed."""
    with db.get_db() as conn:
        profile = db.get_investor_profile(conn, investor_id)
        if not profile:
            print(f"[!] Investor '{investor_id}' not found in database. Run with --sync {investor_id} first.")
            return

        holdings = db.get_investor_holdings(conn, investor_id)
        activities = db.get_investor_activity(conn, investor_id, limit=10)

    name = profile.get("name", "Unknown")
    inv_type = profile.get("investor_type", "INDIVIDUAL")
    role = profile.get("role") or "Investor / Executive"
    org = profile.get("organization") or "Independent"
    sym = profile.get("company_symbol") or "N/A"
    cik = profile.get("cik") or "N/A"
    port_val = profile.get("total_portfolio_value") or 0.0
    val_str = f"${port_val / 1e9:,.2f} Billion" if port_val >= 1e9 else f"${port_val / 1e6:,.2f} Million"
    net_worth = profile.get("net_worth_estimate") or "N/A"
    port_date = profile.get("portfolio_date") or "N/A"
    photo = profile.get("photo_url") or "None"
    wiki = profile.get("wikipedia_url") or "None"
    bio = profile.get("bio") or "No biography available."

    print("\n" + "=" * 84)
    print(f"  {name.upper()}  [{inv_type}]")
    print("=" * 84)
    print(f"  Role:             {role}")
    print(f"  Organization:     {org}")
    print(f"  Primary Symbol:   {sym}")
    print(f"  SEC CIK:          {cik}")
    if inv_type == "INDIVIDUAL" and net_worth != "N/A":
        print(f"  Net Worth Est:    {net_worth}")
    print(f"  Reported AUM/Val: {val_str} ({len(holdings)} holdings)")
    print(f"  Portfolio Date:   {port_date}")
    print(f"  Photo URL:        {photo}")
    print(f"  Wikipedia:        {wiki}")
    print("-" * 84)
    print("  BIOGRAPHY:")
    # Wrap bio to 80 chars
    words = bio.split()
    line = "  "
    for w in words:
        if len(line) + len(w) + 1 > 82:
            print(line)
            line = "  " + w
        else:
            line += " " + w if line.strip() else w
    if line.strip():
        print(line)

    print("-" * 84)
    print(f"  PORTFOLIO HOLDINGS (Showing Top {min(len(holdings), 12)} of {len(holdings)} positions):")
    print(f"  {'+':-^10}+{':':-^28}+{':':-^16}+{':':-^18}+{':':-^10}+")
    print(f"  | {'Symbol':<8} | {'Company Name':<26} | {'Shares':<14} | {'Market Value':<16} | {'Weight':<8} |")
    print(f"  {'+':-^10}+{':':-^28}+{':':-^16}+{':':-^18}+{':':-^10}+")

    if not holdings:
        print(f"  | {'No reportable holdings recorded yet':<78} |")
    else:
        for h in holdings[:12]:
            s_sym = (h.get("symbol") or "")[:8]
            s_name = (h.get("company_name") or "")[:26]
            s_shares = f"{h.get('shares', 0):,.0f}"[:14]
            mv = h.get("market_value") or 0.0
            if mv >= 1e9:
                s_val = f"${mv / 1e9:,.2f} B"
            elif mv >= 1e6:
                s_val = f"${mv / 1e6:,.2f} M"
            elif mv > 0:
                s_val = f"${mv:,.2f}"
            else:
                s_val = "N/A"
            s_pct = f"{h.get('portfolio_pct', 0):.2f}%" if h.get("portfolio_pct") else "N/A"
            print(f"  | {s_sym:<8} | {s_name:<26} | {s_shares:>14} | {s_val:>16} | {s_pct:>8} |")
    print(f"  {'+':-^10}+{':':-^28}+{':':-^16}+{':':-^18}+{':':-^10}+")

    print("-" * 84)
    print(f"  RECENT SEC ACTIVITY & TRANSACTIONS (Latest {min(len(activities), 8)}):")
    print(f"  {'+':-^14}+{':':-^10}+{':':-^8}+{':':-^14}+{':':-^14}+{':':-^18}+")
    print(f"  | {'Date':<12} | {'Symbol':<8} | {'Type':<6} | {'Shares':<12} | {'Price':<12} | {'Total Value':<16} |")
    print(f"  {'+':-^14}+{':':-^10}+{':':-^8}+{':':-^14}+{':':-^14}+{':':-^18}+")

    if not activities:
        print(f"  | {'No recent SEC transactions recorded':<80} |")
    else:
        for a in activities[:8]:
            d = (a.get("transaction_date") or "")[:12]
            sym_act = (a.get("symbol") or "")[:8]
            t_type = (a.get("transaction_type") or "OTHER")[:6]
            sh = f"{a.get('shares', 0):,.0f}"[:12]
            pr = f"${a.get('share_price', 0):,.2f}" if a.get("share_price") else "-"
            tv = a.get("total_value") or 0.0
            tv_str = f"${tv / 1e6:,.2f} M" if tv >= 1e6 else (f"${tv:,.0f}" if tv > 0 else "-")
            print(f"  | {d:<12} | {sym_act:<8} | {t_type:<6} | {sh:>12} | {pr:>12} | {tv_str:>16} |")
    print(f"  {'+':-^14}+{':':-^10}+{':':-^8}+{':':-^14}+{':':-^14}+{':':-^18}+")
    print("=" * 84 + "\n")


def list_all_saved_investors() -> None:
    """Lists all investors stored in SQLite."""
    with db.get_db() as conn:
        investors = db.list_investor_profiles(conn)

    print("\n" + "=" * 92)
    print("  CURRENT INVESTORS IN DATABASE (SQLite Universe)")
    print("=" * 92)
    print(f"  {'+':-^22}+{':':-^14}+{':':-^28}+{':':-^12}+{':':-^12}+")
    print(f"  | {'Investor ID':<20} | {'Type':<12} | {'Organization':<26} | {'Holdings':<10} | {'Portfolio':<10} |")
    print(f"  {'+':-^22}+{':':-^14}+{':':-^28}+{':':-^12}+{':':-^12}+")

    if not investors:
        print(f"  | {'No investors saved yet. Run python test_investors.py to sync sample set.':<88} |")
    else:
        for inv in investors:
            i_id = inv.get("investor_id", "")[:20]
            i_type = inv.get("investor_type", "")[:12]
            i_org = (inv.get("organization") or inv.get("name", ""))[:26]
            i_cnt = str(inv.get("holdings_count", 0))[:10]
            val = inv.get("total_portfolio_value") or 0.0
            val_s = f"${val / 1e9:,.1f}B" if val >= 1e9 else f"${val / 1e6:,.1f}M"
            print(f"  | {i_id:<20} | {i_type:<12} | {i_org:<26} | {i_cnt:>10} | {val_s:>10} |")

    print(f"  {'+':-^22}+{':':-^14}+{':':-^28}+{':':-^12}+{':':-^12}+")
    print(f"  Total Profiles: {len(investors)}\n")


def main():
    parser = argparse.ArgumentParser(description="Investor Profiles & Portfolio Scraper Pipeline")
    parser.add_argument("--investor", type=str, help="View profile card for specific investor ID (e.g. jensen-huang, de-shaw, warren-buffett)")
    parser.add_argument("--sync", type=str, help="Scrape and sync specific investor ID from SEC and Wikipedia")
    parser.add_argument("--sync-all", action="store_true", help="Synchronize all pre-configured investors in registry")
    parser.add_argument("--list", action="store_true", help="List all investors currently stored in database")
    parser.add_argument("--custom", type=str, help="Scrape custom individual by name (e.g. 'Sundar Pichai')")
    parser.add_argument("--org", type=str, default="Corporate", help="Organization name for custom investor")
    parser.add_argument("--symbol", type=str, default=None, help="Stock symbol for custom investor")
    args = parser.parse_args()

    scraper = InvestorScraper()

    if args.list:
        list_all_saved_investors()
        return

    if args.sync_all:
        scraper.sync_all_registry()
        list_all_saved_investors()
        return

    if args.sync:
        slug = args.sync.lower().strip()
        entry = next((e for e in INVESTOR_REGISTRY if e["investor_id"] == slug), None)
        if entry:
            scraper.sync_investor(entry)
        else:
            scraper.scrape_custom_investor(slug.replace("-", " ").title(), "Custom Organization")
        print_investor_card(slug)
        return

    if args.custom:
        res = scraper.scrape_custom_investor(
            name=args.custom,
            organization=args.org,
            symbol=args.symbol,
            investor_type="INDIVIDUAL",
        )
        print_investor_card(res["investor_id"])
        return

    if args.investor:
        print_investor_card(args.investor.lower().strip())
        return

    # Default demo: Ensure top 3 key investors (Jensen Huang, D. E. Shaw, Warren Buffett) are synced and display them!
    print("\n[+] Running Default Demonstration: Checking / syncing key sample investors...")
    demo_ids = ["jensen-huang", "de-shaw", "warren-buffett"]
    with db.get_db() as conn:
        for did in demo_ids:
            p = db.get_investor_profile(conn, did)
            if not p:
                entry = next((e for e in INVESTOR_REGISTRY if e["investor_id"] == did), None)
                if entry:
                    scraper.sync_investor(entry, conn=conn)

    # Display profile cards for the 3 demo investors
    for did in demo_ids:
        print_investor_card(did)

    list_all_saved_investors()


if __name__ == "__main__":
    main()
