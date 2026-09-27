"""
Interactive CLI for US Stock Universe, Indices & Profiles Pipeline
"""
import argparse
import sys
from WorkAround.pipeline import StockPipeline
import WorkAround.database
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

        cursor.execute("""
            SELECT i.index_id, i.name AS index_name, c.date_added, c.date_removed, c.is_active, c.weight
            FROM index_constituents c
            JOIN indices i ON c.index_id = i.index_id
            WHERE c.symbol = ?
            ORDER BY c.is_active DESC, i.name ASC
        """, (sym,))
        index_memberships = cursor.fetchall()

    row = dict(stock_row)
    mcap = row.get("market_capitalization")
    mcap_str = f"${mcap/1e9:,.2f} Billion (${mcap/1e12:,.3f} Trillion)" if mcap and mcap >= 1e9 else (f"${mcap/1e6:,.2f} Million" if mcap else "N/A")
    price = row.get("current_price")
    chg = row.get("price_change")
    chg_pct = row.get("price_change_pct")
    price_str = f"${price:,.2f} ({chg:+.2f} / {chg_pct:+.2f}%)" if price is not None else "N/A"

    print("\n" + "=" * 65)
    print(f"  STOCK PROFILE: {row['symbol']} - {row['name']}")
    print("=" * 65)
    print(f"  Asset Type:          {row.get('asset_type') or 'N/A'}")
    print(f"  Exchange:            {row.get('exchange_name')} ({row.get('exchange_mic')})")
    print(f"  Current Price:       {price_str}")
    print(f"  Market Capitalization: {mcap_str}")
    print(f"  Market Cap Category: {row.get('market_cap_tier') or 'Unclassified'}")
    print(f"  Industry / Sector:   {row.get('industry') or 'N/A'} / {row.get('sector') or 'N/A'}")
    print(f"  Sub-Industry:        {row.get('sub_industry') or 'N/A'}")
    print(f"  Company Logo CDN:    {row.get('logo_url') or 'N/A'}")
    print(f"  Website URL:         {row.get('weburl') or 'N/A'}")
    print(f"  Headquarters:        {row.get('headquarters') or 'N/A'}")
    print(f"  IPO Date:            {row.get('ipo_date') or 'N/A'}")
    print("-" * 65)
    print("  INDEX MEMBERSHIPS:")
    if index_memberships:
        for idx in index_memberships:
            status = "ACTIVE" if idx["is_active"] else f"REMOVED ({idx['date_removed']})"
            date_info = f"Added: {idx['date_added'] or 'Historical'}"
            print(f"   * [{idx['index_id']}] {idx['index_name']} -> {status} ({date_info})")
    else:
        print("   (None or not part of tracked benchmark indices)")
    print("=" * 65 + "\n")


def execute_custom_query(pipe: StockPipeline, query: str) -> None:
    """Execute arbitrary SQL query and format with tabulate."""
    with database.get_db(pipe.db_path) as conn:
        cursor = conn.cursor()
        try:
            cursor.execute(query)
            rows = cursor.fetchall()
            if not rows:
                print("Query returned 0 rows.")
                return
            headers = rows[0].keys()
            data = [[r[k] for k in headers] for r in rows[:100]]
            print(tabulate(data, headers=headers, tablefmt="github"))
            if len(rows) > 100:
                print(f"\n(Showing first 100 of {len(rows)} rows)")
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

    args = parser.parse_args()
    pipe = StockPipeline()

    if len(sys.argv) == 1:
        parser.print_help()
        sys.exit(0)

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

    if args.status or args.all:
        pipe.print_status_dashboard()


if __name__ == "__main__":
    main()
