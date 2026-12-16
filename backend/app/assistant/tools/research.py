"""Single-stock research and personal/site data tools: stock snapshot (explain one stock), news, earnings and market
events, the user's watchlists, famous-investor holdings, and the published premium strategy rankings.

Personal data (watchlists) is read only for the signed-in user (base.current_user). Missing data is reported as a
note or a ToolError; numbers are never invented."""
from typing import Literal

from pydantic import Field, model_validator

from . import indicators, metrics, prices
from .base import Column, Series, Table, ToolError, ToolInput, ToolResult, current_user, now_iso, register
from .live import Symbol
from .market import _r, _watchlists


# ---------------------------------------------------------------- accessors (replaced in tests)
def _overview(symbol: str) -> dict:
    from ...services import yfinance_service
    return yfinance_service.get_ticker_overview(symbol)


def _ticker_news(symbol: str) -> list[dict]:
    from ...services import yfinance_service
    return yfinance_service.get_ticker_news(symbol).get("news", [])


def _market_news(category: str, limit: int) -> list[dict]:
    from ...services import news_service
    return news_service.get_paginated_market_news(category=category, page=1, limit=limit).get("items", [])


def _ticker_events(symbol: str) -> list[dict]:
    from ...services import calendar_service
    data = calendar_service.fetch_ticker_calendar(symbol)
    return data.get("upcoming_events", []) if isinstance(data, dict) else []


def _market_events(days: int) -> list[dict]:
    from ...services import calendar_service
    return calendar_service.fetch_market_calendar_events(days=days).get("all_events", [])


def _investors(query: str) -> list[dict]:
    from ...db import database
    return database.get_all_investors(query=query, limit=10).get("investors", [])


def _portfolio(investor_id: str) -> list[dict]:
    from ...db import database
    return database.get_investor_portfolio(investor_id)


def _holders_of(symbol: str) -> list[dict]:
    from ...db import database
    return database.query_all(
        "SELECT p.name, p.investor_type, h.shares, h.market_value, h.portfolio_pct, h.shares_change_pct, h.reported_date "
        "FROM investor_holdings h JOIN investor_profiles p ON p.investor_id = h.investor_id "
        "WHERE h.symbol = :s ORDER BY h.market_value DESC LIMIT 25", {"s": symbol})


def _rankings(strategy: str) -> dict:
    from ...db.database import get_engine
    from ...premium import rankings
    return rankings.read_rankings(get_engine(), strategy)


def _premium_strategies() -> list[str]:
    from ...premium import registry
    return list(registry.STRATEGIES)


def _bars(symbols: list[str], min_bars: int, period: str = "2y"):
    return prices.get_bars(symbols, min_bars, period)


def _safe(fn, *args, default=None):
    try:
        return fn(*args)
    except Exception:
        return default


def _num(v):
    return v if isinstance(v, (int, float)) else None


# ---------------------------------------------------------------- stock_snapshot
class SnapshotInput(ToolInput):
    symbol: Symbol
    include_news: bool = True


@register("stock_snapshot", "Explain one stock",
          "Everything the site knows about one stock in one card: price and day change, 1W/1M/3M/YTD/1Y returns, RSI(14), "
          "position vs SMA20/50/200 and EMA20, golden/death cross, 52-week range, relative volume, volatility, valuation "
          "(market cap, P/E, EPS, margins, dividend, beta), analyst target and rating, next earnings/dividend dates and the "
          "latest headlines, plus a 6-month price chart. Use for 'tell me about NVDA', 'explain AAPL', 'is TSLA overbought', "
          "'how is MSFT doing'.", SnapshotInput)
def stock_snapshot(p: SnapshotInput) -> ToolResult:
    s = p.symbol
    bars, source, _ = _bars([s], 30, "2y")
    b = bars.get(s)
    ov = _safe(_overview, s, default={}) or {}
    if not b and not ov.get("currentPrice"):
        raise ToolError(f"No data found for {s}. Check the symbol.", 404)
    rows, facts, notes, tables, series = [], [], [], [], []

    def add(metric, value, unit=None, note=""):
        if value is not None and value != "":
            rows.append({"metric": metric, "value": _r(value) if isinstance(value, float) else value, "unit": unit or "", "note": note})

    price = _num(ov.get("currentPrice"))
    if b:
        closes = [x["close"] for x in b]
        price = price or closes[-1]
        t = metrics.trend(closes)
        rsi = metrics.last(indicators.rsi(closes, 14))
        hi, lo = metrics.high_low(b)
        returns = {k: metrics.period_return(b, k) for k in ("1w", "1m", "3m", "ytd", "1y")}
        tables.append(Table(title="Returns", columns=[Column(key="period", label="Period"), Column(key="return_pct", label="Return", unit="%")],
                            rows=[{"period": metrics.PERIOD_LABELS[k], "return_pct": _r(v)} for k, v in returns.items() if v is not None]))
        add("RSI(14)", rsi, note=indicators.rsi_label(rsi))
        add("Vs SMA20", metrics.pct(t["sma20"], closes[-1]), "%")
        add("Vs SMA50", t["vs_sma50_pct"], "%", "above" if (t["vs_sma50_pct"] or 0) > 0 else "below")
        add("Vs SMA200", t["vs_sma200_pct"], "%", "above" if (t["vs_sma200_pct"] or 0) > 0 else "below")
        add("EMA20", t["ema20"], "USD")
        add("52-week high", hi, "USD", f"{metrics.pct(hi, closes[-1]):+.1f}% from high" if hi else "")
        add("52-week low", lo, "USD", f"{metrics.pct(lo, closes[-1]):+.1f}% from low" if lo else "")
        add("Relative volume (today / 20d)", metrics.relative_volume(b, 1, 20), "x")
        add("Volatility (1y, annualised)", metrics.volatility(closes[-253:]), "%")
        add("Max drawdown (1y)", metrics.max_drawdown(closes[-253:]), "%")
        if t["cross"]:
            add("Recent signal", t["cross"])
        if rsi is not None:
            facts.append(f"RSI(14): {rsi:.1f} ({indicators.rsi_label(rsi)}).")
        if returns["ytd"] is not None:
            facts.append(f"YTD: {returns['ytd']:+.2f}%.")
        if t["sma200"]:
            facts.append(f"Trend: {'above' if closes[-1] > t['sma200'] else 'below'} its 200-day average ({t['vs_sma200_pct']:+.1f}%).")
        recent = b[-126:]
        series.append(Series(name=s, points=[{"date": str(x["day"]), "value": round(x["close"], 2)} for x in recent]))
    else:
        notes.append("No daily price history was available, so returns and indicators are missing.")
    if ov:
        chg = _num(ov.get("priceChangePct"))
        if price:
            facts.insert(0, f"Price: ${price:,.2f}{f' ({chg:+.2f}% today)' if chg is not None else ''}.")
        add("Sector", ov.get("sector") if ov.get("sector") != "N/A" else None)
        add("Industry", ov.get("industry") if ov.get("industry") != "N/A" else None)
        add("Market cap", _num(ov.get("marketCap")), "USD")
        add("P/E (trailing)", _num(ov.get("trailingPE")))
        add("P/E (forward)", _num(ov.get("forwardPE")))
        add("EPS (trailing)", _num(ov.get("trailingEps")), "USD")
        add("Profit margin", _num(ov.get("profitMargins")) and ov["profitMargins"] * 100, "%")
        add("Dividend yield", _num(ov.get("dividendYield")), "%")
        add("Beta", _num(ov.get("beta")))
        target = _num(ov.get("targetMeanPrice"))
        if target and price:
            add("Analyst mean target", target, "USD", f"{metrics.pct(price, target):+.1f}% vs price · {ov.get('recommendationKey', '')} "
                f"({ov.get('numberOfAnalystOpinions') or '?'} analysts)")
    else:
        notes.append("Company fundamentals were not available right now.")
    events = _safe(_ticker_events, s, default=[]) or []
    if events:
        tables.append(Table(title="Upcoming events", columns=[Column(key="date", label="Date"), Column(key="badge", label="Event"),
                                                               Column(key="description", label="Details")],
                            rows=[{"date": e.get("date"), "badge": e.get("badge") or e.get("event_type"), "description": e.get("description", "")} for e in events[:6]]))
        nxt = next((e for e in events if e.get("event_type") == "earnings"), None)
        if nxt:
            facts.append(f"Next earnings: {nxt.get('date')}.")
    if p.include_news:
        news = _safe(_ticker_news, s, default=[]) or []
        if news:
            tables.append(Table(title="Latest headlines", columns=[Column(key="published_at", label="When"), Column(key="title", label="Headline"),
                                                                   Column(key="provider", label="Source")],
                                rows=[{"published_at": str(n.get("published_at", ""))[:16], "title": n.get("title"), "provider": n.get("provider")} for n in news[:6]]))
    name = ov.get("name") or ""
    summary = (ov.get("summary") or "").strip()
    if summary and not summary.startswith("Data temporarily offline"):
        notes.append(summary[:400] + ("…" if len(summary) > 400 else ""))
    notes.append("Indicators use adjusted daily closes. Fundamentals and analyst data: Yahoo Finance.")
    return ToolResult(
        tool="stock_snapshot", title=f"{s}{f' · {name}' if name and name != s else ''}", inputs=p.model_dump(), rows=rows,
        series=series, tables=tables, facts=facts[:6], notes=notes, source=f"{source}; Yahoo Finance overview", as_of=now_iso(),
        columns=[Column(key="metric", label="Metric"), Column(key="value", label="Value"), Column(key="unit", label="Unit"),
                 Column(key="note", label="Note")])


# ---------------------------------------------------------------- news
class NewsInput(ToolInput):
    symbol: Symbol | None = None
    category: Literal["general", "forex", "crypto", "merger"] = "general"
    limit: int = Field(default=10, ge=1, le=25)


@register("market_news", "News headlines",
          "Latest headlines for one stock (give symbol) or the general market (no symbol; category general, merger, forex, crypto). "
          "Use for 'news on TSLA', 'why is NVDA moving', 'what is happening in the market today'.", NewsInput)
def market_news(p: NewsInput) -> ToolResult:
    if p.symbol:
        items = [{"when": str(n.get("published_at", ""))[:16], "headline": n.get("title"), "source": n.get("provider"),
                  "summary": (n.get("summary") or "")[:220], "url": n.get("url")} for n in (_ticker_news(p.symbol) or [])[:p.limit]]
        title, source = f"News: {p.symbol}", "Yahoo Finance news"
    else:
        items = [{"when": n.get("time_ago") or "", "headline": n.get("headline"), "source": n.get("source"),
                  "summary": (n.get("summary") or "")[:220], "url": n.get("url"),
                  "symbols": ", ".join(n.get("related_symbols") or [])} for n in (_market_news(p.category, p.limit) or [])[:p.limit]]
        title, source = f"Market news ({p.category})", "Finnhub market news"
    if not items:
        raise ToolError("No news was found right now.", 404)
    columns = [Column(key="when", label="When"), Column(key="headline", label="Headline"), Column(key="source", label="Source")]
    if not p.symbol:
        columns.append(Column(key="symbols", label="Related"))
    columns.append(Column(key="summary", label="Summary"))
    return ToolResult(tool="market_news", title=title, inputs=p.model_dump(), rows=items, columns=columns,
                      facts=[f"{len(items)} headlines."], notes=["Headlines are quoted from the provider; open the source for the full story."],
                      source=source, as_of=now_iso())


# ---------------------------------------------------------------- events / earnings
class EventsInput(ToolInput):
    symbol: Symbol | None = None
    days: int = Field(default=7, ge=1, le=30)
    event_type: Literal["all", "earnings", "dividend", "economic", "split", "ipo"] = "earnings"
    limit: int = Field(default=30, ge=1, le=100)


@register("market_events", "Earnings and market calendar",
          "Upcoming earnings, dividends, splits, IPOs and economic events. With a symbol: that stock's next earnings and dividend "
          "dates. Without: the market calendar for the next N days (default earnings, 7 days). Use for 'who reports earnings this "
          "week', 'when does AAPL report', 'economic events tomorrow'.", EventsInput)
def market_events(p: EventsInput) -> ToolResult:
    if p.symbol:
        events = _ticker_events(p.symbol) or []
        title = f"Upcoming events: {p.symbol}"
    else:
        events = _market_events(p.days) or []
        title = f"{'All events' if p.event_type == 'all' else p.event_type.capitalize()} in the next {p.days} days"
    if p.event_type != "all":
        events = [e for e in events if e.get("event_type") == p.event_type]
    rows = [{"date": e.get("date") or e.get("event_date") or "", "symbol": e.get("symbol") or (p.symbol or ""),
             "name": e.get("company_name") or e.get("name") or "", "event": e.get("badge") or e.get("event_type") or "",
             "time": e.get("time") or "", "details": e.get("description") or e.get("title") or ""} for e in events[:p.limit]]
    if not rows:
        raise ToolError("No matching events were found in that window.", 404)
    return ToolResult(tool="market_events", title=title, inputs=p.model_dump(), rows=rows,
                      facts=[f"{len(events)} events found."], source="Yahoo Finance calendar (US Eastern dates)", as_of=now_iso(),
                      columns=[Column(key="date", label="Date"), Column(key="symbol", label="Symbol"), Column(key="name", label="Company"),
                               Column(key="event", label="Event"), Column(key="time", label="Time"), Column(key="details", label="Details")])


# ---------------------------------------------------------------- watchlist
class WatchlistInput(ToolInput):
    watchlist: str | None = Field(default=None, max_length=100)


@register("my_watchlist", "My watchlists",
          "The signed-in user's own watchlists with each stock's price, day change, 1M and YTD return, RSI(14) and trend. "
          "Use for 'how is my watchlist doing', 'which of my stocks is oversold', 'best performer in my watchlist'. "
          "Only the current user's data is read. There is no portfolio/positions data on this site.", WatchlistInput)
def my_watchlist(p: WatchlistInput) -> ToolResult:
    user = current_user()
    lists = _watchlists(str(user["id"]))
    if p.watchlist:
        lists = [w for w in lists if p.watchlist.lower() in str(w.get("name", "")).lower()]
    if not lists:
        raise ToolError("You have no watchlists yet." if not p.watchlist else f"No watchlist called '{p.watchlist}'.", 404)
    membership: dict[str, list[str]] = {}
    for w in lists:
        for sym in w.get("symbols") or []:
            membership.setdefault(str(sym).upper(), []).append(str(w.get("name", "")))
    if not membership:
        raise ToolError("Your watchlists are empty.", 404)
    bars, source, failed = _bars(list(membership), 30, "2y")
    rows = []
    for sym, in_lists in membership.items():
        b = bars.get(sym)
        row = {"symbol": sym, "watchlist": ", ".join(in_lists)}
        if b:
            closes = [x["close"] for x in b]
            t = metrics.trend(closes)
            row.update({"price": _r(closes[-1]), "change_pct": _r(metrics.pct(closes[-2], closes[-1])) if len(closes) > 1 else None,
                        "return_1m": _r(metrics.period_return(b, "1m")), "return_ytd": _r(metrics.period_return(b, "ytd")),
                        "rsi": _r(metrics.last(indicators.rsi(closes, 14)), 1), "vs_sma200_pct": _r(t["vs_sma200_pct"])})
        rows.append(row)
    priced = [r for r in rows if r.get("return_ytd") is not None]
    facts = [f"{len(rows)} stocks in {len(lists)} watchlist{'s' if len(lists) != 1 else ''}."]
    if priced:
        best = max(priced, key=lambda r: r["return_ytd"])
        worst = min(priced, key=lambda r: r["return_ytd"])
        facts += [f"Best YTD: {best['symbol']} {best['return_ytd']:+.2f}%.", f"Worst YTD: {worst['symbol']} {worst['return_ytd']:+.2f}%."]
    rows.sort(key=lambda r: -(r.get("change_pct") or -1e9))
    return ToolResult(tool="my_watchlist", title="Your watchlist" + (f" · {p.watchlist}" if p.watchlist else "s"), inputs=p.model_dump(),
                      rows=rows, facts=facts, notes=[f"No price history for: {', '.join(failed)}."] if failed else [], source=source, as_of=now_iso(),
                      columns=[Column(key="symbol", label="Symbol"), Column(key="watchlist", label="Watchlist"), Column(key="price", label="Price", unit="USD"),
                               Column(key="change_pct", label="Day", unit="%"), Column(key="return_1m", label="1M", unit="%"),
                               Column(key="return_ytd", label="YTD", unit="%"), Column(key="rsi", label="RSI(14)"),
                               Column(key="vs_sma200_pct", label="Vs SMA200", unit="%")])


# ---------------------------------------------------------------- investors
class InvestorInput(ToolInput):
    investor: str | None = Field(default=None, max_length=100, description="Investor or fund name, e.g. Warren Buffett, Berkshire")
    symbol: Symbol | None = None
    limit: int = Field(default=20, ge=1, le=50)

    @model_validator(mode="after")
    def _one(self):
        if not self.investor and not self.symbol:
            raise ValueError("Give an investor name or a symbol.")
        return self


@register("investor_holdings", "Famous investors' holdings",
          "Holdings of well-known investors and funds tracked on the site (13F / Form 4 data): what an investor owns, or which "
          "tracked investors hold a stock. Use for 'what does Warren Buffett own', 'who holds NVDA', 'Berkshire's biggest positions'.",
          InvestorInput)
def investor_holdings(p: InvestorInput) -> ToolResult:
    columns_common = [Column(key="shares", label="Shares"), Column(key="market_value", label="Value", unit="USD"),
                      Column(key="portfolio_pct", label="% of portfolio"), Column(key="shares_change_pct", label="Share change", unit="%"),
                      Column(key="reported_date", label="Reported")]
    if p.symbol:
        held = _holders_of(p.symbol) or []
        if not held:
            raise ToolError(f"No tracked investor reports holding {p.symbol}.", 404)
        rows = [{"investor": h.get("name"), **{k: h.get(k) for k in ("shares", "market_value", "portfolio_pct", "shares_change_pct", "reported_date")}} for h in held[:p.limit]]
        return ToolResult(tool="investor_holdings", title=f"Tracked investors holding {p.symbol}", inputs=p.model_dump(), rows=rows,
                          facts=[f"{len(held)} tracked investors hold {p.symbol}."], source="Site investor profiles (SEC 13F / Form 4)", as_of=now_iso(),
                          columns=[Column(key="investor", label="Investor")] + columns_common)
    found = _investors(p.investor) or []
    if not found:
        raise ToolError(f"No tracked investor matches '{p.investor}'.", 404)
    who = found[0]
    held = _portfolio(who["investor_id"]) or []
    if not held:
        raise ToolError(f"No holdings are stored for {who.get('name')}.", 404)
    rows = [{"symbol": h.get("symbol"), "name": h.get("company_name"), **{k: h.get(k) for k in ("shares", "market_value", "portfolio_pct", "shares_change_pct", "reported_date")}} for h in held[:p.limit]]
    total = sum(h.get("market_value") or 0 for h in held)
    facts = [f"{who.get('name')}: {len(held)} holdings, ${total / 1e9:,.1f}B reported." if total else f"{who.get('name')}: {len(held)} holdings.",
             f"Largest: {rows[0]['symbol']}."]
    notes = [f"Other matches: {', '.join(f.get('name', '') for f in found[1:4])}."] if len(found) > 1 else []
    return ToolResult(tool="investor_holdings", title=f"Holdings: {who.get('name')}", inputs=p.model_dump(), rows=rows, facts=facts, notes=notes,
                      source="Site investor profiles (SEC 13F / Form 4)", as_of=str(who.get("portfolio_date") or now_iso()),
                      columns=[Column(key="symbol", label="Symbol"), Column(key="name", label="Company")] + columns_common)


# ---------------------------------------------------------------- premium strategy rankings
class RankingsInput(ToolInput):
    strategy: str = Field(default="p1", max_length=15, description="Premium strategy id, e.g. p1 or p2")
    consistent_only: bool = True
    limit: int = Field(default=20, ge=1, le=50)


@register("strategy_rankings", "Stocks where a premium strategy is consistently profitable",
          "The site's published premium ranking: stocks where a premium strategy made money in both the earlier and the recent "
          "half of its test window (consistency), with win rate and net return. Use for 'which stocks does the strategy work on "
          "consistently', 'continuous profitability', 'best stocks for P1'. Premium plan only.", RankingsInput, premium=True)
def strategy_rankings(p: RankingsInput) -> ToolResult:
    known = _premium_strategies()
    if p.strategy not in known:
        raise ToolError(f"Unknown premium strategy '{p.strategy}'. Available: {', '.join(known)}.", 404)
    data = _rankings(p.strategy)
    run, rows = data.get("run"), data.get("rows") or []
    if not run:
        raise ToolError("No premium ranking has been published yet. An administrator runs it from the premium tools.", 503)
    if p.consistent_only:
        rows = [r for r in rows if (r.get("earlier_return_pct") or 0) > 0 and (r.get("recent_return_pct") or 0) > 0]
    out = [{"rank": r.get("rank"), "symbol": r.get("symbol"), "trades": r.get("trade_count"), "win_rate": _r(r.get("win_rate")),
            "net_pct": _r(r.get("net_return_pct")), "earlier_pct": _r(r.get("earlier_return_pct")), "recent_pct": _r(r.get("recent_return_pct")),
            "data_through": str(r.get("data_through") or "")} for r in rows[:p.limit]]
    if not out:
        raise ToolError("No stocks met the consistency rule in the latest ranking.", 404)
    facts = [f"{len(rows)} stocks {'profitable in both halves' if p.consistent_only else 'ranked'}.",
             f"Top: {out[0]['symbol']} net {out[0]['net_pct']:+.2f}%."]
    return ToolResult(tool="strategy_rankings", title=f"Premium {p.strategy.upper()}: consistent stocks", inputs=p.model_dump(), rows=out,
                      facts=facts, notes=[f"Window {run.get('window_start')} to {run.get('as_of')}, split at {run.get('split_date')}. "
                                          "Consistent = positive return before and after the split.", "Research only, not investment advice."],
                      source="Site premium ranking run", as_of=str(run.get("as_of")),
                      columns=[Column(key="rank", label="#"), Column(key="symbol", label="Symbol"), Column(key="trades", label="Trades"),
                               Column(key="win_rate", label="Win rate", unit="%"), Column(key="net_pct", label="Net return", unit="%"),
                               Column(key="earlier_pct", label="Earlier half", unit="%"), Column(key="recent_pct", label="Recent half", unit="%"),
                               Column(key="data_through", label="Data through")])
