"""Daily Premium ranking calculation and database snapshots."""
from datetime import date
from math import isfinite, prod

from sqlalchemy import and_, delete, select, text

from ..db.schema import premium_ranking_runs as runs, premium_stock_rankings as rankings

INTERVAL = "1d"
WINDOW_START = date(2022, 1, 1)
MAX_RANKS = 50
SCORE_RANKED = {"p6"}  # lists of current leaders: ordered by today's score, past trades shown for context


def score_trades(trades, days, start, split):
    score, _ = assess_trades(trades, days, start, split)
    return score


def assess_trades(trades, days, start, split):
    """Score all closed positions entered in the study, including those crossing its midpoint."""
    periods = [[], []]
    for trade in trades:
        if any(exit_["reason"] == "open_at_end" for exit_ in trade["exits"]):
            continue
        entry = days[trade["entry_idx"]]
        if entry < start:
            continue
        pnl = trade["pnl_pct"]
        if not isfinite(pnl) or pnl <= -100:
            return None, "invalid_return"
        periods[int(entry >= split)].append(pnl)
    outcomes = periods[0] + periods[1]
    if not outcomes:
        return None, "no_closed_trades"
    factors = [prod(1 + pnl / 100 for pnl in period) for period in periods]
    total = (prod(factors) - 1) * 100
    if not isfinite(total):
        return None, "invalid_return"
    if total <= 0:
        return None, "nonpositive_return"
    return {
        "trade_count": len(outcomes),
        "win_rate": sum(pnl > 0 for pnl in outcomes) / len(outcomes) * 100,
        "net_return_pct": total,
        "earlier_return_pct": (factors[0] - 1) * 100,
        "recent_return_pct": (factors[1] - 1) * 100,
    }, "qualified"


def ranked_rows(candidates):
    for strategy, rows in candidates.items():
        if strategy in SCORE_RANKED:
            order = sorted(rows, key=lambda r: (-(r.get("score") or 0.0), r["symbol"]))
        else:
            order = sorted(rows, key=lambda r: (-r["net_return_pct"], -r["trade_count"], r["symbol"]))
        for rank, row in enumerate(order[:MAX_RANKS], 1):
            yield {"score": None, **row, "strategy": strategy, "rank": rank}


def publish(engine, run, rows, failed_symbols):
    """Swap the rankings together. Preserve the old run if the refresh is unreliable."""
    with engine.begin() as conn:
        if conn.dialect.name == "postgresql":
            conn.execute(text("SELECT pg_advisory_xact_lock(727002)"))
        else:
            conn.exec_driver_sql("BEGIN IMMEDIATE")
        current = conn.execute(select(runs.c.id, runs.c.started_at, runs.c.as_of)
                               .order_by(runs.c.started_at.desc()).limit(1)).first()
        if current:
            started = current.started_at
            if started.tzinfo is None:
                started = started.replace(tzinfo=run["started_at"].tzinfo)
            if current.as_of > run["as_of"] or started >= run["started_at"]:
                raise ValueError("A newer ranking run was already published.")
            prior_symbols = set(conn.scalars(select(rankings.c.symbol).where(rankings.c.run_id == current.id)))
            if prior_symbols & failed_symbols:
                raise ValueError("Some previously ranked stocks could not be evaluated. The previous rankings were kept.")
        conn.execute(runs.insert().values(**run))
        if rows:
            conn.execute(rankings.insert(), [{**row, "run_id": run["id"]} for row in rows])
        conn.execute(delete(rankings).where(rankings.c.run_id != run["id"]))
        conn.execute(delete(runs).where(runs.c.id != run["id"]))


def read_rankings(engine, strategy):
    """One statement reads a consistent snapshot, including successfully published empty results."""
    fields = [c for c in rankings.c if c.name not in {"run_id", "strategy"}]
    query = (
        select(runs, *fields)
        .select_from(runs.outerjoin(rankings, and_(rankings.c.run_id == runs.c.id, rankings.c.strategy == strategy)))
        .where(runs.c.min_trades_per_period == 0)  # Older snapshots used a different ranking policy.
        .order_by(rankings.c.rank)
    )
    with engine.connect() as conn:
        results = conn.execute(query).mappings().all()
    return {
        "strategy": strategy, "interval": INTERVAL,
        "run": {c.name: results[0][c.name] for c in runs.c if c.name != "id"} if results else None,
        "rows": [{c.name: row[c.name] for c in fields} for row in results if row["rank"] is not None],
    }
