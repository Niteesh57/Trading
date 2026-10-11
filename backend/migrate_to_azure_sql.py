"""
Migration script: SQLite (WorkAround/trading.db) -> Azure SQL (trading1.database.windows.net / tradingdb)
"""
import os
import sys
import sqlite3
import time
from pathlib import Path
from typing import Optional, List, Dict

# Credentials
SERVER = os.getenv("AZURE_SQL_SERVER", "trading1.database.windows.net")
PORT = int(os.getenv("AZURE_SQL_PORT", "1433"))
USER = os.getenv("AZURE_SQL_USER", "trading1")
PASSWORD = os.getenv("AZURE_SQL_PASSWORD", "nagi@123")
DATABASE = os.getenv("AZURE_SQL_DATABASE", "tradingdb")

BASE_DIR = Path(__file__).resolve().parent.parent
SQLITE_DB_PATH = BASE_DIR / "WorkAround" / "trading.db"

# T-SQL Table Schemas
TABLE_SCHEMAS = {
    "exchanges": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'exchanges')
        CREATE TABLE exchanges (
            mic NVARCHAR(20) PRIMARY KEY,
            name NVARCHAR(255) NOT NULL,
            country NVARCHAR(50) NOT NULL DEFAULT 'US',
            currency NVARCHAR(10) NOT NULL DEFAULT 'USD',
            timezone NVARCHAR(100) DEFAULT 'America/New_York'
        );
    """,
    "market_cap_tiers": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'market_cap_tiers')
        CREATE TABLE market_cap_tiers (
            tier_code NVARCHAR(20) PRIMARY KEY,
            tier_name NVARCHAR(100) NOT NULL,
            min_cap_usd FLOAT,
            max_cap_usd FLOAT,
            description NVARCHAR(MAX)
        );
    """,
    "stocks": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'stocks')
        CREATE TABLE stocks (
            symbol NVARCHAR(50) PRIMARY KEY,
            display_symbol NVARCHAR(50),
            name NVARCHAR(255) NOT NULL,
            asset_type NVARCHAR(50),
            exchange_mic NVARCHAR(20),
            currency NVARCHAR(10) DEFAULT 'USD',
            figi NVARCHAR(50),
            share_class_figi NVARCHAR(50),
            isin NVARCHAR(50),
            is_active BIT DEFAULT 1,
            created_at DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME2 DEFAULT CURRENT_TIMESTAMP
        );
    """,
    "indices": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'indices')
        CREATE TABLE indices (
            index_id NVARCHAR(50) PRIMARY KEY,
            symbol NVARCHAR(50) UNIQUE NOT NULL,
            name NVARCHAR(255) NOT NULL,
            benchmark_type NVARCHAR(100) NOT NULL,
            market_cap_focus NVARCHAR(100),
            provider NVARCHAR(100) NOT NULL,
            description NVARCHAR(MAX),
            icon_url NVARCHAR(500),
            website NVARCHAR(500),
            created_at DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME2 DEFAULT CURRENT_TIMESTAMP
        );
    """,
    "company_profiles": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'company_profiles')
        CREATE TABLE company_profiles (
            symbol NVARCHAR(50) PRIMARY KEY,
            name NVARCHAR(255),
            market_capitalization FLOAT,
            market_cap_tier NVARCHAR(20),
            shares_outstanding FLOAT,
            floating_shares FLOAT,
            logo_url NVARCHAR(500),
            industry NVARCHAR(255),
            sector NVARCHAR(255),
            sub_industry NVARCHAR(255),
            headquarters NVARCHAR(255),
            cik NVARCHAR(50),
            ipo_date NVARCHAR(50),
            weburl NVARCHAR(500),
            phone NVARCHAR(50),
            exchange NVARCHAR(100),
            country NVARCHAR(50) DEFAULT 'US',
            currency NVARCHAR(10) DEFAULT 'USD',
            current_price FLOAT,
            price_change FLOAT,
            price_change_pct FLOAT,
            last_profile_sync DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            created_at DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME2 DEFAULT CURRENT_TIMESTAMP
        );
    """,
    "index_constituents": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'index_constituents')
        CREATE TABLE index_constituents (
            id INT IDENTITY(1,1) PRIMARY KEY,
            index_id NVARCHAR(50) NOT NULL,
            symbol NVARCHAR(50) NOT NULL,
            weight FLOAT,
            date_added NVARCHAR(50),
            date_removed NVARCHAR(50),
            sector NVARCHAR(255),
            sub_industry NVARCHAR(255),
            is_active BIT DEFAULT 1,
            last_synced_at DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            created_at DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT UQ_index_constituent UNIQUE (index_id, symbol)
        );
    """,
    "index_changes_log": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'index_changes_log')
        CREATE TABLE index_changes_log (
            change_id INT IDENTITY(1,1) PRIMARY KEY,
            index_id NVARCHAR(50) NOT NULL,
            symbol NVARCHAR(50) NOT NULL,
            company_name NVARCHAR(255),
            action NVARCHAR(50) NOT NULL,
            effective_date NVARCHAR(50),
            notes NVARCHAR(MAX),
            detected_at DATETIME2 DEFAULT CURRENT_TIMESTAMP
        );
    """,
    "investor_profiles": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'investor_profiles')
        CREATE TABLE investor_profiles (
            investor_id NVARCHAR(100) PRIMARY KEY,
            name NVARCHAR(255) NOT NULL,
            investor_type NVARCHAR(50) NOT NULL DEFAULT 'INDIVIDUAL',
            category NVARCHAR(100) DEFAULT 'Executive',
            role NVARCHAR(255),
            organization NVARCHAR(255),
            company_symbol NVARCHAR(50),
            cik NVARCHAR(50),
            photo_url NVARCHAR(500),
            bio NVARCHAR(MAX),
            wikipedia_url NVARCHAR(500),
            portfolio_date NVARCHAR(50),
            total_portfolio_value FLOAT DEFAULT 0,
            holdings_count INT DEFAULT 0,
            net_worth_estimate NVARCHAR(100),
            aum FLOAT,
            created_at DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME2 DEFAULT CURRENT_TIMESTAMP
        );
    """,
    "investor_holdings": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'investor_holdings')
        CREATE TABLE investor_holdings (
            holding_id INT IDENTITY(1,1) PRIMARY KEY,
            investor_id NVARCHAR(100) NOT NULL,
            symbol NVARCHAR(50) NOT NULL,
            company_name NVARCHAR(255) NOT NULL,
            shares FLOAT NOT NULL,
            market_value FLOAT,
            portfolio_pct FLOAT,
            shares_change FLOAT DEFAULT 0,
            shares_change_pct FLOAT DEFAULT 0,
            reported_date NVARCHAR(50),
            filing_date NVARCHAR(50),
            source NVARCHAR(100),
            created_at DATETIME2 DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT UQ_investor_holding UNIQUE (investor_id, symbol)
        );
    """,
    "investor_activity": """
        IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'investor_activity')
        CREATE TABLE investor_activity (
            activity_id INT IDENTITY(1,1) PRIMARY KEY,
            investor_id NVARCHAR(100) NOT NULL,
            symbol NVARCHAR(50) NOT NULL,
            company_name NVARCHAR(255),
            transaction_type NVARCHAR(100) NOT NULL,
            transaction_code NVARCHAR(50),
            shares FLOAT NOT NULL,
            share_price FLOAT,
            total_value FLOAT,
            shares_owned_after FLOAT,
            transaction_date NVARCHAR(50) NOT NULL,
            filing_date NVARCHAR(50),
            sec_form NVARCHAR(50) DEFAULT 'Form 4',
            sec_accession_num NVARCHAR(100),
            sec_filing_url NVARCHAR(500),
            created_at DATETIME2 DEFAULT CURRENT_TIMESTAMP
        );
    """
}

# Views Definitions in T-SQL
VIEW_SCHEMAS = {
    "v_sp500": """
        CREATE OR ALTER VIEW v_sp500 AS
        SELECT 
            c.symbol,
            CASE 
                WHEN s.name LIKE '%Class%' THEN s.name 
                ELSE COALESCE(p.name, s.name) 
            END AS company_name,
            p.market_capitalization,
            p.market_cap_tier,
            COALESCE(c.sector, p.sector) AS sector,
            COALESCE(c.sub_industry, p.sub_industry) AS sub_industry,
            p.logo_url,
            p.current_price,
            p.weburl,
            c.date_added
        FROM index_constituents c
        JOIN stocks s ON c.symbol = s.symbol
        LEFT JOIN company_profiles p ON c.symbol = p.symbol
        WHERE c.index_id = 'SP500' AND c.is_active = 1;
    """,
    "v_nasdaq100": """
        CREATE OR ALTER VIEW v_nasdaq100 AS
        SELECT 
            c.symbol,
            CASE 
                WHEN s.name LIKE '%Class%' THEN s.name 
                ELSE COALESCE(p.name, s.name) 
            END AS company_name,
            p.market_capitalization,
            p.market_cap_tier,
            COALESCE(c.sector, p.sector) AS sector,
            COALESCE(c.sub_industry, p.sub_industry) AS sub_industry,
            p.logo_url,
            p.current_price,
            p.weburl,
            c.date_added
        FROM index_constituents c
        JOIN stocks s ON c.symbol = s.symbol
        LEFT JOIN company_profiles p ON c.symbol = p.symbol
        WHERE c.index_id = 'NASDAQ100' AND c.is_active = 1;
    """,
    "v_dow30": """
        CREATE OR ALTER VIEW v_dow30 AS
        SELECT 
            c.symbol,
            CASE 
                WHEN s.name LIKE '%Class%' THEN s.name 
                ELSE COALESCE(p.name, s.name) 
            END AS company_name,
            p.market_capitalization,
            p.market_cap_tier,
            COALESCE(c.sector, p.sector) AS sector,
            p.logo_url,
            p.current_price,
            p.weburl,
            c.date_added
        FROM index_constituents c
        JOIN stocks s ON c.symbol = s.symbol
        LEFT JOIN company_profiles p ON c.symbol = p.symbol
        WHERE c.index_id = 'DJIA' AND c.is_active = 1;
    """,
    "v_midcap_stocks": """
        CREATE OR ALTER VIEW v_midcap_stocks AS
        SELECT 
            s.symbol,
            CASE 
                WHEN s.name LIKE '%Class%' THEN s.name 
                ELSE COALESCE(p.name, s.name) 
            END AS company_name,
            p.market_capitalization,
            p.market_cap_tier,
            COALESCE(c.sector, p.sector) AS sector,
            p.industry,
            p.logo_url,
            p.current_price,
            p.weburl
        FROM stocks s
        LEFT JOIN company_profiles p ON s.symbol = p.symbol
        LEFT JOIN index_constituents c ON s.symbol = c.symbol AND c.index_id = 'SP400' AND c.is_active = 1
        WHERE p.market_cap_tier = 'MID' OR c.symbol IS NOT NULL;
    """,
    "v_smallcap_stocks": """
        CREATE OR ALTER VIEW v_smallcap_stocks AS
        SELECT 
            s.symbol,
            CASE 
                WHEN s.name LIKE '%Class%' THEN s.name 
                ELSE COALESCE(p.name, s.name) 
            END AS company_name,
            p.market_capitalization,
            p.market_cap_tier,
            COALESCE(c.sector, p.sector) AS sector,
            p.industry,
            p.logo_url,
            p.current_price,
            p.weburl
        FROM stocks s
        LEFT JOIN company_profiles p ON s.symbol = p.symbol
        LEFT JOIN index_constituents c ON s.symbol = c.symbol AND c.index_id = 'SP600' AND c.is_active = 1
        WHERE p.market_cap_tier = 'SMALL' OR c.symbol IS NOT NULL;
    """,
    "v_market_cap_summary": """
        CREATE OR ALTER VIEW v_market_cap_summary AS
        SELECT 
            t.tier_code,
            t.tier_name,
            t.min_cap_usd,
            t.max_cap_usd,
            COUNT(p.symbol) AS stock_count,
            ROUND(COALESCE(SUM(p.market_capitalization), 0) / 1e12, 3) AS total_market_cap_trillions_usd,
            ROUND(COALESCE(AVG(p.market_capitalization), 0) / 1e9, 2) AS avg_market_cap_billions_usd
        FROM market_cap_tiers t
        LEFT JOIN company_profiles p ON t.tier_code = p.market_cap_tier
        GROUP BY t.tier_code, t.tier_name, t.min_cap_usd, t.max_cap_usd;
    """,
    "v_indices_overview": """
        CREATE OR ALTER VIEW v_indices_overview AS
        SELECT 
            i.index_id,
            i.symbol,
            i.name,
            i.benchmark_type,
            i.market_cap_focus,
            i.provider,
            i.icon_url,
            COUNT(DISTINCT CASE WHEN c.is_active = 1 THEN c.symbol END) AS active_constituents,
            COUNT(DISTINCT CASE WHEN c.is_active = 0 THEN c.symbol END) AS removed_constituents,
            COUNT(DISTINCT l.change_id) AS total_logged_adjustments
        FROM indices i
        LEFT JOIN index_constituents c ON i.index_id = c.index_id
        LEFT JOIN index_changes_log l ON i.index_id = l.index_id
        GROUP BY i.index_id, i.symbol, i.name, i.benchmark_type, i.market_cap_focus, i.provider, i.icon_url;
    """,
    "v_investor_profiles_summary": """
        CREATE OR ALTER VIEW v_investor_profiles_summary AS
        SELECT 
            p.investor_id,
            p.name,
            p.investor_type,
            p.category,
            p.role,
            p.organization,
            p.company_symbol,
            p.photo_url,
            p.portfolio_date,
            p.total_portfolio_value,
            p.holdings_count,
            p.net_worth_estimate,
            (SELECT TOP 1 CONCAT(h.symbol, ' (', ROUND(h.portfolio_pct, 1), '%)')
             FROM investor_holdings h 
             WHERE h.investor_id = p.investor_id 
             ORDER BY h.market_value DESC) AS top_holding
        FROM investor_profiles p;
    """,
    "v_top_insider_activity": """
        CREATE OR ALTER VIEW v_top_insider_activity AS
        SELECT 
            a.activity_id,
            p.name AS investor_name,
            p.investor_type,
            p.category,
            p.role,
            p.organization,
            a.symbol,
            a.company_name,
            a.transaction_type,
            a.shares,
            a.share_price,
            a.total_value,
            a.transaction_date,
            a.filing_date,
            a.sec_form,
            a.sec_filing_url
        FROM investor_activity a
        JOIN investor_profiles p ON a.investor_id = p.investor_id;
    """
}

def get_mssql_connection():
    """Connect to Azure SQL via pyodbc or pymssql."""
    # First try pyodbc
    try:
        import pyodbc
        # Try ODBC Driver 18, 17, or generic SQL Server
        drivers = ["ODBC Driver 18 for SQL Server", "ODBC Driver 17 for SQL Server", "SQL Server"]
        installed_drivers = pyodbc.drivers()
        for d in drivers:
            if d in installed_drivers:
                conn_str = f"DRIVER={{{d}}};SERVER={SERVER},{PORT};DATABASE={DATABASE};UID={USER};PWD={PASSWORD};"
                if "18" in d:
                    conn_str += "TrustServerCertificate=yes;"
                try:
                    print(f"Connecting via pyodbc ({d})...")
                    conn = pyodbc.connect(conn_str, timeout=15)
                    return conn, "pyodbc"
                except Exception as ex:
                    print(f"Failed with {d}: {ex}")
    except ImportError:
        pass

    # Fallback to pymssql
    try:
        import pymssql
        print(f"Connecting via pymssql...")
        user_formatted = USER
        conn = pymssql.connect(
            server=SERVER,
            port=PORT,
            user=user_formatted,
            password=PASSWORD,
            database=DATABASE,
            login_timeout=15,
            autocommit=True
        )
        return conn, "pymssql"
    except ImportError:
        pass

    raise RuntimeError("Neither pyodbc nor pymssql could establish a connection.")


def migrate(overwrite: bool = False, filter_table: Optional[str] = None):
    print(f"Checking SQLite source database at: {SQLITE_DB_PATH}")
    if not SQLITE_DB_PATH.exists():
        print(f"Error: {SQLITE_DB_PATH} not found!")
        return

    sqlite_conn = sqlite3.connect(str(SQLITE_DB_PATH))
    sqlite_conn.row_factory = sqlite3.Row

    print("Connecting to Azure SQL...")
    try:
        mssql_conn, driver_type = get_mssql_connection()
        print(f"Connected to Azure SQL via {driver_type}!")
    except Exception as e:
        print(f"\nConnection failed: {e}\n")
        print("Note: If the error mentions 'Client with IP address is not allowed to access the server',")
        print("please add your client IP to the Azure SQL Server firewall in Azure Portal.")
        return

    mssql_cur = mssql_conn.cursor()

    # 1. Create Tables
    print("\n--- Creating Tables ---")
    for tbl_name, ddl in TABLE_SCHEMAS.items():
        print(f"Creating table {tbl_name}...")
        mssql_cur.execute(ddl)
        if driver_type == "pyodbc":
            mssql_conn.commit()

    # 2. Create Views
    print("\n--- Creating Views ---")
    for view_name, ddl in VIEW_SCHEMAS.items():
        print(f"Creating view {view_name}...")
        mssql_cur.execute(ddl)
        if driver_type == "pyodbc":
            mssql_conn.commit()

    # Tables with IDENTITY column that need SET IDENTITY_INSERT
    identity_tables = {"index_constituents", "index_changes_log", "investor_holdings", "investor_activity"}

    table_primary_keys = {
        "exchanges": ["mic"],
        "market_cap_tiers": ["tier_code"],
        "stocks": ["symbol"],
        "indices": ["index_id"],
        "company_profiles": ["symbol"],
        "index_constituents": ["id"],
        "index_changes_log": ["change_id"],
        "investor_profiles": ["investor_id"],
        "investor_holdings": ["holding_id"],
        "investor_activity": ["activity_id"],
        "index_analytics_cache": ["cache_key"],
    }

    # 3. Migrate Data
    table_order = [
        "exchanges",
        "market_cap_tiers",
        "stocks",
        "indices",
        "company_profiles",
        "index_constituents",
        "index_changes_log",
        "investor_profiles",
        "investor_holdings",
        "investor_activity"
    ]

    if filter_table:
        if filter_table in table_order:
            table_order = [filter_table]
        else:
            print(f"Table '{filter_table}' is not in the migration list: {table_order}")
            return

    print("\n--- Synchronizing Schema & Migrating Data ---")
    for table in table_order:
        sqlite_cur = sqlite_conn.cursor()

        # Step A: Dynamic Column Sync (ALTER TABLE ADD missing columns)
        print(f"\nChecking table [{table}] schema...")
        mssql_cur.execute(f"SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = '{table}'")
        azure_cols = {row[0].lower() for row in mssql_cur.fetchall()}

        sqlite_cur.execute(f"PRAGMA table_info([{table}])")
        sqlite_col_infos = sqlite_cur.fetchall()

        for col_info in sqlite_col_infos:
            col_name = col_info["name"]
            col_type = (col_info["type"] or "").upper()
            if col_name.lower() not in azure_cols:
                # Map SQLite type to T-SQL
                cn = col_name.lower()
                if "INT" in col_type:
                    tsql_type = "BIGINT" if any(k in cn for k in ["id", "cap", "share", "volume"]) else "INT"
                elif any(k in col_type for k in ["REAL", "FLOA", "DOUB", "NUMERIC"]):
                    tsql_type = "FLOAT"
                elif "BOOL" in col_type or col_type == "BIT":
                    tsql_type = "BIT"
                elif any(k in col_type for k in ["DATE", "TIME"]):
                    tsql_type = "DATETIME2"
                elif any(k in cn for k in ["url", "desc", "bio", "notes", "summary"]):
                    tsql_type = "NVARCHAR(MAX)"
                else:
                    tsql_type = "NVARCHAR(255)"

                print(f"  -> Adding new column [{col_name}] ({tsql_type}) to Azure SQL [{table}]...")
                mssql_cur.execute(f"ALTER TABLE [{table}] ADD [{col_name}] {tsql_type} NULL")
                if driver_type == "pyodbc":
                    mssql_conn.commit()
                azure_cols.add(col_name.lower())

        # Step B: Check Row Counts
        mssql_cur.execute(f"SELECT COUNT(*) FROM [{table}]")
        existing_cnt = mssql_cur.fetchone()[0]

        sqlite_cur.execute(f"SELECT COUNT(*) FROM [{table}]")
        sqlite_cnt = sqlite_cur.fetchone()[0]

        print(f"Table [{table}]: SQLite has {sqlite_cnt} rows, Azure SQL has {existing_cnt} rows.")
        if not overwrite and existing_cnt >= sqlite_cnt and sqlite_cnt > 0:
            print(f"  -> Skipping [{table}] (already populated with {existing_cnt} rows). Use --overwrite to sync/update.")
            continue

        sqlite_cur.execute(f"SELECT * FROM [{table}]")
        rows = sqlite_cur.fetchall()
        if not rows:
            print(f"  -> No rows to migrate for [{table}].")
            continue

        col_names = [col[0] for col in sqlite_cur.description]
        col_list_str = ", ".join([f"[{c}]" for c in col_names])
        num_cols = len(col_names)
        chunk_size = max(1, min(500, 2000 // num_cols))
        total = len(rows)
        has_identity = table in identity_tables
        pks = table_primary_keys.get(table, [])

        # If Azure SQL has 0 rows, use fast direct INSERT
        if existing_cnt == 0:
            print(f"  -> Direct batch inserting {total} rows into [{table}]...")
            if has_identity:
                mssql_cur.execute(f"SET IDENTITY_INSERT [{table}] ON;")

            placeholder_char = "?" if driver_type == "pyodbc" else "%s"
            one_row_placeholder = "(" + ", ".join([placeholder_char] * num_cols) + ")"

            for i in range(0, total, chunk_size):
                chunk = [tuple(r) for r in rows[i:i + chunk_size]]
                all_placeholders = ", ".join([one_row_placeholder] * len(chunk))
                insert_sql = f"INSERT INTO [{table}] ({col_list_str}) VALUES {all_placeholders}"
                flat_params = [val for row in chunk for val in row]
                mssql_cur.execute(insert_sql, flat_params)
                if driver_type == "pyodbc" or hasattr(mssql_conn, 'commit'):
                    mssql_conn.commit()
                print(f"  -> [{table}]: inserted {min(i + chunk_size, total)} / {total} rows")

            if has_identity:
                mssql_cur.execute(f"SET IDENTITY_INSERT [{table}] OFF;")
                if driver_type == "pyodbc":
                    mssql_conn.commit()

        else:
            # Overwrite / Upsert mode using Staging Table + T-SQL MERGE
            print(f"  -> Overwrite/Upsert mode for [{table}]: Using staging table and MERGE on PK ({', '.join(pks)})...")
            staging_table = f"#staging_{table}"

            # Clean any old staging table
            try:
                mssql_cur.execute(f"IF OBJECT_ID('tempdb..{staging_table}') IS NOT NULL DROP TABLE [{staging_table}];")
            except Exception:
                pass

            # Create temporary staging table with identical columns
            mssql_cur.execute(f"SELECT TOP 0 {col_list_str} INTO [{staging_table}] FROM [{table}];")
            if driver_type == "pyodbc":
                mssql_conn.commit()

            placeholder_char = "?" if driver_type == "pyodbc" else "%s"
            one_row_placeholder = "(" + ", ".join([placeholder_char] * num_cols) + ")"

            if has_identity:
                mssql_cur.execute(f"SET IDENTITY_INSERT [{staging_table}] ON;")

            try:
                # Populate staging table
                for i in range(0, total, chunk_size):
                    chunk = [tuple(r) for r in rows[i:i + chunk_size]]
                    all_placeholders = ", ".join([one_row_placeholder] * len(chunk))
                    insert_sql = f"INSERT INTO [{staging_table}] ({col_list_str}) VALUES {all_placeholders}"
                    flat_params = [val for row in chunk for val in row]
                    mssql_cur.execute(insert_sql, flat_params)
                    if driver_type == "pyodbc" or hasattr(mssql_conn, 'commit'):
                        mssql_conn.commit()
                    print(f"  -> Staging [{table}]: loaded {min(i + chunk_size, total)} / {total} rows")
            finally:
                if has_identity:
                    try:
                        mssql_cur.execute(f"SET IDENTITY_INSERT [{staging_table}] OFF;")
                    except Exception:
                        pass

            # Execute MERGE
            if pks:
                join_clause = " AND ".join([f"target.[{pk}] = source.[{pk}]" for pk in pks])
                non_pks = [c for c in col_names if c not in pks]
                update_clause = ", ".join([f"target.[{c}] = source.[{c}]" for c in non_pks])
                source_cols = ", ".join([f"source.[{c}]" for c in col_names])

                merge_sql = f"""
                MERGE INTO [{table}] AS target
                USING [{staging_table}] AS source
                ON ({join_clause})
                WHEN MATCHED THEN
                    UPDATE SET {update_clause}
                WHEN NOT MATCHED BY TARGET THEN
                    INSERT ({col_list_str}) VALUES ({source_cols});
                """
            else:
                # Fallback if no PK: clean and re-insert
                merge_sql = f"""
                DELETE FROM [{table}];
                INSERT INTO [{table}] ({col_list_str}) SELECT {col_list_str} FROM [{staging_table}];
                """

            if has_identity:
                mssql_cur.execute(f"SET IDENTITY_INSERT [{table}] ON;")

            try:
                mssql_cur.execute(merge_sql)
            finally:
                if has_identity:
                    try:
                        mssql_cur.execute(f"SET IDENTITY_INSERT [{table}] OFF;")
                    except Exception:
                        pass

            # Drop staging table
            try:
                mssql_cur.execute(f"DROP TABLE [{staging_table}];")
            except Exception:
                pass

            if driver_type == "pyodbc" or hasattr(mssql_conn, 'commit'):
                mssql_conn.commit()

        print(f"Successfully synchronized [{table}] ({total} rows)!")

    # Verify Counts
    print("\n--- Migration Verification ---")
    for table in table_order:
        mssql_cur.execute(f"SELECT COUNT(*) FROM [{table}]")
        cnt = mssql_cur.fetchone()[0]
        print(f"Azure SQL [{table}]: {cnt} rows")

    mssql_conn.close()
    sqlite_conn.close()
    print("\nAzure SQL Migration Completed Successfully!")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Migrate and synchronize SQLite database to Azure SQL")
    parser.add_argument("--overwrite", "-f", action="store_true", help="Overwrite and update existing rows in Azure SQL with latest SQLite data (MERGE)")
    parser.add_argument("--table", "-t", type=str, default=None, help="Sync specific table only, e.g. 'company_profiles' or 'stocks'")
    args = parser.parse_args()

    migrate(overwrite=args.overwrite, filter_table=args.table)


# python backend/migrate_to_azure_sql.py --table index_constituents --overwrite