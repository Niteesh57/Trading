"""Stored indicators. RSI(14) is recalculated from the stored closes (Wilder smoothing needs the whole history)
and only days that are not stored yet are inserted, so the numbers match the chart."""
from sqlalchemy import select

from backend.app.assistant.tools.indicators import rsi
from backend.app.db.schema import daily_bars, indicator_daily

from .prices import _as_date

RSI_NAME = "rsi14"


def update_rsi(engine, symbols: list[str], period: int = 14) -> dict:
    name = f"rsi{period}"
    added = skipped = 0
    for symbol in symbols:
        with engine.begin() as conn:
            bars = conn.execute(select(daily_bars.c.day, daily_bars.c.close, daily_bars.c.adj_close)
                                .where(daily_bars.c.symbol == symbol).order_by(daily_bars.c.day)).all()
            if len(bars) <= period:
                skipped += 1
                continue
            closes = [adj if adj is not None else close for _, close, adj in bars]
            have = {_as_date(r[0]) for r in conn.execute(select(indicator_daily.c.day).where(
                indicator_daily.c.symbol == symbol, indicator_daily.c.indicator == name))}
            rows = [{"symbol": symbol, "day": _as_date(day), "indicator": name, "value": round(v, 4)}
                    for (day, _, _), v in zip(bars, rsi(closes, period)) if v is not None and _as_date(day) not in have]
            if rows:
                conn.execute(indicator_daily.insert(), rows)
                added += len(rows)
    return {"symbols": len(symbols), "rows": added, "skipped": skipped}
