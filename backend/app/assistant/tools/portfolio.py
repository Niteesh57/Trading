"""The signed-in user's portfolio, read-only: positions, P&L and performance from the trades they entered on the
Portfolio page. These tools only ever read the current user's own rows and never create, edit or delete trades.
"""
from datetime import date, timedelta
from typing import Literal

from pydantic import Field, model_validator

from . import prices
from .base import Column, Series, Table, ToolError, ToolInput, ToolResult, current_user, now_iso, register
from .live import Symbol
from ...services import portfolio_service as svc

METHOD = ("Average cost method: buys add to the cost basis (including fees); a sell realises quantity x (sell price - "
          "average cost) - fees and does not change the average cost.")
EMPTY = "You have no trades yet. Add them on the Portfolio page (or import a CSV) and ask again."


# ---------------------------------------------------------------- accessors (replaced in tests)
def _trades(user_id: str) -> list[dict]:
    from ...repositories import portfolio_repository
    return portfolio_repository.list_trades(user_id)


def _bars(symbols: list[str], min_bars: int, period: str = "1mo"):
    return prices.get_bars(symbols, min_bars, period)


def _my_trades(symbol: str | None = None) -> list[dict]:
    user = current_user()
    trades = _trades(str(user["id"]))
    if not trades:
        raise ToolError(EMPTY, 404)
    if symbol:
        trades = [t for t in trades if t["symbol"] == symbol]
        if not trades:
            raise ToolError(f"You have no trades in {symbol}.", 404)
    return trades


def _quotes(symbols: list[str]) -> tuple[dict, str]:
    try:
        bars, source, _ = _bars(symbols, 2, "1mo")
    except Exception:
        return {}, "Prices unavailable"
    return svc.quotes_from_bars(bars), source


def _r(v, n=2):
    return round(v, n) if isinstance(v, (int, float)) else None


def _money(v):
    return "n/a" if v is None else f"{'-' if v < 0 else ''}${abs(v):,.2f}"


def _missing_note(missing: list[str]) -> list[str]:
    if not missing:
        return []
    return [f"No current price for {', '.join(missing)}: market value and unrealised P&L for "
            f"{'it' if len(missing) == 1 else 'them'} are left blank and excluded from totals."]


# ---------------------------------------------------------------- my_positions
class PositionsInput(ToolInput):
    symbol: Symbol | None = None
    include_closed: bool = False


@register("my_positions", "My positions",
          "The signed-in user's own open positions from the trades they recorded on the Portfolio page: quantity, average "
          "cost, current price, market value, unrealised P&L, today's change and allocation. Use for 'what do I own', "
          "'my positions', 'how much NVDA do I have', 'my biggest holding'. Read-only.", PositionsInput)
def my_positions(p: PositionsInput) -> ToolResult:
    trades = _my_trades(p.symbol)
    quotes, source = _quotes(sorted({t["symbol"] for t in trades}))
    val = svc.valuation(trades, quotes)
    rows = [r for r in val["rows"] if r["open"] or p.include_closed]
    if not rows:
        raise ToolError("You have no open positions. Ask for my_pnl to see realised P&L from closed trades.", 404)
    rows.sort(key=lambda r: -(r["market_value"] or 0))
    out = [{"symbol": r["symbol"], "quantity": _r(r["quantity"], 4), "avg_cost": _r(r["avg_cost"]), "price": _r(r["price"]),
            "market_value": _r(r["market_value"]), "cost_basis": _r(r["cost_basis"]), "unrealized_pnl": _r(r["unrealized_pnl"]),
            "unrealized_pct": _r(r["unrealized_pct"]), "day_change": _r(r["day_change"]), "allocation_pct": _r(r["allocation_pct"])}
           for r in rows]
    t = val["totals"]
    facts = [f"Market value: {_money(t['market_value'])}", f"Unrealised P&L: {_money(t['unrealized_pnl'])}",
             f"Today's change: {_money(t['day_change'])}", f"Open positions: {t['open_positions']}"]
    if out and out[0]["allocation_pct"] is not None:
        facts.append(f"Largest holding: {out[0]['symbol']} ({out[0]['allocation_pct']}% of value)")
    return ToolResult(
        tool="my_positions", title="My positions" + (f" · {p.symbol}" if p.symbol else ""), inputs=p.model_dump(mode="json"),
        rows=out, facts=facts,
        columns=[Column(key="symbol", label="Symbol"), Column(key="quantity", label="Shares"),
                 Column(key="avg_cost", label="Avg cost", unit="USD"), Column(key="price", label="Price", unit="USD"),
                 Column(key="market_value", label="Value", unit="USD"), Column(key="unrealized_pnl", label="Unrealised P&L", unit="USD"),
                 Column(key="unrealized_pct", label="Unrealised", unit="%"), Column(key="day_change", label="Today", unit="USD"),
                 Column(key="allocation_pct", label="Allocation", unit="%")],
        notes=[METHOD, "Prices are the latest daily closes (delayed)."] + _missing_note(val["missing_prices"]) + val["problems"],
        source=f"Your trades (Portfolio page) · {source}", as_of=now_iso())


# ---------------------------------------------------------------- my_pnl
PnlPeriod = Literal["all", "today", "1w", "1m", "3m", "ytd", "1y", "custom"]


class PnlInput(ToolInput):
    period: PnlPeriod = "all"
    start_date: date | None = None
    end_date: date | None = None
    symbol: Symbol | None = None

    @model_validator(mode="after")
    def _custom(self):
        if self.period == "custom" and not self.start_date:
            raise ValueError("A custom period needs start_date.")
        return self


def _period_start(period: str, start: date | None, today: date) -> date | None:
    if period == "all":
        return None
    if period == "custom":
        return start
    if period == "ytd":
        return date(today.year, 1, 1)
    return today - timedelta(days={"today": 0, "1w": 7, "1m": 30, "3m": 91, "1y": 365}[period])


@register("my_pnl", "My profit and loss",
          "The signed-in user's own P&L from their recorded trades: realised (closed sells), unrealised (open positions at the "
          "latest price), total, per symbol, today's change, allocation and best/worst holdings. Optional period "
          "(all, today, 1w, 1m, 3m, ytd, 1y, custom dates; the period filters realised P&L) and symbol. Use for 'what is my "
          "P&L', 'how much did I make this year', 'my best and worst stocks', 'did I make money on TSLA'. Read-only.",
          PnlInput)
def my_pnl(p: PnlInput) -> ToolResult:
    trades = _my_trades(p.symbol)
    quotes, source = _quotes(sorted({t["symbol"] for t in trades}))
    val = svc.valuation(trades, quotes)
    today = date.today()
    start, end = _period_start(p.period, p.start_date, today), p.end_date or today
    events = [e for e in val["realized"] if (start is None or e["day"] >= start) and e["day"] <= end]
    realized_by = {}
    for e in events:
        realized_by[e["symbol"]] = realized_by.get(e["symbol"], 0.0) + e["pnl"]
    rows = []
    for r in val["rows"]:
        realized = realized_by.get(r["symbol"], 0.0)
        if not r["open"] and not realized and p.period != "all":
            continue
        rows.append({"symbol": r["symbol"], "status": "open" if r["open"] else "closed", "quantity": _r(r["quantity"], 4),
                     "realized_pnl": _r(realized), "unrealized_pnl": _r(r["unrealized_pnl"]),
                     "total_pnl": _r(realized + (r["unrealized_pnl"] or 0)), "unrealized_pct": _r(r["unrealized_pct"]),
                     "day_change": _r(r["day_change"]), "allocation_pct": _r(r["allocation_pct"])})
    rows.sort(key=lambda r: -(r["total_pnl"] or 0))
    t = val["totals"]
    realized_total = sum(realized_by.values())
    label = {"all": "all time", "today": "today", "1w": "last week", "1m": "last month", "3m": "last 3 months", "ytd": "year to date",
             "1y": "last year", "custom": f"{p.start_date} to {end}"}[p.period]
    facts = [f"Realised P&L ({label}): {_money(realized_total)}", f"Unrealised P&L (now): {_money(t['unrealized_pnl'])}",
             f"Total: {_money(realized_total + t['unrealized_pnl'])}", f"Today's change: {_money(t['day_change'])}"]
    ranked = [r for r in rows if r["total_pnl"] is not None]
    if len(ranked) > 1:
        facts += [f"Best: {ranked[0]['symbol']} ({_money(ranked[0]['total_pnl'])})", f"Worst: {ranked[-1]['symbol']} ({_money(ranked[-1]['total_pnl'])})"]
    sells = [{"day": e["day"].isoformat(), "symbol": e["symbol"], "quantity": _r(e["quantity"], 4), "price": _r(e["price"]),
              "avg_cost": _r(e["avg_cost"]), "pnl": _r(e["pnl"])} for e in sorted(events, key=lambda e: e["day"], reverse=True)]
    tables = [Table(title=f"Realised sells ({label})", rows=sells,
                    columns=[Column(key="day", label="Date"), Column(key="symbol", label="Symbol"), Column(key="quantity", label="Shares"),
                             Column(key="price", label="Sell price", unit="USD"), Column(key="avg_cost", label="Avg cost", unit="USD"),
                             Column(key="pnl", label="Realised P&L", unit="USD")])] if sells else []
    notes = [METHOD, "Unrealised P&L uses the latest daily close (delayed) and is shown as of now; the period filters realised P&L."]
    return ToolResult(
        tool="my_pnl", title=f"My P&L · {label}" + (f" · {p.symbol}" if p.symbol else ""), inputs=p.model_dump(mode="json"),
        rows=rows, facts=facts, tables=tables,
        columns=[Column(key="symbol", label="Symbol"), Column(key="status", label="Status"), Column(key="quantity", label="Shares"),
                 Column(key="realized_pnl", label="Realised", unit="USD"), Column(key="unrealized_pnl", label="Unrealised", unit="USD"),
                 Column(key="total_pnl", label="Total P&L", unit="USD"), Column(key="unrealized_pct", label="Open return", unit="%"),
                 Column(key="day_change", label="Today", unit="USD"), Column(key="allocation_pct", label="Allocation", unit="%")],
        notes=notes + _missing_note(val["missing_prices"]) + val["problems"],
        source=f"Your trades (Portfolio page) · {source}", as_of=now_iso())


# ---------------------------------------------------------------- portfolio_performance
class PerformanceInput(ToolInput):
    benchmark: Symbol = "SPY"


def _history_period(first: date, today: date) -> str:
    days = (today - first).days
    return "1y" if days < 330 else "2y" if days < 700 else "5y" if days < 1800 else "max"


def performance(trades: list[dict], bars: dict[str, list[dict]], benchmark: str) -> dict:
    """Daily value, net invested and a time-weighted return index (100 at the first trade day) next to the benchmark.
    Cash flows: a buy adds money (quantity x price + fees), a sell takes it out (quantity x price - fees)."""
    first = min(svc._day(t["traded_at"]) for t in trades)
    days = sorted({b["day"] for s, bs in bars.items() if s != benchmark for b in bs if b["day"] >= first})
    if not days:
        return {"points": [], "missing": []}
    closes = {s: {b["day"]: b["close"] for b in bs} for s, bs in bars.items()}
    held: dict[str, float] = {}
    last_px: dict[str, float] = {}
    ordered = sorted(trades, key=lambda t: svc._day(t["traded_at"]))
    i, prev_value, index, invested = 0, None, 100.0, 0.0
    bench_start, points, missing = None, [], set()
    for d in days:
        flow = 0.0
        while i < len(ordered) and svc._day(ordered[i]["traded_at"]) <= d:
            t = ordered[i]
            q, px, fee = float(t["quantity"]), float(t["price"]), float(t.get("fees") or 0)
            if t["side"] == "buy":
                held[t["symbol"]] = held.get(t["symbol"], 0.0) + q
                flow += q * px + fee
            else:
                q = min(q, held.get(t["symbol"], 0.0))
                held[t["symbol"]] = held.get(t["symbol"], 0.0) - q
                flow -= q * px - fee
            i += 1
        value = 0.0
        for s, q in held.items():
            if q <= svc.EPS:
                continue
            px = closes.get(s, {}).get(d, last_px.get(s))
            if px is None:
                missing.add(s)
                continue
            last_px[s] = px
            value += q * px
        invested += flow
        if prev_value:
            index *= (value - flow) / prev_value
        prev_value = value if value > 0 else None  # fully in cash: the index stays flat until the next buy
        bench = closes.get(benchmark, {}).get(d)
        if bench is not None and bench_start is None:
            bench_start = bench
        points.append({"day": d, "value": value, "invested": invested, "pnl": value - invested, "index": index,
                       "bench": bench / bench_start * 100 if bench is not None and bench_start else None})
    return {"points": points, "missing": sorted(missing)}


@register("portfolio_performance", "My portfolio performance vs a benchmark",
          "The signed-in user's portfolio over time from their recorded trades: daily value, money invested, P&L and a "
          "time-weighted return compared with SPY (or another benchmark). Use for 'how has my portfolio done', 'am I beating "
          "the market', 'my portfolio vs SPY'. Read-only.", PerformanceInput)
def portfolio_performance(p: PerformanceInput) -> ToolResult:
    trades = _my_trades()
    today = date.today()
    first = min(svc._day(t["traded_at"]) for t in trades)
    symbols = sorted({t["symbol"] for t in trades})
    bars, source, failed = _bars(symbols + [p.benchmark], 2, _history_period(first, today))
    perf = performance(trades, bars, p.benchmark)
    pts = perf["points"]
    if not pts:
        raise ToolError("No price history could be loaded for your holdings right now. Try again in a minute.", 503)
    last = pts[-1]
    port_ret, bench_ret = last["index"] - 100, (last["bench"] - 100) if last["bench"] is not None else None
    sample = [x for k, x in enumerate(pts) if k == len(pts) - 1 or x["day"].month != pts[k + 1]["day"].month]
    rows = [{"day": x["day"].isoformat(), "value": _r(x["value"]), "invested": _r(x["invested"]), "pnl": _r(x["pnl"]),
             "return_pct": _r(x["index"] - 100), "benchmark_pct": _r(x["bench"] - 100 if x["bench"] is not None else None)}
            for x in reversed(sample)]
    facts = [f"Portfolio return (time-weighted): {port_ret:+.2f}%",
             f"{p.benchmark} over the same days: {bench_ret:+.2f}%" if bench_ret is not None else f"{p.benchmark}: no data",
             f"Value now: {_money(last['value'])}", f"P&L (value minus net invested): {_money(last['pnl'])}",
             f"Since: {pts[0]['day'].isoformat()}"]
    series = [Series(name="Portfolio", points=[{"time": x["day"].isoformat(), "value": round(x["index"], 2)} for x in pts]),
              Series(name=p.benchmark, points=[{"time": x["day"].isoformat(), "value": round(x["bench"], 2)} for x in pts if x["bench"] is not None])]
    notes = ["Time-weighted return removes the effect of when money was added or taken out, so it compares fairly with the benchmark. "
             "Both start at 100 on your first trade day.",
             "History uses adjusted daily closes, so dividends are counted as growth; the value on a given day may differ slightly from your broker."]
    missing = sorted(set(perf["missing"]) | {s for s in failed if s != p.benchmark})
    if missing:
        notes.append(f"No price history for {', '.join(missing)}: those holdings are left out of the value on days without a price.")
    return ToolResult(
        tool="portfolio_performance", title=f"My portfolio vs {p.benchmark}", inputs=p.model_dump(mode="json"), rows=rows,
        series=series, facts=facts, notes=notes,
        columns=[Column(key="day", label="Month end"), Column(key="value", label="Value", unit="USD"),
                 Column(key="invested", label="Net invested", unit="USD"), Column(key="pnl", label="P&L", unit="USD"),
                 Column(key="return_pct", label="Portfolio", unit="%"), Column(key="benchmark_pct", label=p.benchmark, unit="%")],
        source=f"Your trades (Portfolio page) · {source}", as_of=now_iso())
