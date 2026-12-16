"""Daily closes for many stocks: stored data first (worker project), then live batch downloads, with a short cache."""
import time
from datetime import date
from typing import Callable

import pandas as pd

from .base import report

_CACHE: dict[str, tuple[float, list[tuple[date, float]]]] = {}
CACHE_SECONDS = 15 * 60
BATCH = 50


def _download(symbols: list[str], period: str):
    import yfinance as yf
    return yf.download([s.replace(".", "-") for s in symbols], period=period, interval="1d", group_by="ticker",
                       auto_adjust=True, threads=True, progress=False)


def _engine():
    from ...db.database import get_engine
    return get_engine()


def parse_closes(frame: pd.DataFrame, symbols: list[str]) -> dict[str, list[tuple[date, float]]]:
    out = {}
    if frame is None or frame.empty:
        return out
    multi = isinstance(frame.columns, pd.MultiIndex)
    for symbol in symbols:
        try:
            part = frame[symbol.replace(".", "-")] if multi else frame
            series = part["Close"].dropna()
        except KeyError:
            continue
        points = [(pd.Timestamp(i).date(), float(v)) for i, v in series.items() if v > 0]
        if points:
            out[symbol] = points
    return out


def stored_closes(symbols: list[str], min_bars: int) -> dict[str, list[tuple[date, float]]]:
    """Closes from the worker's daily_bars table, only for stocks with enough recent history."""
    try:
        from sqlalchemy import select
        from ...db.schema import daily_bars
        out = {}
        with _engine().connect() as conn:
            for i in range(0, len(symbols), 200):
                chunk = symbols[i:i + 200]
                rows = conn.execute(select(daily_bars.c.symbol, daily_bars.c.day, daily_bars.c.close, daily_bars.c.adj_close)
                                    .where(daily_bars.c.symbol.in_(chunk)).order_by(daily_bars.c.symbol, daily_bars.c.day)).all()
                for symbol, day, close, adj in rows:
                    value = adj if adj is not None else close
                    out.setdefault(symbol, []).append((day if isinstance(day, date) else date.fromisoformat(str(day)[:10]), float(value)))
        today = date.today()
        return {s: pts for s, pts in out.items() if len(pts) >= min_bars and (today - pts[-1][0]).days <= 6}
    except Exception:
        return {}


def get_closes(symbols: list[str], min_bars: int, period: str = "2y", download: Callable = None, now: Callable = time.monotonic):
    """Returns ({symbol: [(day, close), ...]}, source_label, [symbols that failed])."""
    download = download or _download
    symbols = list(dict.fromkeys(symbols))
    total = len(symbols)
    found = stored_closes(symbols, min_bars)
    cached = 0
    for s in symbols:
        hit = _CACHE.get(s)
        if s not in found and hit and hit[0] > now() and len(hit[1]) >= min_bars:
            found[s] = hit[1]
            cached += 1
    need = [s for s in symbols if s not in found]
    stored = len(found) - cached
    report(len(found), total, f"{stored} from stored data, {cached} cached; downloading {len(need)}" if need else "Using stored data")
    failed = []
    for i in range(0, len(need), BATCH):
        batch = need[i:i + BATCH]
        try:
            got = parse_closes(download(batch, period), batch)
        except Exception:
            got = {}
        for s in batch:
            if s in got and len(got[s]) >= min_bars:
                found[s] = got[s]
                _CACHE[s] = (now() + CACHE_SECONDS, got[s])
            else:
                failed.append(s)
        report(len(found), total, f"Downloaded {min(i + BATCH, len(need))} of {len(need)} stocks")
    source = "Stored daily bars" if not need and not cached else "Yahoo Finance adjusted daily closes (delayed)"
    return found, source, failed


# ---------------------------------------------------------------- full daily bars (OHLCV)
_BAR_CACHE: dict[str, tuple[float, list[dict]]] = {}


def parse_bars(frame: pd.DataFrame, symbols: list[str]) -> dict[str, list[dict]]:
    """{symbol: [{day, open, high, low, close, volume}, ...]} from a yfinance download (adjusted prices)."""
    out = {}
    if frame is None or frame.empty:
        return out
    multi = isinstance(frame.columns, pd.MultiIndex)
    for symbol in symbols:
        try:
            part = frame[symbol.replace(".", "-")] if multi else frame
            part = part.dropna(subset=["Close"])
        except KeyError:
            continue
        bars = []
        for i, row in part.iterrows():
            close = float(row["Close"])
            if close <= 0:
                continue
            get = lambda k: float(row[k]) if k in row and pd.notna(row[k]) else None  # noqa: E731
            bars.append({"day": pd.Timestamp(i).date(), "open": get("Open"), "high": get("High"), "low": get("Low"),
                         "close": close, "volume": get("Volume")})
        if bars:
            out[symbol] = bars
    return out


def stored_bars(symbols: list[str], min_bars: int) -> dict[str, list[dict]]:
    """Bars from the worker's daily_bars table (adjusted close when present), only for stocks with recent history."""
    try:
        from sqlalchemy import select
        from ...db.schema import daily_bars as t
        out: dict[str, list[dict]] = {}
        with _engine().connect() as conn:
            for i in range(0, len(symbols), 200):
                chunk = symbols[i:i + 200]
                rows = conn.execute(select(t.c.symbol, t.c.day, t.c.open, t.c.high, t.c.low, t.c.close, t.c.adj_close, t.c.volume)
                                    .where(t.c.symbol.in_(chunk)).order_by(t.c.symbol, t.c.day)).all()
                for symbol, day, o, h, lo, close, adj, vol in rows:
                    ratio = (adj / close) if adj and close else 1.0
                    scale = lambda v: float(v) * ratio if v is not None else None  # noqa: E731
                    out.setdefault(symbol, []).append({
                        "day": day if isinstance(day, date) else date.fromisoformat(str(day)[:10]),
                        "open": scale(o), "high": scale(h), "low": scale(lo), "close": float(adj if adj is not None else close),
                        "volume": float(vol) if vol is not None else None})
        today = date.today()
        return {s: b for s, b in out.items() if len(b) >= min_bars and (today - b[-1]["day"]).days <= 6}
    except Exception:
        return {}


def get_bars(symbols: list[str], min_bars: int, period: str = "2y", download: Callable = None, now: Callable = time.monotonic):
    """Like get_closes, with open/high/low/volume too. Returns ({symbol: bars}, source_label, failed_symbols)."""
    download = download or _download
    symbols = list(dict.fromkeys(symbols))
    total = len(symbols)
    found = stored_bars(symbols, min_bars)
    for s in symbols:
        hit = _BAR_CACHE.get(s)
        if s not in found and hit and hit[0] > now() and len(hit[1]) >= min_bars:
            found[s] = hit[1]
    need = [s for s in symbols if s not in found]
    report(len(found), total, f"{len(found)} ready; downloading {len(need)}" if need else "Using stored data")
    failed = []
    for i in range(0, len(need), BATCH):
        batch = need[i:i + BATCH]
        try:
            got = parse_bars(download(batch, period), batch)
        except Exception:
            got = {}
        for s in batch:
            if s in got and len(got[s]) >= min_bars:
                found[s] = got[s]
                _BAR_CACHE[s] = (now() + CACHE_SECONDS, got[s])
            else:
                failed.append(s)
        report(len(found), total, f"Downloaded {min(i + BATCH, len(need))} of {len(need)} stocks")
    source = "Stored daily bars" if not need else "Yahoo Finance adjusted daily bars (delayed)"
    return found, source, failed
