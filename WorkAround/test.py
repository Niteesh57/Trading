"""
Tier-Ordered Stock Profile Enrichment Pipeline
Scrapes in strict sequential order:
  Step 1: Mega-Cap  (DJIA & top Mega tech)
  Step 2: Large-Cap (S&P 500 & Nasdaq-100)
  Step 3: Mid-Cap   (S&P MidCap 400)
  Step 4: Small-Cap (S&P SmallCap 600)
  Step 5: Micro-Cap (Major exchange equities: NASDAQ / NYSE / AMEX)
  Step 6: Nano-Cap  (OTC Markets & sub-penny equities)

Rules:
  - Captures ALL tiers: Mega, Large, Mid, Small, Micro, and Nano.
  - If a company profile does NOT exist on Finnhub (empty/no data/no market cap),
    it is NOT added to the database.
  - Maintains 1-second latency between API calls to avoid rate limits.
"""
import sys
import time
import argparse
from datetime import datetime
import finnhub

from WorkAround.config import FINNHUB_API_KEY, DATABASE_PATH
import WorkAround.database


def get_tiered_queue(conn, filter_tier: str = None):
    """
    Builds the enrichment queue strictly ordered by market cap tiers:
      1. Mega-Cap   (DJIA & top Nasdaq-100)
      2. Large-Cap  (S&P 500)
      3. Mid-Cap    (S&P MidCap 400)
      4. Small-Cap  (S&P SmallCap 600)
      5. Micro-Cap  (NASDAQ / NYSE / AMEX common stocks & ADRs)
      6. Nano-Cap   (OTC Markets & other micro-float stocks)

    Only selects stocks that do NOT yet have an enriched profile in company_profiles.
    """
    cursor = conn.cursor()
    query = """
        SELECT s.symbol, s.name, s.exchange_mic, s.asset_type,
               CASE 
                   WHEN c.index_id = 'DJIA' THEN 1
                   WHEN c.index_id = 'NASDAQ100' THEN 2
                   WHEN c.index_id = 'SP500' THEN 3
                   WHEN c.index_id = 'SP400' THEN 4
                   WHEN c.index_id = 'SP600' THEN 5
                   WHEN s.exchange_mic IN ('XNAS', 'XNYS', 'XASE') THEN 6
                   ELSE 7
               END AS queue_priority,
               CASE 
                   WHEN c.index_id = 'DJIA' THEN 'MEGA (DJIA 30)'
                   WHEN c.index_id = 'NASDAQ100' THEN 'MEGA/LARGE (Nasdaq-100)'
                   WHEN c.index_id = 'SP500' THEN 'LARGE (S&P 500)'
                   WHEN c.index_id = 'SP400' THEN 'MID (S&P 400 MidCap)'
                   WHEN c.index_id = 'SP600' THEN 'SMALL (S&P 600 SmallCap)'
                   WHEN s.exchange_mic IN ('XNAS', 'XNYS', 'XASE') THEN 'MICRO (Exchange Equities)'
                   ELSE 'NANO (OTC / Penny Equities)'
               END AS stage_name,
               c.sector, c.sub_industry
        FROM stocks s
        LEFT JOIN company_profiles p ON s.symbol = p.symbol
        LEFT JOIN index_constituents c ON s.symbol = c.symbol AND c.is_active = 1
        WHERE p.symbol IS NULL
          AND s.symbol NOT LIKE '%.WS'
          AND s.symbol NOT LIKE '%.RT'
          AND s.asset_type IN ('Common Stock', 'ADR', 'REIT', 'Unit', 'MLP', 'NY Reg Shrs', 'Foreign Sh.', 'Receipt')
        GROUP BY s.symbol
        ORDER BY queue_priority ASC, s.symbol ASC;
    """
    cursor.execute(query)
    rows = cursor.fetchall()
    
    if filter_tier:
        target = filter_tier.upper()
        return [r for r in rows if target in r["stage_name"].upper()]
    return rows


def fetch_from_finnhub(finnhub_client: finnhub.Client, symbol: str, stock_name: str, meta: dict) -> dict:
    """Fetch profile2 and quote from Finnhub API with retry and rate-limit handling."""
    profile = {}
    quote = {}

    for attempt in range(3):
        try:
            profile = finnhub_client.company_profile2(symbol=symbol) or {}
            break
        except finnhub.exceptions.FinnhubAPIException as e:
            if "429" in str(e) or getattr(e, "status_code", 0) == 429:
                wait_sec = 15 * (attempt + 1)
                print(f"\n[!] Rate limited (429) on {symbol}. Pausing {wait_sec}s for window reset...")
                time.sleep(wait_sec)
            else:
                break
        except Exception:
            break

    mcap = profile.get("marketCapitalization")
    # If no valid profile or market cap on Finnhub, return empty (so nothing added to DB)
    if not profile or not mcap or mcap <= 0:
        return {}

    # Fetch live quote for price and price change
    try:
        quote = finnhub_client.quote(symbol) or {}
    except Exception:
        pass

    return {
        "symbol": symbol,
        "name": profile.get("name") or stock_name or symbol,
        "market_capitalization": mcap,
        "shares_outstanding": profile.get("shareOutstanding"),
        "floating_shares": profile.get("floatingShare"),
        "logo_url": profile.get("logo"),
        "industry": profile.get("finnhubIndustry"),
        "sector": meta.get("sector"),
        "sub_industry": meta.get("sub_industry"),
        "headquarters": None,
        "cik": None,
        "ipo_date": profile.get("ipo"),
        "weburl": profile.get("weburl"),
        "phone": profile.get("phone"),
        "exchange": profile.get("exchange") or meta.get("exchange_mic"),
        "country": profile.get("country", "US"),
        "currency": profile.get("currency", "USD"),
        "current_price": quote.get("c"),
        "price_change": quote.get("d"),
        "price_change_pct": quote.get("dp"),
    }


def run_pipeline(delay: float = 1.0, limit: int = None, filter_tier: str = None, single_symbol: str = None):
    """Main runner that processes stocks in strict tier order."""
    database.init_db()
    finnhub_client = finnhub.Client(api_key=FINNHUB_API_KEY)

    # Single stock mode
    if single_symbol:
        sym = single_symbol.strip().upper()
        print(f"\n[*] Querying single stock '{sym}' from Finnhub API...")
        with database.get_db() as conn:
            r = conn.execute("SELECT name, exchange_mic FROM stocks WHERE symbol = ?", (sym,)).fetchone()
            stock_name = r["name"] if r else sym
            meta = {"exchange_mic": r["exchange_mic"] if r else "UNKNOWN"}

        enriched = fetch_from_finnhub(finnhub_client, sym, stock_name, meta)
        if not enriched:
            print(f"[-] No company profile exists on Finnhub for {sym}. NOT added to DB.")
            return

        with database.get_db() as conn:
            database.upsert_company_profile(conn, enriched)
        
        mcap_val = enriched["market_capitalization"]
        mcap_usd = mcap_val * 1e6 if mcap_val < 1e9 else mcap_val
        tier = database.compute_market_cap_tier(mcap_usd)
        print(f"[+] Saved {sym} to company_profiles:")
        print(f"    Name:       {enriched['name']}")
        print(f"    Tier:       {tier}")
        print(f"    Market Cap: ${mcap_usd/1e9:,.2f}B (${mcap_val:,.2f}M)")
        print(f"    Logo CDN:   {enriched['logo_url']}")
        print(f"    Price:      ${enriched['current_price']}")
        return

    # Count database statistics
    with database.get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT COUNT(*) FROM stocks")
        total_stocks = cursor.fetchone()[0]

        cursor.execute("SELECT COUNT(*) FROM company_profiles WHERE market_capitalization > 0")
        already_saved = cursor.fetchone()[0]

        unenriched_rows = get_tiered_queue(conn, filter_tier=filter_tier)

    queue = [dict(r) for r in unenriched_rows]
    if limit:
        queue = queue[:limit]

    total_in_queue = len(queue)

    print("\n" + "=" * 80)
    print("      SEQUENTIAL STOCK ENRICHMENT: MEGA -> LARGE -> MID -> SMALL -> MICRO -> NANO")
    print("=" * 80)
    print(f"Total Universe:        {total_stocks:,} stocks")
    print(f"Already in Database:   {already_saved:,} company profiles")
    print(f"Queued for Scraping:   {total_in_queue:,} stocks (Delay: {delay}s per stock)")
    print("Scrape Order:          1. Mega -> 2. Large -> 3. Mid -> 4. Small -> 5. Micro -> 6. Nano")
    print("Rule:                  No company profile added to DB if missing on Finnhub.")
    print("=" * 80 + "\n")

    if total_in_queue == 0:
        print("[+] All stocks in the selected queue are already enriched!")
        return

    current_stage = None
    saved_count = 0
    skipped_count = 0
    start_time = time.time()

    try:
        for idx, item in enumerate(queue, 1):
            sym = item["symbol"]
            name = item["name"]
            stage = item.get("stage_name")
            meta = {
                "sector": item.get("sector"),
                "sub_industry": item.get("sub_industry"),
                "exchange_mic": item.get("exchange_mic"),
            }

            # Announce stage transitions (Mega -> Large -> Mid -> Small -> Micro -> Nano)
            if stage != current_stage:
                current_stage = stage
                print(f"\n>>> [NOW SCRAPING STAGE: {current_stage}] <<<\n")

            t0 = time.time()
            data = fetch_from_finnhub(finnhub_client, sym, name, meta)

            if not data:
                # No company profile on Finnhub -> Do NOT add to DB
                print(f"[-] SKIP {sym:<7} | {name[:24]:<24} | No profile on Finnhub -> Not added to DB")
                skipped_count += 1
            else:
                # Valid company profile on Finnhub -> Save to DB (Mega, Large, Mid, Small, Micro, or Nano)
                with database.get_db() as conn:
                    database.upsert_company_profile(conn, data)

                saved_count += 1
                mcap_val = data["market_capitalization"]
                mcap_usd = mcap_val * 1e6 if mcap_val < 1e9 else mcap_val
                tier = database.compute_market_cap_tier(mcap_usd) or "NANO"

                if mcap_usd >= 1e12:
                    cap_disp = f"${mcap_usd/1e12:,.2f}T"
                elif mcap_usd >= 1e9:
                    cap_disp = f"${mcap_usd/1e9:,.2f}B"
                elif mcap_usd >= 1e6:
                    cap_disp = f"${mcap_usd/1e6:,.1f}M"
                else:
                    cap_disp = f"${mcap_usd:,.0f}"

                price = data.get("current_price")
                price_disp = f"${price:,.2f}" if price is not None else "N/A"
                logo_disp = data.get("logo_url") or "No logo"

                print(
                    f"[+] SAVED [{already_saved + saved_count:>5}] "
                    f"{sym:<7} | {name[:24]:<24} | Cap: {cap_disp:<10} ({tier:<5}) | Price: {price_disp:<8} | Logo: {logo_disp[:40]}"
                )

            elapsed = time.time() - t0
            sleep_needed = max(0.0, delay - elapsed)
            if sleep_needed > 0:
                time.sleep(sleep_needed)

    except KeyboardInterrupt:
        print(f"\n[!] Paused by user (Ctrl+C). Successfully saved {saved_count} profiles in this session.")
        print("[!] All records are safely preserved in SQLite (trading.db).\n")
        return

    total_time = time.time() - start_time
    print(f"\n[+] Finished run in {total_time:.1f}s. Saved: {saved_count} | Skipped (No Finnhub profile): {skipped_count}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Sequential Stock Profile Enrichment by Market Cap Tier")
    parser.add_argument("--delay", type=float, default=1.0, help="Delay in seconds between API calls (default: 1.0s)")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of stocks to process")
    parser.add_argument("--tier", type=str, default=None, help="Filter by tier: mega, large, mid, small, micro, nano")
    parser.add_argument("--symbol", type=str, default=None, help="Enrich a single stock symbol and exit")
    args = parser.parse_args()

    run_pipeline(delay=args.delay, limit=args.limit, filter_tier=args.tier, single_symbol=args.symbol)