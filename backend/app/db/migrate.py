"""
Additive auto-migration, run on every app startup.

Compares db/schema.py with the live database and creates whatever is missing:
tables, columns, indexes, and views. It never drops tables or columns, so it is safe to run repeatedly.

Columns whose type differs from schema.py are logged as warnings and left as-is,
except a fixed list of legacy Supabase columns (see _fix_legacy_supabase_columns)
that are converted losslessly once.
"""
import logging
from typing import Any, Dict, List

from sqlalchemy import Column, inspect, text
from sqlalchemy.engine import Connection, Engine
from sqlalchemy.sql.elements import TextClause

from .schema import VIEWS, metadata

logger = logging.getLogger(__name__)

# Arbitrary constant so concurrent app instances (e.g. Cloud Run) don't migrate at the same time.
_PG_MIGRATION_LOCK_ID = 727_001


def auto_migrate(engine: Engine) -> Dict[str, List[str]]:
    """Bring the database up to date with schema.py. Returns a summary of changes."""
    summary: Dict[str, List[str]] = {"tables": [], "columns": [], "indexes": [], "views": [], "type_warnings": []}
    is_pg = engine.dialect.name == "postgresql"

    with engine.begin() as conn:
        if is_pg:
            # Fail fast instead of hanging if another session holds a conflicting lock.
            conn.execute(text("SET LOCAL lock_timeout = '15s'"))
            # Transaction-scoped lock: released automatically on commit/rollback.
            conn.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": _PG_MIGRATION_LOCK_ID})

        live = _read_live_schema(conn)

        # 1. Missing tables (created with all their columns, constraints, and indexes).
        for table in metadata.sorted_tables:
            if table.name not in live["tables"]:
                table.create(conn)
                summary["tables"].append(table.name)

        if is_pg:
            summary["columns"].extend(_fix_legacy_supabase_columns(conn, live["columns"]))

        # 2. Missing columns, 3. missing indexes, on tables that already existed.
        for table in metadata.sorted_tables:
            if table.name not in live["tables"]:
                continue
            live_cols = live["columns"].get(table.name, {})
            for col in table.columns:
                if col.name not in live_cols:
                    _add_column(conn, table.name, col)
                    summary["columns"].append(f"{table.name}.{col.name}")
                else:
                    warning = _type_mismatch(conn, table.name, col, live_cols[col.name])
                    if warning:
                        summary["type_warnings"].append(warning)

            for index in table.indexes:
                if index.name not in live["indexes"]:
                    index.create(conn)
                    summary["indexes"].append(index.name)

        # 4. Missing views.
        for name, select_sql in VIEWS.items():
            if name not in live["views"]:
                conn.execute(text(f"CREATE VIEW {name} AS {select_sql}"))
                summary["views"].append(name)

        # 5. On Supabase, keep the tables private to the backend.
        if is_pg:
            _lock_down_public_api(conn)

    changes = {k: v for k, v in summary.items() if v and k != "type_warnings"}
    if changes:
        logger.info(f"[AutoMigrate] Applied schema changes: {changes}")
    else:
        logger.info("[AutoMigrate] Schema is up to date.")
    for w in summary["type_warnings"]:
        logger.warning(f"[AutoMigrate] {w}")
    return summary


def _read_live_schema(conn: Connection) -> Dict[str, Any]:
    """
    Snapshot of what exists in the database: tables, views, columns (with types), and index names.
    Postgres: 3 queries total (each query is a network round trip to Supabase).
    SQLite: uses SQLAlchemy's inspector (local file, so per-table queries are cheap).
    """
    if conn.dialect.name == "postgresql":
        kinds = conn.execute(text(
            "SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = 'public'"
        )).all()
        tables = {n for n, k in kinds if k == "BASE TABLE"}
        views = {n for n, k in kinds if k == "VIEW"}
        columns: Dict[str, Dict[str, Dict[str, str]]] = {}
        for t, c, dt in conn.execute(text(
            "SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_schema = 'public'"
        )):
            columns.setdefault(t, {})[c] = {"type": dt}
        indexes = set(conn.execute(text("SELECT indexname FROM pg_indexes WHERE schemaname = 'public'")).scalars())
        return {"tables": tables, "views": views, "columns": columns, "indexes": indexes}

    insp = inspect(conn)
    tables = set(insp.get_table_names())
    columns = {t: {c["name"]: {"type": str(c["type"])} for c in insp.get_columns(t)} for t in tables}
    indexes = {i["name"] for t in tables for i in insp.get_indexes(t)}
    return {"tables": tables, "views": set(insp.get_view_names()), "columns": columns, "indexes": indexes}


def _add_column(conn: Connection, table_name: str, col: Column) -> None:
    dialect = conn.dialect
    col_type = col.type.compile(dialect=dialect)
    ddl = f'ALTER TABLE {table_name} ADD COLUMN "{col.name}" {col_type}'

    default_sql = _default_sql(conn, col)
    if default_sql is not None:
        ddl += f" DEFAULT {default_sql}"
        if not col.nullable:
            ddl += " NOT NULL"
    elif not col.nullable:
        # A NOT NULL column without a default can't be added to a table that has rows.
        logger.warning(
            f"[AutoMigrate] {table_name}.{col.name} is NOT NULL without a default; adding it as nullable."
        )
    conn.execute(text(ddl))


def _default_sql(conn: Connection, col: Column) -> Any:
    """SQL for the column's server default, or None. SQLite can't add non-constant defaults."""
    if col.server_default is None:
        return None
    arg = col.server_default.arg
    if isinstance(arg, str):
        return "'" + arg.replace("'", "''") + "'"
    if isinstance(arg, TextClause):
        return arg.text
    compiled = str(arg.compile(dialect=conn.dialect))
    if conn.dialect.name == "sqlite" and "CURRENT" in compiled.upper():
        return None
    return compiled


def _type_mismatch(conn: Connection, table_name: str, col: Column, live: Dict[str, Any]) -> str:
    """Report (don't fix) a column whose live type differs in kind from schema.py."""
    if conn.dialect.name == "sqlite":
        return ""  # SQLite columns are dynamically typed; declared types aren't meaningful.
    expected = col.type.compile(dialect=conn.dialect).upper()
    actual = str(live["type"]).upper()
    if _type_family(expected) != _type_family(actual):
        return f"Type mismatch on {table_name}.{col.name}: schema.py={expected}, database={actual} (not changed)"
    return ""


def _type_family(type_name: str) -> str:
    t = type_name.upper()
    if "[]" in t or "ARRAY" in t:
        return "array"
    if "JSON" in t:
        return "json"
    if "BOOL" in t:
        return "bool"
    if "UUID" in t:
        return "uuid"
    if "TIMESTAMP" in t or "DATE" in t:
        return "datetime"
    if "INT" in t:
        return "int"
    if any(x in t for x in ("FLOAT", "DOUBLE", "REAL", "NUMERIC", "DECIMAL")):
        return "float"
    return "text"


# Columns created by the old hand-written Supabase SQL with types the app can't use.
# Each conversion is lossless and only runs when the old type is detected.
_LEGACY_UUID_COLUMNS = [
    ("user_strategy_presets", "id"),
    ("user_strategy_presets", "user_id"),
    ("admin_audit_log", "admin_user_id"),
    ("admin_audit_log", "target_user_id"),
]
# Old RLS policies that reference those columns (they block ALTER COLUMN TYPE).
_LEGACY_POLICIES = {
    "user_strategy_presets": ["Users can manage own presets", "Users can view shared presets"],
    "admin_audit_log": ["Admins can view audit logs", "Admins can insert audit logs"],
}


def _fix_legacy_supabase_columns(conn: Connection, live_columns: Dict[str, Dict[str, Dict[str, str]]]) -> List[str]:
    """
    Convert legacy column types left by the old Supabase SQL scripts. Returns what changed.
    `live_columns` is updated in place so later checks see the new types.
    """
    types = {(t, c): info["type"] for t, cols in live_columns.items() for c, info in cols.items()}
    changed: List[str] = []

    def _mark(table: str, column: str, new_type: str) -> None:
        live_columns[table][column] = {"type": new_type}

    # user_watchlists.symbols: TEXT[] -> JSONB
    if types.get(("user_watchlists", "symbols")) == "ARRAY":
        conn.execute(text("ALTER TABLE public.user_watchlists ALTER COLUMN symbols DROP DEFAULT"))
        conn.execute(text(
            "ALTER TABLE public.user_watchlists ALTER COLUMN symbols TYPE JSONB USING to_jsonb(symbols)"
        ))
        conn.execute(text("ALTER TABLE public.user_watchlists ALTER COLUMN symbols SET DEFAULT '[]'::jsonb"))
        _mark("user_watchlists", "symbols", "jsonb")
        changed.append("user_watchlists.symbols (TEXT[] -> JSONB)")

    # UUID columns tied to Supabase Auth -> VARCHAR(36) holding the app's own user ids
    for table, column in _LEGACY_UUID_COLUMNS:
        if types.get((table, column)) != "uuid":
            continue
        for policy in _LEGACY_POLICIES.get(table, []):
            conn.execute(text(f'DROP POLICY IF EXISTS "{policy}" ON public.{table}'))
        fks = conn.execute(text("""
            SELECT con.conname
            FROM pg_constraint con
            JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
            WHERE con.contype = 'f' AND con.conrelid = CAST(:tbl AS regclass) AND att.attname = :col
        """), {"tbl": f"public.{table}", "col": column}).scalars().all()
        for fk in fks:
            conn.execute(text(f'ALTER TABLE public.{table} DROP CONSTRAINT "{fk}"'))
        conn.execute(text(f"ALTER TABLE public.{table} ALTER COLUMN {column} DROP DEFAULT"))
        conn.execute(text(
            f"ALTER TABLE public.{table} ALTER COLUMN {column} TYPE VARCHAR(36) USING {column}::text"
        ))
        _mark(table, column, "character varying")
        changed.append(f"{table}.{column} (UUID -> VARCHAR(36))")

    return changed


def _lock_down_public_api(conn: Connection) -> None:
    """
    Supabase exposes the public schema over its REST API to the `anon` and `authenticated`
    roles. The backend connects directly to Postgres, so those roles need no access at all.
    For every table and view in the public schema: revoke their access, drop the old
    "Allow public ..." policies, and enable RLS with no policies.
    """
    roles = {r[0] for r in conn.execute(text(
        "SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')"
    ))}
    if not roles:
        return  # plain Postgres, not Supabase

    # Only touch what is still open, so a normal startup takes no table locks at all.
    open_grants = conn.execute(text("""
        SELECT DISTINCT table_name, grantee FROM information_schema.role_table_grants
        WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated')
    """)).all()
    public_policies = conn.execute(text("""
        SELECT tablename, policyname FROM pg_policies
        WHERE schemaname = 'public' AND policyname IN ('Allow public read access', 'Allow public write access')
    """)).all()
    no_rls = conn.execute(text("""
        SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
    """)).scalars().all()

    for table, policy in public_policies:
        conn.execute(text(f'DROP POLICY IF EXISTS "{policy}" ON public."{table}"'))
    for table in no_rls:
        conn.execute(text(f'ALTER TABLE public."{table}" ENABLE ROW LEVEL SECURITY'))
    for table, grantee in open_grants:
        conn.execute(text(f'REVOKE ALL ON public."{table}" FROM {grantee}'))
    if open_grants or public_policies or no_rls:
        logger.info(
            f"[AutoMigrate] Locked down public API: revoked {len(open_grants)} grants, "
            f"dropped {len(public_policies)} policies, enabled RLS on {len(no_rls)} tables."
        )
