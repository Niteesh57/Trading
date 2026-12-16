"""Live data tools (Phase 2): market movers, gap scan, indicator values.

Service modules are imported inside small accessor functions so this file loads without the market
libraries and tests can replace the accessors.
"""
from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import Field, StringConstraints

from . import indicators
from .base import Column, Series, ToolError, ToolInput, ToolResult, now_iso, register

Symbol = Annotated[str, StringConstraints(to_upper=True, pattern=r"^[A-Za-z0-9^][A-Za-z0-9.^=-]{0,23}$")]
INDEX_IDS = {"sp500": "SP500", "nasdaq100": "NASDAQ100", "djia": "DJIA"}


def _screener():
    from ...services import screener_service
    return screener_service


def _scanner():
    from ...services import scanner_service
    return scanner_service


def _history():
    from ...services import yfinance_service
    return yfinance_service.get_ticker_history


def _index_symbols(index_id: str) -> set[str]:
    from ...db import database
    data = database.get_index_constituents(index_id, limit=1000)
    return {str(r.get("symbol", "")).upper() for r in data.get("constituents", [])}


def _index_members(index_id: str) -> dict[str, str]:
    from ...db import database
    data = database.get_index_constituents(index_id, limit=1000)
    return {str(r.get("symbol", "")).upper(): r.get("company_name") or "" for r in data.get("constituents", []) if r.get("symbol")}


def _day(value) -> str:
    if isinstance(value, str) and value.isdigit():
        value = int(value)
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, timezone.utc).strftime("%Y-%m-%d")
    return str(value)[:10]


# ---------------------------------------------------------------- market_movers
class MoversInput(ToolInput):
    direction: Literal["gainers", "losers", "both"] = "both"
    count: int = Field(default=10, ge=1, le=25)
    universe: Literal["all", "sp500", "nasdaq100", "djia"] = "all"
    min_price: float = Field(default=0, ge=0)
    min_market_cap: float = Field(default=0, ge=0)


@register("market_movers", "Biggest gainers and losers",
          "Today's biggest US stock gainers and/or losers by percent change. Use for 'top gainers', "
          "'biggest losers', 'stocks going badly down'. Optionally limit to the S&P 500, Nasdaq-100 or Dow.",
          MoversInput)
def market_movers(p: MoversInput) -> ToolResult:
    wide = p.universe != "all"
    data = _screener().get_market_movers(count=100 if wide else max(p.count, 10))
    allowed = _index_symbols(INDEX_IDS[p.universe]) if wide else None

    def pick(rows, descending):
        rows = [r for r in rows if (allowed is None or r["symbol"] in allowed)
                and (r.get("current_price") or 0) >= p.min_price
                and (r.get("market_cap") or 0) >= p.min_market_cap]
        rows.sort(key=lambda r: r.get("price_change_pct") or 0, reverse=descending)
        return rows[:p.count]

    chosen = []
    if p.direction in ("gainers", "both"):
        chosen += [("gainer", r) for r in pick(data.get("gainers", []), True)]
    if p.direction in ("losers", "both"):
        chosen += [("loser", r) for r in pick(data.get("losers", []), False)]
    rows = [{"symbol": r["symbol"], "name": r.get("name"), "side": side, "price": r.get("current_price"),
             "change_pct": r.get("price_change_pct"), "volume": r.get("volume"), "market_cap": r.get("market_cap")}
            for side, r in chosen]
    facts = []
    for side, label in (("gainer", "Top gainer"), ("loser", "Biggest loser")):
        first = next((r for r in rows if r["side"] == side), None)
        if first:
            facts.append(f"{label}: {first['symbol']} {first['change_pct']:+.2f}% at {first['price']:,.2f}.")
    notes = ["Yahoo's screen only includes stocks priced at $5 or more with a market cap of $2B or more."]
    if wide:
        notes.append(f"Filtered to {p.universe.upper()} members from Yahoo's top 100 gainers and losers, so fewer than {p.count} rows can appear.")
    if not rows:
        notes.append("No stocks matched. The data provider may be unavailable or the filters too strict.")
    return ToolResult(
        tool="market_movers", title="Market movers", inputs=p.model_dump(), rows=rows, facts=facts, notes=notes,
        columns=[Column(key="symbol", label="Symbol"), Column(key="name", label="Name"), Column(key="side", label="Side"),
                 Column(key="price", label="Price", unit="USD"), Column(key="change_pct", label="Change", unit="%"),
                 Column(key="volume", label="Volume"), Column(key="market_cap", label="Market cap", unit="USD")],
        source="Yahoo Finance screener (delayed)", as_of=now_iso())


# -------------------------------------------------------------------- gap_scan
class GapInput(ToolInput):
    direction: Literal["up", "down"] = "up"
    min_gap_pct: float = Field(default=1.0, ge=0, le=100)
    count: int = Field(default=10, ge=1, le=25)


@register("gap_scan", "Gap-up and gap-down stocks",
          "Stocks that opened above (gap up) or below (gap down) yesterday's close, with relative volume, "
          "VWAP position and opening-range status. Covers the scanner's watch list of momentum stocks.",
          GapInput)
def gap_scan(p: GapInput) -> ToolResult:
    payload = _scanner().get_morning_scanner_data(limit=200)
    if payload.get("error") and not payload.get("stocks"):
        raise ToolError(f"The scanner data is unavailable right now: {payload['error']}", 503)
    sign = 1 if p.direction == "up" else -1
    found = [s for s in payload.get("stocks", []) if sign * (s.get("gap_pct") or 0) >= p.min_gap_pct]
    found.sort(key=lambda s: sign * (s.get("gap_pct") or 0), reverse=True)
    rows = [{"symbol": s["symbol"], "name": s.get("name"), "gap_pct": s.get("gap_pct"), "price": s.get("current_price"),
             "change_pct": s.get("price_change_pct"), "rvol": s.get("rvol"),
             "vwap_position_pct": s.get("vwap_position_pct"), "orb_status": s.get("orb_status"),
             "momentum_score": s.get("momentum_score")} for s in found[:p.count]]
    facts = [f"{len(found)} of {payload.get('total_scanned', 0)} scanned stocks gapped {p.direction} by at least {p.min_gap_pct:g}%."]
    if rows:
        facts.append(f"Largest gap {p.direction}: {rows[0]['symbol']} {rows[0]['gap_pct']:+.2f}%.")
    return ToolResult(
        tool="gap_scan", title=f"Gap-{p.direction} stocks", inputs=p.model_dump(), rows=rows, facts=facts,
        notes=["Covers the scanner's watch list (momentum names plus the largest companies), not every US stock."],
        columns=[Column(key="symbol", label="Symbol"), Column(key="name", label="Name"),
                 Column(key="gap_pct", label="Gap", unit="%"), Column(key="price", label="Price", unit="USD"),
                 Column(key="change_pct", label="Change", unit="%"), Column(key="rvol", label="Relative volume", unit="x"),
                 Column(key="vwap_position_pct", label="Vs VWAP", unit="%"), Column(key="orb_status", label="Opening range"),
                 Column(key="momentum_score", label="Momentum score")],
        source="Yahoo Finance 1-minute bars via the morning scanner", as_of=now_iso())


# ------------------------------------------------------------- indicator_values
class IndicatorInput(ToolInput):
    symbols: list[Symbol] = Field(min_length=1, max_length=10)
    indicator: Literal["rsi", "sma", "ema"] = "rsi"
    period: int = Field(default=14, ge=2, le=200)
    bars: int = Field(default=15, ge=1, le=50)
    interval: Literal["1d"] = "1d"


@register("indicator_values", "Latest indicator values",
          "The last N daily values of RSI, SMA or EMA for up to 10 stocks (for example 'latest 15 RSI values for AAPL'). "
          "RSI uses the same Wilder method as the chart. Daily bars only.",
          IndicatorInput)
def indicator_values(p: IndicatorInput) -> ToolResult:
    history = _history()
    compute = {"rsi": indicators.rsi, "sma": indicators.sma, "ema": indicators.ema}[p.indicator]
    label = f"{p.indicator.upper()}({p.period})"
    window = "2y" if p.period > 100 else "1y"
    rows, series, facts, notes = [], [], [], []
    for symbol in dict.fromkeys(p.symbols):
        try:
            candles = [c for c in history(symbol, period=window, interval="1d", adjusted=True).get("candles", [])
                       if isinstance(c.get("close"), (int, float))]
        except Exception:
            candles = []
        if len(candles) < p.period + p.bars:
            notes.append(f"{symbol}: not enough daily history ({len(candles)} bars) for {label}.")
            continue
        values = compute([c["close"] for c in candles], p.period)
        tail = [(c, v) for c, v in zip(candles, values) if v is not None][-p.bars:]
        points = [{"date": _day(c["time"]), "value": round(v, 2)} for c, v in tail]
        series.append(Series(name=symbol, points=points))
        rows += [{"symbol": symbol, "date": pt["date"], "value": pt["value"]} for pt in reversed(points)]
        if tail:
            last = points[-1]
            status = f" ({indicators.rsi_label(last['value'])})" if p.indicator == "rsi" else ""
            facts.append(f"{symbol} {label} on {last['date']}: {last['value']:.2f}{status}.")
    if not rows and not notes:
        notes.append("No data returned.")
    return ToolResult(
        tool="indicator_values", title=f"{label} values", inputs=p.model_dump(), rows=rows, series=series,
        facts=facts, notes=notes,
        columns=[Column(key="symbol", label="Symbol"), Column(key="date", label="Date"),
                 Column(key="value", label=label)],
        source="Yahoo Finance adjusted daily bars (delayed)", as_of=now_iso())
