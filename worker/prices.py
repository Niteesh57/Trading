"""Daily price top-up. Fetches only the days each batch is missing, so a computer that was off simply catches up."""
import logging
import time
from datetime import date, timedelta

import pandas as pd
from sqlalchemy import func, select

from backend.app.db.schema import daily_bars, stocks

log = logging.getLogger(__name__)
BACKFILL_START = date(2022, 1, 1)


def stock_universe(engine) -> list[str]:
    with engine.connect() as conn:
        rows = conn.execute(select(stocks.c.symbol).where(stocks.c.is_active == 1).order_by(stocks.c.symbol)).all()
    return [r[0] for r in rows]


def to_yahoo(symbol: str) -> str:
    return symbol.replace(".", "-")


def frame_to_bars(frame: pd.DataFrame, symbols: list[str]) -> dict[str, list[dict]]:
    """Turn a yfinance download (single or multi-symbol) into {symbol: [bar, ...]}. Symbols with no rows are omitted."""
    out: dict[str, list[dict]] = {}
    if frame is None or frame.empty:
        return out
    multi = isinstance(frame.columns, pd.MultiIndex)
    for symbol in symbols:
        key = to_yahoo(symbol)
        try:
            part = frame[key] if multi else frame
        except KeyError:
            continue
        part = part.dropna(subset=["Close"])
        bars = []
        for stamp, row in part.iterrows():
            bars.append({"symbol": symbol, "day": pd.Timestamp(stamp).date(), "open": _num(row.get("Open")),
                         "high": _num(row.get("High")), "low": _num(row.get("Low")), "close": float(row["Close"]),
                         "adj_close": _num(row.get("Adj Close")), "volume": _int(row.get("Volume"))})
        if bars:
            out[symbol] = bars
    return out


def _num(v):
    return None if v is None or pd.isna(v) else float(v)


def _int(v):
    return None if v is None or pd.isna(v) else int(v)


def yahoo_fetch(symbols: list[str], start: date) -> dict[str, list[dict]]:
    import yfinance as yf
    frame = yf.download([to_yahoo(s) for s in symbols], start=start.isoformat(), group_by="ticker", auto_adjust=False,
                        threads=True, progress=False)
    return frame_to_bars(frame, symbols)


def last_days(engine, symbols: list[str]) -> dict[str, date]:
    with engine.connect() as conn:
        rows = conn.execute(select(daily_bars.c.symbol, func.max(daily_bars.c.day)).where(daily_bars.c.symbol.in_(symbols))
                            .group_by(daily_bars.c.symbol)).all()
    return {s: _as_date(d) for s, d in rows}


def _as_date(value) -> date:
    return value if isinstance(value, date) and not hasattr(value, "hour") else date.fromisoformat(str(value)[:10])


def store(engine, bars_by_symbol: dict[str, list[dict]]) -> int:
    """Insert bars that are not stored yet. Existing days are never overwritten."""
    inserted = 0
    for symbol, bars in bars_by_symbol.items():
        if not bars:
            continue
        first = min(b["day"] for b in bars)
        with engine.begin() as conn:
            have = {_as_date(r[0]) for r in conn.execute(select(daily_bars.c.day).where(daily_bars.c.symbol == symbol,
                                                                                         daily_bars.c.day >= first))}
            fresh = [b for b in bars if b["day"] not in have]
            if fresh:
                conn.execute(daily_bars.insert(), fresh)
                inserted += len(fresh)
    return inserted


def top_up(engine, *, symbols: list[str] | None = None, fetch=yahoo_fetch, batch_size: int = 100, pause: float = 2.0,
           today: date | None = None, sleep=time.sleep) -> dict:
    today = today or date.today()
    symbols = symbols if symbols is not None else stock_universe(engine)
    stats = {"total": len(symbols), "done": 0, "failed": [], "no_data": [], "rows": 0, "data_through": None}
    latest = None
    for i in range(0, len(symbols), batch_size):
        batch = symbols[i:i + batch_size]
        seen = last_days(engine, batch)
        start = min(((seen[s] + timedelta(days=1)) if s in seen else BACKFILL_START) for s in batch)
        if start > today:
            stats["done"] += len(batch)
            continue
        try:
            got = fetch(batch, start)
        except Exception as err:  # one bad batch must not stop the night
            log.warning("batch %s failed: %s", i // batch_size, err)
            stats["failed"] += batch
            continue
        stats["rows"] += store(engine, got)
        stats["no_data"] += [s for s in batch if not got.get(s) and s not in seen]
        stats["done"] += len(batch)
        for bars in filter(None, got.values()):
            top = max(b["day"] for b in bars)
            latest = top if latest is None or top > latest else latest
        if i + batch_size < len(symbols):
            sleep(pause)
    stats["data_through"] = latest
    return stats
