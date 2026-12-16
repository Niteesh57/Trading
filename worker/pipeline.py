"""The nightly job: top up prices, then update RSI for the same stocks."""
import logging

from . import indicators, prices, runs

log = logging.getLogger(__name__)


def nightly(engine, *, symbols: list[str] | None = None, fetch=prices.yahoo_fetch, **options) -> dict:
    universe = symbols if symbols is not None else prices.stock_universe(engine)
    run_id = runs.start(engine, "daily_bars", len(universe))
    try:
        stats = prices.top_up(engine, symbols=universe, fetch=fetch, **options)
        rsi_stats = indicators.update_rsi(engine, [s for s in universe if s not in set(stats["failed"])])
    except Exception as err:
        runs.finish(engine, run_id, done=0, failed=len(universe), detail={"error": str(err)})
        raise
    status = runs.finish(engine, run_id, done=stats["done"], failed=len(stats["failed"]),
                         data_through=stats["data_through"],
                         detail={"rows": stats["rows"], "no_data": len(stats["no_data"]), "failed": stats["failed"][:50],
                                 "rsi_rows": rsi_stats["rows"]})
    log.info("nightly %s: %s", status, {**stats, "failed": len(stats["failed"]), "no_data": len(stats["no_data"])})
    return {"status": status, **stats, "rsi": rsi_stats}
