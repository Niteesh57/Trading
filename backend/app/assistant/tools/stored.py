"""Tools that read data the worker project stores (Phase 3): screens over every stock's latest RSI."""
from typing import Literal

from pydantic import Field

from .base import Column, ToolError, ToolInput, ToolResult, now_iso, register
from .live import INDEX_IDS, _index_symbols

RSI_PERIOD = 14


def _engine():
    from ...db.database import get_engine
    return get_engine()


class ScreenInput(ToolInput):
    sort: Literal["lowest", "highest"] = "lowest"
    threshold: float | None = Field(default=None, ge=0, le=100)
    universe: Literal["all", "sp500", "nasdaq100", "djia"] = "all"
    limit: int = Field(default=15, ge=1, le=50)


@register("indicator_screen", "RSI screen across stocks",
          "Stocks ranked by their latest daily RSI(14), from stored data covering every US stock. Use for "
          "'15 stocks with the lowest RSI', 'which S&P 500 stocks have RSI under 30', 'most overbought stocks'. "
          "sort=lowest with threshold 30 means RSI at or below 30; sort=highest with threshold 70 means RSI at or above 70.",
          ScreenInput)
def indicator_screen(p: ScreenInput) -> ToolResult:
    from sqlalchemy import bindparam, text
    name = f"rsi{RSI_PERIOD}"
    low = p.sort == "lowest"
    where, args = ["i.indicator = :ind", "i.day = :day"], {"ind": name}
    if p.threshold is not None:
        where.append("i.value <= :t" if low else "i.value >= :t")
        args["t"] = p.threshold
    members = None
    if p.universe != "all":
        members = sorted(_index_symbols(INDEX_IDS[p.universe]))
        where.append("i.symbol IN :syms")
    clause = " AND ".join(where)
    with _engine().connect() as conn:
        day = conn.execute(text("SELECT MAX(day) FROM indicator_daily WHERE indicator = :ind"), {"ind": name}).scalar()
        if day is None:
            raise ToolError("No stored RSI data yet. Start the worker project (python -m worker run-once) to fill it.", 503)
        args["day"] = day

        def bind(sql):
            query = text(sql)
            return query.bindparams(bindparam("syms", expanding=True)) if members is not None else query

        if members is not None:
            args["syms"] = members
        total = conn.execute(bind(f"SELECT COUNT(*) FROM indicator_daily i WHERE {clause}"), args).scalar()
        found = conn.execute(bind(
            f"SELECT i.symbol, i.value, s.name FROM indicator_daily i LEFT JOIN stocks s ON s.symbol = i.symbol "
            f"WHERE {clause} ORDER BY i.value {'ASC' if low else 'DESC'}, i.symbol LIMIT :n"), {**args, "n": p.limit}).all()
    as_of = str(day)[:10]
    rows = [{"symbol": r[0], "name": r[2], "rsi": round(r[1], 2), "date": as_of} for r in found]
    scope = "US stocks" if p.universe == "all" else p.universe.upper() + " members"
    facts = []
    if p.threshold is not None:
        facts.append(f"{total} {scope} have RSI(14) {'at or below' if low else 'at or above'} {p.threshold:g} on {as_of}.")
    if rows:
        facts.append(f"{'Lowest' if low else 'Highest'} RSI(14): {rows[0]['symbol']} at {rows[0]['rsi']:.2f}.")
    return ToolResult(
        tool="indicator_screen", title=f"{'Lowest' if low else 'Highest'} RSI(14), {scope}", inputs=p.model_dump(),
        rows=rows, facts=facts,
        notes=[] if rows else ["No stocks matched on the latest stored day."],
        columns=[Column(key="symbol", label="Symbol"), Column(key="name", label="Name"),
                 Column(key="rsi", label="RSI(14)"), Column(key="date", label="As of")],
        source="Stored daily bars (worker project, Yahoo Finance)", as_of=f"market data through {as_of}")
