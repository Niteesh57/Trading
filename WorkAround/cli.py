"""
Interactive CLI for US Stock Universe, Indices & Profiles Pipeline
"""
import argparse
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

try:
    from WorkAround.pipeline import StockPipeline
    import WorkAround.database as database
    from WorkAround.investor_scraper import InvestorScraper, INVESTOR_REGISTRY
    from WorkAround.test_investors import print_investor_card, list_all_saved_investors
except ImportError:
    from pipeline import StockPipeline
    import database
    from investor_scraper import InvestorScraper, INVESTOR_REGISTRY
    from test_investors import print_investor_card, list_all_saved_investors

from tabulate import tabulate


def inspect_symbol(pipe: StockPipeline, symbol: str) -> None:
    """Inspect detailed profile and index memberships for a given stock symbol."""
    sym = symbol.strip().upper()
    with database.get_db(pipe.db_path) as conn:
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.symbol, s.name, s.asset_type, s.exchange_mic, e.name AS exchange_name,
                   p.market_capitalization, p.market_cap_tier, p.logo_url, p.industry,
                   p.sector, p.sub_industry, p.headquarters, p.current_price, p.price_change,
                   p.price_change_pct, p.weburl, p.phone, p.ipo_date, p.shares_outstanding
            FROM stocks s
            LEFT JOIN exchanges e ON s.exchange_mic = e.mic
            LEFT JOIN company_profiles p ON s.symbol = p.symbol
            WHERE s.symbol = ?
        """, (sym,))
        stock_row = cursor.fetchone()

        if not stock_row:
            print(f"[-] Symbol '{sym}' not found in database. You may need to run --universe or --enrich.")
            return

        print(f"\n{'='*70}")
        print(f"  STOCK PROFILE: {stock_row['symbol']} - {stock_row['name']}")
        print(f"{'='*70}")
        print(f"  Exchange:       {stock_row['exchange_name']} ({stock_row['exchange_mic']})")
        print(f"  Asset Type:     {stock_row['asset_type']}")
        print(f"  Current Price:  ${stock_row['current_price'] or 'N/A'}")
        print(f"  Market Cap:     ${stock_row['market_capitalization']:,.2f} USD" if stock_row['market_capitalization'] else "  Market Cap:     N/A")
        print(f"  Cap Tier:       {stock_row['market_cap_tier'] or 'UNASSIGNED'}")
        print(f"  Sector:         {stock_row['sector'] or 'N/A'}")
        print(f"  Industry:       {stock_row['industry'] or 'N/A'}")
        print(f"  Sub-Industry:   {stock_row['sub_industry'] or 'N/A'}")
        print(f"  HQ Location:    {stock_row['headquarters'] or 'N/A'}")
        print(f"  IPO Date:       {stock_row['ipo_date'] or 'N/A'}")
        print(f"  Website:        {stock_row['weburl'] or 'N/A'}")

        # Check index memberships
        cursor.execute("""
            SELECT i.name, c.date_added, c.is_active
            FROM index_constituents c
            JOIN indices i ON c.index_id = i.index_id
            WHERE c.symbol = ?
        """, (sym,))
        indices = cursor.fetchall()
        print(f"\n  INDEX MEMBERSHIPS ({len(indices)}):")
        for idx in indices:
            status = "Active" if idx["is_active"] == 1 else "Former"
            print(f"   • {idx['name']} (Status: {status}, Added: {idx['date_added'] or 'N/A'})")
        print(f"{'='*70}\n")


def execute_custom_query(pipe: StockPipeline, query: str) -> None:
    """Run an arbitrary SQL query on the trading database and print results in table form."""
    with database.get_db(pipe.db_path) as conn:
        cursor = conn.cursor()
        try:
            cursor.execute(query)
            rows = cursor.fetchall()
            if not rows:
                print("Query returned 0 rows.")
                return
            headers = [d[0] for d in cursor.description]
            table_data = [[row[h] for h in headers] for row in rows]
            print("\n" + tabulate(table_data, headers=headers, tablefmt="github") + "\n")
        except Exception as e:
            print(f"SQL Error: {e}")


def main():
    parser = argparse.ArgumentParser(description="US Stock Universe & Benchmark Indices Pipeline")
    parser.add_argument("--init", action="store_true", help="Initialize SQLite database schema and lookup tables")
    parser.add_argument("--universe", action="store_true", help="Fetch and ingest entire US stock universe (~31,000+ symbols)")
    parser.add_argument("--indices", action="store_true", help="Scrape and sync major indices (S&P 500, Nasdaq 100, Dow Jones, MidCap 400, SmallCap 600)")
    parser.add_argument("--enrich", action="store_true", help="Enrich company profiles via Finnhub API (logos, market cap, tier, prices)")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of profiles to enrich (useful for rate control)")
    parser.add_argument("--symbols", type=str, default=None, help="Comma-separated symbols to enrich, e.g. 'AAPL,MSFT,NVDA'")
    parser.add_argument("--indices-only", action="store_true", help="Enrich only active constituents of tracked benchmark indices")
    parser.add_argument("--force-refresh", action="store_true", help="Force re-enrichment of already synced profiles")
    parser.add_argument("--status", action="store_true", help="Show operational database dashboard and summary tables")
    parser.add_argument("--inspect", type=str, default=None, help="Inspect detailed profile and index status for a single ticker")
    parser.add_argument("--query", type=str, default=None, help="Execute custom SQL query against trading.db")
    parser.add_argument("--all", action="store_true", help="Execute complete pipeline (init + universe + indices + enrich top 100)")
    
    # Investor Profile & 13F Arguments
    parser.add_argument("--investors", action="store_true", help="List all saved individual and institutional investor profiles")
    parser.add_argument("--investor", type=str, default=None, help="Inspect profile, holdings, and SEC activity for investor (e.g. jensen-huang, de-shaw)")
    parser.add_argument("--sync-investor", type=str, default=None, help="Scrape/refresh specific investor from SEC and Wikipedia")
    parser.add_argument("--sync-all-investors", action="store_true", help="Batch scrape all registered individual leaders and institutional managers")

    # Stock.json + Yahoo Finance sync
    parser.add_argument("--sync-json", action="store_true", help="Synchronize and update stocks from stock.json using Yahoo Finance fundamental data")

    args = parser.parse_args()
    pipe = StockPipeline()

    if len(sys.argv) == 1:
        parser.print_help()
        sys.exit(0)

    if args.sync_json:
        from WorkAround.sync_stocks_from_json import sync_stocks
        symbols_list = [s.strip().upper() for s in args.symbols.split(",")] if args.symbols else None
        sync_stocks(
            limit=args.limit,
            specific_symbols=symbols_list,
        )

    if args.init or args.all:
        pipe.step_init_database()

    if args.universe or args.all:
        pipe.step_sync_universe()

    if args.indices or args.all:
        pipe.step_sync_indices()

    if args.enrich or args.all:
        symbols_list = [s.strip().upper() for s in args.symbols.split(",")] if args.symbols else None
        limit = args.limit if args.limit is not None else (100 if args.all else None)
        pipe.step_enrich_profiles(
            symbols=symbols_list,
            limit=limit,
            only_indices=args.indices_only or args.all,
            force_refresh=args.force_refresh,
        )

    if args.inspect:
        inspect_symbol(pipe, args.inspect)

    if args.query:
        execute_custom_query(pipe, args.query)

    if args.investors:
        list_all_saved_investors()

    if args.investor:
        print_investor_card(args.investor.lower().strip())

    if args.sync_investor:
        scraper = InvestorScraper()
        slug = args.sync_investor.lower().strip()
        entry = next((e for e in INVESTOR_REGISTRY if e["investor_id"] == slug), None)
        if entry:
            scraper.sync_investor(entry)
        else:
            scraper.scrape_custom_investor(slug.replace("-", " ").title(), "Custom Organization")
        print_investor_card(slug)

    if args.sync_all_investors:
        scraper = InvestorScraper()
        scraper.sync_all_registry()
        list_all_saved_investors()

    if args.status or args.all:
        pipe.print_status_dashboard()


if __name__ == "__main__":
    main()
