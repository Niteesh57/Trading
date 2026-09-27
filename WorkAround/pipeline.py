"""
End-to-End Orchestrator Pipeline:
1. Ingest Stock Universe (~31,000+ US symbols)
2. Scrape & Rebalance Index Constituents (S&P 500, Nasdaq-100, Dow Jones, MidCap 400, SmallCap 600)
3. Detect & Log Index Adjustments (Additions/Removals)
4. Enrich Profiles with Finnhub (Logos, Market Cap, Tiers, Quotes)
"""
import sys
import time
import logging
from typing import Dict, List, Optional, Any
from tqdm import tqdm

from WorkAround.config import DATABASE_PATH, INDEX_DEFINITIONS
import WorkAround.database
from WorkAround.scrapers import IndexScraper
from WorkAround.finnhub_client import FinnhubService

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)


class StockPipeline:
    def __init__(self, db_path=DATABASE_PATH):
        self.db_path = db_path
        self.finnhub = FinnhubService()
        self.scraper = IndexScraper()

    def step_init_database(self) -> None:
        """Initialize database tables, views, and seed static definitions."""
        logger.info("Initializing database schema...")
        database.init_db(self.db_path)
        logger.info("Database schema initialized successfully.")

    def step_sync_universe(self) -> int:
        """
        Fetch and ingest the entire US stock universe (~31,000+ symbols) into SQLite.
        """
        logger.info("Starting US Stock Universe sync from Finnhub...")
        universe = self.finnhub.fetch_us_universe()
        with database.get_db(self.db_path) as conn:
            inserted_count = database.bulk_upsert_stocks(conn, universe)
        logger.info(f"Successfully upserted {inserted_count} US stock symbols into database.")
        return inserted_count

    def step_sync_indices(self, index_ids: Optional[List[str]] = None) -> Dict[str, Any]:
        """
        Scrape current constituents for major indices and reconcile against database.
        Automatically detects additions and removals, updating index_constituents and logging
        adjustments to index_changes_log.
        """
        target_indices = index_ids or [idx["index_id"] for idx in INDEX_DEFINITIONS]
        rebalance_results = {}

        logger.info(f"Syncing index constituents for: {', '.join(target_indices)}...")
        for idx_id in target_indices:
            try:
                scraped = self.scraper.scrape_by_index_id(idx_id)
                with database.get_db(self.db_path) as conn:
                    result = database.reconcile_index_constituents(conn, idx_id, scraped)
                rebalance_results[idx_id] = result
                logger.info(
                    f"[{idx_id}] Scraped: {result['total_scraped']} | "
                    f"Retained: {result['retained']} | "
                    f"Added: {len(result['added'])} | "
                    f"Removed: {len(result['removed'])}"
                )
                if result["added"]:
                    logger.info(f"[{idx_id}] Added: {result['added'][:5]}... ({len(result['added'])} total)")
                if result["removed"]:
                    logger.info(f"[{idx_id}] Removed: {result['removed'][:5]}... ({len(result['removed'])} total)")
            except Exception as e:
                logger.error(f"Failed to sync index {idx_id}: {e}")
                rebalance_results[idx_id] = {"error": str(e)}

        return rebalance_results

    def step_enrich_profiles(
        self,
        symbols: Optional[List[str]] = None,
        limit: Optional[int] = None,
        only_indices: bool = False,
        force_refresh: bool = False,
    ) -> int:
        """
        Enrich company profiles with Finnhub data (logo URLs, market cap, tier, price, quote).
        - If symbols is provided: enriches those specific symbols.
        - If only_indices is True: enriches active constituents of benchmark indices.
        - Supports limit to cap the number of API calls.
        - Saves to DB after each record so progress is immediately saved and resumable.
        """
        with database.get_db(self.db_path) as conn:
            cursor = conn.cursor()

            if symbols:
                target_symbols = [s.strip().upper() for s in symbols]
            elif only_indices:
                cursor.execute("""
                    SELECT DISTINCT c.symbol, c.sector, c.sub_industry, s.name
                    FROM index_constituents c
                    JOIN stocks s ON c.symbol = s.symbol
                    LEFT JOIN company_profiles p ON c.symbol = p.symbol
                    WHERE c.is_active = 1
                      AND (? OR p.last_profile_sync IS NULL)
                    ORDER BY 
                        CASE c.index_id 
                            WHEN 'DJIA' THEN 1 
                            WHEN 'NASDAQ100' THEN 2 
                            WHEN 'SP500' THEN 3 
                            WHEN 'SP400' THEN 4 
                            WHEN 'SP600' THEN 5 
                            ELSE 6 
                        END
                """, (force_refresh,))
                rows = cursor.fetchall()
                target_data = {r["symbol"]: dict(r) for r in rows}
                target_symbols = list(target_data.keys())
            else:
                cursor.execute("""
                    SELECT s.symbol, s.name
                    FROM stocks s
                    LEFT JOIN company_profiles p ON s.symbol = p.symbol
                    WHERE (? OR p.last_profile_sync IS NULL)
                    ORDER BY s.is_active DESC, s.symbol ASC
                """, (force_refresh,))
                rows = cursor.fetchall()
                target_data = {r["symbol"]: dict(r) for r in rows}
                target_symbols = list(target_data.keys())

        if limit:
            target_symbols = target_symbols[:limit]

        total = len(target_symbols)
        logger.info(f"Enriching profiles for {total} stocks via Finnhub API...")
        if total == 0:
            logger.info("All target stocks are already enriched!")
            return 0

        enriched_count = 0
        pbar = tqdm(target_symbols, desc="Finnhub Profiles", unit="stock")
        for sym in pbar:
            pbar.set_postfix_str(sym)
            try:
                # Get any existing metadata from DB
                meta = {}
                with database.get_db(self.db_path) as conn:
                    r = conn.execute(
                        "SELECT sector, sub_industry, date_added FROM index_constituents WHERE symbol = ? AND is_active = 1 LIMIT 1",
                        (sym,),
                    ).fetchone()
                    if r:
                        meta = dict(r)

                profile_data = self.finnhub.enrich_symbol(sym, existing_meta=meta, include_quote=True)

                # Persist to database immediately
                with database.get_db(self.db_path) as conn:
                    database.upsert_company_profile(conn, profile_data)

                enriched_count += 1
            except Exception as e:
                logger.warning(f"Error enriching {sym}: {e}")

        logger.info(f"Finished enriching {enriched_count}/{total} company profiles.")
        return enriched_count

    def print_status_dashboard(self) -> None:
        """Display an operational dashboard of the database state."""
        with database.get_db(self.db_path) as conn:
            cursor = conn.cursor()

            # Stock Counts
            cursor.execute("SELECT COUNT(*), COUNT(DISTINCT exchange_mic), COUNT(CASE WHEN is_active=1 THEN 1 END) FROM stocks")
            total_stocks, total_exchanges, active_stocks = cursor.fetchone()

            # Profile Counts
            cursor.execute("SELECT COUNT(*), COUNT(logo_url), COUNT(market_capitalization) FROM company_profiles")
            total_profiles, profiles_with_logo, profiles_with_mcap = cursor.fetchone()

            # Indices Overview
            cursor.execute("SELECT * FROM v_indices_overview")
            indices_rows = cursor.fetchall()

            # Market Cap Tier Summary
            cursor.execute("SELECT * FROM v_market_cap_summary")
            tier_rows = cursor.fetchall()

            # Recent Adjustments
            cursor.execute("""
                SELECT index_id, symbol, company_name, action, effective_date, notes, detected_at
                FROM index_changes_log
                ORDER BY detected_at DESC, change_id DESC
                LIMIT 10
            """)
            adjustments = cursor.fetchall()

        print("\n" + "=" * 80)
        print("                US EQUITIES & INDICES DATABASE DASHBOARD")
        print("=" * 80)
        print(f"Database File: {self.db_path}")
        print(f"Total Stock Universe: {total_stocks:,} symbols across {total_exchanges} exchanges (Active: {active_stocks:,})")
        print(f"Enriched Profiles:    {total_profiles:,} (With CDN Logo: {profiles_with_logo:,} | With Market Cap: {profiles_with_mcap:,})")
        print("-" * 80)

        print("\n[BENCHMARK INDICES OVERVIEW]")
        print(f"{'Index ID':<10} {'Ticker':<8} {'Active':<8} {'Removed':<8} {'Logged Changes':<15} {'Benchmark Name':<28}")
        print("-" * 80)
        for r in indices_rows:
            print(f"{r['index_id']:<10} {r['symbol']:<8} {r['active_constituents']:<8} {r['removed_constituents']:<8} {r['total_logged_adjustments']:<15} {r['name']:<28}")

        print("\n[MARKET CAP TIERS BREAKDOWN]")
        print(f"{'Tier Code':<10} {'Tier Name':<12} {'Stocks':<8} {'Total Cap ($T)':<16} {'Avg Cap ($B)':<14} {'Range':<20}")
        print("-" * 80)
        for r in tier_rows:
            min_c = f"${r['min_cap_usd']/1e9:,.1f}B" if r['min_cap_usd'] else "$0"
            max_c = f"${r['max_cap_usd']/1e9:,.1f}B" if r['max_cap_usd'] else "Unlimited"
            range_str = f"{min_c} - {max_c}"
            print(f"{r['tier_code']:<10} {r['tier_name']:<12} {r['stock_count']:<8} {r['total_market_cap_trillions_usd']:<16} {r['avg_market_cap_billions_usd']:<14} {range_str:<20}")

        if adjustments:
            print("\n[RECENT INDEX REBALANCING ADJUSTMENTS & AUDIT LOG]")
            print(f"{'Index':<10} {'Action':<10} {'Symbol':<8} {'Effective Date':<15} {'Detected At':<20}")
            print("-" * 80)
            for a in adjustments:
                print(f"{a['index_id']:<10} {a['action']:<10} {a['symbol']:<8} {str(a['effective_date']):<15} {str(a['detected_at']):<20}")

        print("=" * 80 + "\n")
