"""Usage (from the repo root):
    python -m worker run-once [--limit 50] [--symbols AAPL MSFT]   one nightly run now
    python -m worker serve [--hour 3 --minute 30]                  keep running and run every day (defaults: WORKER_HOUR, WORKER_MINUTE)
    python -m worker status                                        last runs and stored data
"""
import argparse
import logging
import os


def main():
    parser = argparse.ArgumentParser(prog="worker")
    sub = parser.add_subparsers(dest="command", required=True)
    once = sub.add_parser("run-once")
    once.add_argument("--limit", type=int, help="only the first N stocks (for a trial run)")
    once.add_argument("--symbols", nargs="+")
    serve = sub.add_parser("serve")
    serve.add_argument("--hour", type=int, default=int(os.getenv("WORKER_HOUR", "3")), help="local hour (env WORKER_HOUR)")
    serve.add_argument("--minute", type=int, default=int(os.getenv("WORKER_MINUTE", "30")), help="minute (env WORKER_MINUTE)")
    sub.add_parser("status")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    from backend.app.db.database import get_engine
    from backend.app.db.migrate import auto_migrate
    engine = get_engine()
    auto_migrate(engine)  # creates the worker tables if they are missing

    from . import pipeline, prices, scheduler
    if args.command == "run-once":
        symbols = args.symbols or prices.stock_universe(engine)[: args.limit]
        print(pipeline.nightly(engine, symbols=symbols))
    elif args.command == "serve":
        scheduler.serve(engine, args.hour, args.minute)
    else:
        from sqlalchemy import func, select
        from backend.app.db.schema import daily_bars, indicator_daily, worker_runs
        with engine.connect() as conn:
            print("stocks with prices:", conn.execute(select(func.count(func.distinct(daily_bars.c.symbol)))).scalar())
            print("latest price day:", conn.execute(select(func.max(daily_bars.c.day))).scalar())
            print("rsi rows:", conn.execute(select(func.count()).select_from(indicator_daily)).scalar())
            for row in conn.execute(select(worker_runs).order_by(worker_runs.c.started_at.desc()).limit(5)).mappings():
                print(dict(row))


if __name__ == "__main__":
    main()
