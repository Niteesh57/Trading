"""
==============================================================================
Supabase Migration Engine: SQLite (WorkAround/trading.db) -> Supabase
==============================================================================
Migrates all core equities, market cap tiers, indices, constituents,
company profiles, and investor portfolios directly into Supabase via PostgREST.

Usage:
  python backend/migrate_to_supabase.py                   # Full migration
  python backend/migrate_to_supabase.py --verify          # Verify counts in Supabase
  python backend/migrate_to_supabase.py --table stocks    # Migrate a single table
  python backend/migrate_to_supabase.py --batch-size 250  # Custom batch size
==============================================================================
"""

import os
import sys
import math
import time
import sqlite3
import argparse
from pathlib import Path
from typing import List, Dict, Any, Optional

try:
    from supabase import create_client, Client
except ImportError:
    print("Error: 'supabase' package is not installed.")
    print("Please run: pip install supabase")
    sys.exit(1)

# Ensure backend directory is in python path
BACKEND_DIR = Path(__file__).resolve().parent
ROOT_DIR = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Load .env
from dotenv import load_dotenv
if (BACKEND_DIR / ".env").exists():
    load_dotenv(BACKEND_DIR / ".env")
elif (ROOT_DIR / ".env").exists():
    load_dotenv(ROOT_DIR / ".env")
else:
    load_dotenv()

SUPABASE_URL = os.getenv("SUPABASE_URL", "https://pcbtqkftqbgtnelginzo.supabase.co")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "sb_publishable_3UUKzsZcRri3bktxbnOpGQ_MqJvyIWO")

SQLITE_DB_PATH = ROOT_DIR / "WorkAround" / "trading.db"

TABLE_ORDER = [
    "exchanges",
    "market_cap_tiers",
    "stocks",
    "indices",
    "company_profiles",
    "index_constituents",
    "index_changes_log",
    "investor_profiles",
    "investor_holdings",
    "investor_activity",
    "index_analytics_cache",
    "users",
    "user_watchlists",
    "user_portfolios",
    "user_portfolio_positions",
    "user_indicator_presets",
    "user_audit_logs"
]


def get_supabase_client() -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise ValueError("SUPABASE_URL and SUPABASE_KEY must be set in .env")
    return create_client(SUPABASE_URL, SUPABASE_KEY)


def sanitize_value(val: Any) -> Any:
    """Normalize SQLite values for PostgreSQL JSON compatibility."""
    if val is None:
        return None
    if isinstance(val, float):
        if math.isnan(val) or math.isinf(val):
            return None
        return val
    return val


def clean_row(row_dict: Dict[str, Any], table_name: str) -> Dict[str, Any]:
    """Sanitize and clean individual record dictionary before Supabase upsert."""
    cleaned = {}
    for k, v in row_dict.items():
        val = sanitize_value(v)
        
        # Ensure booleans / bit fields are represented cleanly
        if k in ("is_active",) and val is not None:
            val = 1 if val in (1, True, "1", "true") else 0
            
        cleaned[k] = val

    # For auto-increment tables without explicit ID in source, let DB handle it
    if table_name in ("index_constituents", "index_changes_log", "investor_holdings", "investor_activity"):
        # Keep id if valid integer
        pass

    return cleaned


def migrate_table(client: Client, sqlite_conn: sqlite3.Connection, table_name: str, batch_size: int = 500, limit: Optional[int] = None):
    print(f"\n[{table_name.upper()}] Starting migration from SQLite...")
    
    cur = sqlite_conn.cursor()
    # Check if table exists in SQLite
    cur.execute("SELECT name FROM sqlite_master WHERE type='table' AND name=?", (table_name,))
    if not cur.fetchone():
        print(f"  [-] Table '{table_name}' does not exist in SQLite source. Skipping.")
        return

    # Count rows in SQLite
    cur.execute(f"SELECT COUNT(*) FROM {table_name}")
    total_rows = cur.fetchone()[0]
    if limit:
        total_rows = min(total_rows, limit)
    print(f"  Source row count in SQLite: {total_rows:,}")

    if total_rows == 0:
        print("  Table is empty, skipping.")
        return

    # Query rows
    query = f"SELECT * FROM {table_name}"
    if limit:
        query += f" LIMIT {limit}"
    cur.execute(query)

    columns = [col[0] for col in cur.description]
    migrated_count = 0
    start_time = time.time()

    while True:
        rows = cur.fetchmany(batch_size)
        if not rows:
            break

        batch_records = []
        for r in rows:
            row_dict = dict(zip(columns, r))
            batch_records.append(clean_row(row_dict, table_name))

        try:
            # Upsert batch into Supabase
            res = client.table(table_name).upsert(batch_records).execute()
            migrated_count += len(batch_records)
            pct = (migrated_count / total_rows) * 100
            elapsed = time.time() - start_time
            speed = migrated_count / max(elapsed, 0.1)
            print(f"\r  Progress: {migrated_count:,}/{total_rows:,} ({pct:.1f}%) | Speed: {speed:.0f} rows/s", end="", flush=True)
        except Exception as e:
            err_str = str(e)
            if "PGRST205" in err_str or "Could not find the table" in err_str:
                print(f"\n\n[!] ERROR: Table 'public.{table_name}' does not exist in Supabase yet!")
                print("[!] Please execute 'backend/supabase_schema.sql' in the Supabase SQL Editor first:")
                print("    1. Go to: https://supabase.com/dashboard/project/pcbtqkftqbgtnelginzo/sql")
                print("    2. Copy & paste the contents of backend/supabase_schema.sql")
                print("    3. Click 'Run' to create all tables and views.\n")
                return
            else:
                print(f"\n  [!] Batch upsert error on {table_name}: {e}")
                # Retry individual records in the batch to avoid failing the whole batch
                for rec in batch_records:
                    try:
                        client.table(table_name).upsert(rec).execute()
                        migrated_count += 1
                    except Exception:
                        pass

    elapsed = time.time() - start_time
    print(f"\n  [OK] Successfully migrated {migrated_count:,} records into Supabase in {elapsed:.1f}s.")


def verify_supabase_counts(client: Client):
    print("\n=======================================================")
    print("Supabase Table Row Count Verification")
    print("=======================================================")
    for tbl in TABLE_ORDER:
        try:
            res = client.table(tbl).select("*", count="exact").limit(1).execute()
            count = res.count if hasattr(res, "count") and res.count is not None else len(res.data)
            print(f"  * {tbl.ljust(25)} : {count:,} rows")
        except Exception as e:
            print(f"  * {tbl.ljust(25)} : Not created / Error: {e}")
    print("=======================================================\n")


def main():
    parser = argparse.ArgumentParser(description="Migrate SQLite data to Supabase")
    parser.add_argument("--table", type=str, help="Migrate a specific table only")
    parser.add_argument("--batch-size", type=int, default=500, help="Batch size for upsert (default: 500)")
    parser.add_argument("--limit", type=int, default=None, help="Limit number of rows per table (for testing)")
    parser.add_argument("--verify", action="store_true", help="Verify current row counts in Supabase")
    args = parser.parse_args()

    print("=======================================================")
    print("  Supabase Database Migration Engine")
    print(f"  Target: {SUPABASE_URL}")
    print(f"  Source: {SQLITE_DB_PATH}")
    print("=======================================================")

    client = get_supabase_client()

    if args.verify:
        verify_supabase_counts(client)
        return

    if not SQLITE_DB_PATH.exists():
        print(f"Error: Source database '{SQLITE_DB_PATH}' not found!")
        sys.exit(1)

    sqlite_conn = sqlite3.connect(str(SQLITE_DB_PATH))
    tables = [args.table] if args.table else TABLE_ORDER

    for tbl in tables:
        if tbl not in TABLE_ORDER:
            print(f"Error: Unknown table '{tbl}'. Valid tables are: {TABLE_ORDER}")
            sys.exit(1)
        migrate_table(client, sqlite_conn, tbl, batch_size=args.batch_size, limit=args.limit)

    sqlite_conn.close()
    print("\nMigration run completed!")
    verify_supabase_counts(client)


if __name__ == "__main__":
    main()
