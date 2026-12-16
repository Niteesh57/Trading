"""Cross-stock market tools: period returns / top performers, best picks (transparent score), compare stocks,
price scans (52-week highs and lows, unusual volume, moving-average trend and crosses) and sector performance.

Data comes from prices.get_bars (stored daily bars first, then Yahoo Finance) and the site's own tables.
Accessors are small functions so tests can replace them without a database or network.
"""
from datetime import date
from typing import Literal

from pydantic import Field, model_validator

from . import indicators, metrics, prices
from .base import Column, Series, Table, ToolError, ToolInput, ToolResult, current_user, now_iso, register, report
from .live import INDEX_IDS, Symbol, _index_members

Universe = Literal["sp500", "nasdaq100", "djia", "watchlist", "custom"]
Period = Literal["1d", "1w", "1m", "3m", "6m", "ytd", "1y", "2y", "3y", "5y", "custom"]
DISCLAIMER = "Research and education only, not investment advice. Past performance does not predict future results."


# ---------------------------------------------------------------- accessors (replaced in tests)
def _members(index_id: str) -> dict[str, str]:
    return _index_members(index_id)


def _profiles(symbols: list[str]) -> dict[str, dict]:
    from ...db import database
    return {k: v for k, v in database.get_stock_profiles(symbols).items() if v}


def _watchlists(user_id: str) -> list[dict]:
    from ...repositories import watchlist_repository
    return watchlist_repository.get_watchlists_by_user(user_id)


def _sectors() -> list[dict]:
    from ...services import screener_service
    return screener_service.get_sectors_and_themes_overview()


def _bars(symbols: list[str], min_bars: int, period: str = "2y"):
    return prices.get_bars(symbols, min_bars, period)


# ---------------------------------------------------------------- universe
class UniverseInput(ToolInput):
    universe: Universe = "sp500"
    symbols: list[Symbol] = Field(default_factory=list, max_length=100)
    watchlist: str | None = Field(default=None, max_length=100, description="Watchlist name when universe is watchlist; all of the user's watchlists when empty")
    sector: str | None = Field(default=None, max_length=80, description="Keep only stocks whose sector or industry contains this text, e.g. Technology, Energy, Semiconductors")

    @model_validator(mode="after")
    def _need_symbols(self):
        if self.universe == "custom" and not self.symbols:
            raise ValueError("Give the symbols when universe is custom.")
        return self


def watchlist_symbols(name: str | None) -> tuple[list[str], str]:
    user = current_user()
    lists = _watchlists(str(user["id"]))
    if name:
        lists = [w for w in lists if name.lower() in str(w.get("name", "")).lower()]
        if not lists:
            raise ToolError(f"You have no watchlist called '{name}'.", 404)
    symbols = list(dict.fromkeys(str(s).upper() for w in lists for s in (w.get("symbols") or [])))
    if not symbols:
        raise ToolError("Your watchlists are empty. Add stocks to a watchlist first.", 404)
    label = f"watchlist '{lists[0]['name']}'" if name else "your watchlists"
    return symbols, label


def resolve(p: UniverseInput) -> tuple[dict[str, str], str, dict[str, dict]]:
    """({symbol: name}, label, profiles). Applies the sector filter using the stored company profiles."""
    if p.universe == "custom":
        names, label = {s: "" for s in p.symbols}, ", ".join(p.symbols[:5]) + ("…" if len(p.symbols) > 5 else "")
    elif p.universe == "watchlist":
        syms, label = watchlist_symbols(p.watchlist)
        names = {s: "" for s in syms}
    else:
        names = _members(INDEX_IDS[p.universe])
        label = {"sp500": "S&P 500", "nasdaq100": "Nasdaq-100", "djia": "Dow 30"}[p.universe]
        if not names:
            raise ToolError(f"No {label} members were found in the database.", 503)
    profiles = {}
    try:
        profiles = _profiles(list(names))
    except Exception:
        profiles = {}
    for s, prof in profiles.items():
        if s in names and not names[s]:
            names[s] = prof.get("name") or ""
    if p.sector:
        want = p.sector.lower()
        names = {s: n for s, n in names.items()
                 if want in str(profiles.get(s, {}).get("sector") or "").lower() or want in str(profiles.get(s, {}).get("industry") or "").lower()}
        if not names:
            raise ToolError(f"No stocks in {label} match the sector '{p.sector}'. Sector data comes from stored company profiles.", 404)
        label = f"{label} · {p.sector}"
    return names, label, profiles


def _r(v, n=2):
    return round(v, n) if isinstance(v, (int, float)) else None


def _need_bars(period: str, start: date | None) -> tuple[int, str]:
    if period == "custom":
        days = (date.today() - start).days if start else 400
        return 2, "5y" if days > 700 else "2y"
    if period == "ytd":
        return 2, "2y"
    n = metrics.PERIOD_BARS[period]
    return n + 1, "5y" if n > 480 else "2y"


# ---------------------------------------------------------------- period_returns
class ReturnsInput(UniverseInput):
    period: Period = "ytd"
    start_date: date | None = None
    end_date: date | None = None
    sort: Literal["highest", "lowest"] = "highest"
    limit: int = Field(default=15, ge=1, le=50)

    @model_validator(mode="after")
    def _custom(self):
        if self.period == "custom" and not self.start_date:
            raise ValueError("A custom period needs start_date (and optionally end_date).")
        return self


@register("period_returns", "Top and bottom performers over a period",
          "Rank stocks by price return over a period: 1d, 1w, 1m, 3m, 6m, ytd, 1y, 2y, 3y, 5y or a custom start/end date. "
          "Universe: S&P 500, Nasdaq-100, Dow, the user's watchlist or a custom list, optionally filtered by sector. "
          "Use for 'which stock made the most profit this year', 'best performers this month', 'worst S&P 500 stocks YTD', "
          "'top tech stocks over 6 months'. Shows return, start/end price, max drawdown and volatility.",
          ReturnsInput)
def period_returns(p: ReturnsInput) -> ToolResult:
    names, label, profiles = resolve(p)
    need, history = _need_bars(p.period, p.start_date)
    bars, source, failed = _bars(list(names), need, history)
    if not bars:
        raise ToolError("No price history could be loaded for these stocks right now. Try again in a minute.", 503)
    rows = []
    for i, (symbol, b) in enumerate(bars.items()):
        w = metrics.window(b, p.period, p.start_date, p.end_date)
        if len(w) < 2:
            continue
        closes = [x["close"] for x in w]
        rows.append({"symbol": symbol, "name": names.get(symbol, ""), "return_pct": _r(metrics.pct(closes[0], closes[-1])),
                     "start_price": _r(closes[0]), "end_price": _r(closes[-1]), "start": str(w[0]["day"]), "end": str(w[-1]["day"]),
                     "max_dd_pct": _r(metrics.max_drawdown(closes)), "volatility_pct": _r(metrics.volatility(closes)),
                     "sector": (profiles.get(symbol) or {}).get("sector") or ""})
        if i % 100 == 99:
            report(i + 1, len(bars), f"Measured {i + 1} of {len(bars)} stocks")
    if not rows:
        raise ToolError("Not enough price history for that period.", 422)
    up = sum(1 for r in rows if (r["return_pct"] or 0) > 0)
    avg = sum(r["return_pct"] for r in rows) / len(rows)
    rows.sort(key=lambda r: (-(r["return_pct"]) if p.sort == "highest" else r["return_pct"], r["symbol"]))
    shown = rows[:p.limit]
    period_label = metrics.PERIOD_LABELS[p.period] if p.period != "custom" else f"{p.start_date} to {p.end_date or 'today'}"
    top = shown[0]
    facts = [f"{'Best' if p.sort == 'highest' else 'Worst'}: {top['symbol']} {top['return_pct']:+.2f}% ({period_label}).",
             f"Up: {up} of {len(rows)} stocks.", f"Average return: {avg:+.2f}%."]
    notes = [f"Return = last close / close before the period starts - 1, on adjusted daily closes ({top['start']} to {top['end']})."]
    if failed:
        notes.append(f"{len(failed)} stocks had no usable history and were skipped.")
    series = []
    for r in shown[:3]:
        w = metrics.window(bars[r["symbol"]], p.period, p.start_date, p.end_date)
        series.append(Series(name=r["symbol"], points=[{"date": str(x["day"]), "value": round(x["close"] / w[0]["close"] * 100, 2)} for x in w]))
    return ToolResult(
        tool="period_returns", title=f"{'Top' if p.sort == 'highest' else 'Bottom'} performers, {period_label} · {label}",
        inputs=p.model_dump(mode="json"), rows=shown, series=series, facts=facts, notes=notes, source=source, as_of=now_iso(),
        columns=[Column(key="symbol", label="Symbol"), Column(key="name", label="Name"), Column(key="return_pct", label="Return", unit="%"),
                 Column(key="start_price", label="Start", unit="USD"), Column(key="end_price", label="Last", unit="USD"),
                 Column(key="max_dd_pct", label="Max drawdown", unit="%"), Column(key="volatility_pct", label="Volatility (ann.)"),
                 Column(key="sector", label="Sector")])


# ---------------------------------------------------------------- best_picks
class PicksInput(UniverseInput):
    limit: int = Field(default=10, ge=1, le=30)


@register("best_picks", "Strongest stocks today (transparent score)",
          "Open-ended 'best stock today / what looks strongest / what should I look at' questions. Ranks a universe "
          "(default S&P 500) with a fixed, published score: 1-month and 3-month momentum rank, trend vs SMA50/SMA200, RSI(14) "
          "in a healthy 45-65 zone (overbought scores 0) and rising volume. Every component is shown. Research only, "
          "never a buy recommendation.", PicksInput)
def best_picks(p: PicksInput) -> ToolResult:
    names, label, profiles = resolve(p)
    bars, source, failed = _bars(list(names), 200, "2y")
    scored = metrics.pick_scores(bars)
    if not scored:
        raise ToolError("Not enough price history (200 sessions) to score these stocks.", 503)
    rows = [{"rank": i + 1, "symbol": r["symbol"], "name": names.get(r["symbol"], ""), "score": _r(r["score"], 1),
             "return_1m": _r(r["return_1m"]), "return_3m": _r(r["return_3m"]), "momentum_1m": _r(r["momentum_1m"], 0),
             "momentum_3m": _r(r["momentum_3m"], 0), "trend": _r(r["trend"], 0), "rsi": _r(r["rsi"], 1),
             "rsi_score": _r(r["rsi_score"], 0), "rvol": _r(r["rvol_5_50"]), "volume_score": _r(r["volume_score"], 0),
             "price": _r(r["price"])} for i, r in enumerate(scored[:p.limit])]
    top = rows[0]
    facts = [f"Top score: {top['symbol']} at {top['score']} of 100.", f"Scored {len(scored)} {label} stocks.",
             "Method: momentum 50%, trend 20%, RSI zone 15%, volume 15%."]
    notes = [metrics.FORMULA, DISCLAIMER]
    if failed:
        notes.append(f"{len(failed)} stocks had no usable history and were skipped.")
    return ToolResult(
        tool="best_picks", title=f"Strongest by composite score · {label}", inputs=p.model_dump(mode="json"), rows=rows,
        facts=facts, notes=notes, source=source, as_of=now_iso(),
        columns=[Column(key="rank", label="#"), Column(key="symbol", label="Symbol"), Column(key="name", label="Name"),
                 Column(key="score", label="Score"), Column(key="return_1m", label="1M return", unit="%"),
                 Column(key="return_3m", label="3M return", unit="%"), Column(key="trend", label="Trend score"),
                 Column(key="rsi", label="RSI(14)"), Column(key="rsi_score", label="RSI score"), Column(key="rvol", label="Volume 5d/50d", unit="x"),
                 Column(key="volume_score", label="Volume score"), Column(key="price", label="Price", unit="USD")])


# ---------------------------------------------------------------- compare_stocks
class CompareInput(ToolInput):
    symbols: list[Symbol] = Field(min_length=2, max_length=10)
    period: Period = "1y"
    start_date: date | None = None
    end_date: date | None = None

    @model_validator(mode="after")
    def _custom(self):
        if self.period == "custom" and not self.start_date:
            raise ValueError("A custom period needs start_date.")
        return self


@register("compare_stocks", "Compare stocks side by side",
          "Compare 2-10 stocks: return over the chosen period plus 1M/3M/YTD/1Y, max drawdown, volatility, RSI(14), position vs "
          "SMA50/SMA200, 52-week range and market cap / sector from stored profiles, with a growth-of-100 chart. Use for "
          "'compare AAPL and MSFT', 'NVDA vs AMD this year', 'which of these did better'.", CompareInput)
def compare_stocks(p: CompareInput) -> ToolResult:
    symbols = list(dict.fromkeys(p.symbols))
    _, history = _need_bars(p.period, p.start_date)
    bars, source, failed = _bars(symbols, 30, "5y" if history == "5y" else "2y")
    if not bars:
        raise ToolError("No price history could be loaded for these stocks.", 503)
    try:
        profiles = _profiles(symbols)
    except Exception:
        profiles = {}
    rows, series = [], []
    for s in symbols:
        b = bars.get(s)
        if not b:
            continue
        closes = [x["close"] for x in b]
        w = metrics.window(b, p.period, p.start_date, p.end_date)
        wc = [x["close"] for x in w]
        t = metrics.trend(closes)
        hi, lo = metrics.high_low(b)
        prof = profiles.get(s) or {}
        rows.append({"symbol": s, "name": prof.get("name") or "", "return_pct": _r(metrics.pct(wc[0], wc[-1])) if len(wc) > 1 else None,
                     "return_1m": _r(metrics.period_return(b, "1m")), "return_3m": _r(metrics.period_return(b, "3m")),
                     "return_ytd": _r(metrics.period_return(b, "ytd")), "return_1y": _r(metrics.period_return(b, "1y")),
                     "max_dd_pct": _r(metrics.max_drawdown(wc)), "volatility_pct": _r(metrics.volatility(wc)),
                     "rsi": _r(metrics.last(indicators.rsi(closes, 14)), 1), "vs_sma50_pct": _r(t["vs_sma50_pct"]),
                     "vs_sma200_pct": _r(t["vs_sma200_pct"]), "from_high_pct": _r(metrics.pct(hi, closes[-1])),
                     "price": _r(closes[-1]), "market_cap": prof.get("market_capitalization"), "sector": prof.get("sector") or ""})
        if len(w) > 1:
            series.append(Series(name=s, points=[{"date": str(x["day"]), "value": round(x["close"] / w[0]["close"] * 100, 2)} for x in w]))
    if not rows:
        raise ToolError("None of these symbols had price history.", 404)
    ranked = sorted([r for r in rows if r["return_pct"] is not None], key=lambda r: -r["return_pct"])
    label = metrics.PERIOD_LABELS[p.period]
    facts = []
    if ranked:
        facts.append(f"Best over {label}: {ranked[0]['symbol']} {ranked[0]['return_pct']:+.2f}%.")
        facts.append(f"Worst over {label}: {ranked[-1]['symbol']} {ranked[-1]['return_pct']:+.2f}%.")
    calm = min((r for r in rows if r["volatility_pct"] is not None), key=lambda r: r["volatility_pct"], default=None)
    if calm:
        facts.append(f"Least volatile: {calm['symbol']} ({calm['volatility_pct']:.1f}% a year).")
    notes = ["Growth chart starts every stock at 100 on the first day of the period. Market cap and sector come from stored profiles."]
    if failed:
        notes.append("No history for: " + ", ".join(failed) + ".")
    return ToolResult(
        tool="compare_stocks", title=f"{' vs '.join(symbols[:4])}{'…' if len(symbols) > 4 else ''} · {label}", inputs=p.model_dump(mode="json"),
        rows=rows, series=series, facts=facts, notes=notes, source=source, as_of=now_iso(),
        columns=[Column(key="symbol", label="Symbol"), Column(key="return_pct", label=f"Return ({p.period})", unit="%"),
                 Column(key="return_1m", label="1M", unit="%"), Column(key="return_3m", label="3M", unit="%"),
                 Column(key="return_ytd", label="YTD", unit="%"), Column(key="return_1y", label="1Y", unit="%"),
                 Column(key="max_dd_pct", label="Max drawdown", unit="%"), Column(key="volatility_pct", label="Volatility (ann.)"),
                 Column(key="rsi", label="RSI(14)"), Column(key="vs_sma200_pct", label="Vs SMA200", unit="%"),
                 Column(key="from_high_pct", label="From 52w high", unit="%"), Column(key="price", label="Price", unit="USD"),
                 Column(key="market_cap", label="Market cap", unit="USD"), Column(key="sector", label="Sector")])


# ---------------------------------------------------------------- price_scan
ScanKind = Literal["near_52w_high", "near_52w_low", "new_52w_high", "new_52w_low", "unusual_volume",
                   "above_sma", "below_sma", "golden_cross", "death_cross"]
SCAN_TITLES = {"near_52w_high": "Near 52-week highs", "near_52w_low": "Near 52-week lows", "new_52w_high": "New 52-week highs",
               "new_52w_low": "New 52-week lows", "unusual_volume": "Unusual volume", "above_sma": "Above their moving average",
               "below_sma": "Below their moving average", "golden_cross": "Golden crosses (SMA50 over SMA200, last 10 sessions)",
               "death_cross": "Death crosses (SMA50 under SMA200, last 10 sessions)"}


class ScanInput(UniverseInput):
    kind: ScanKind
    within_pct: float = Field(default=3, ge=0, le=50, description="For near_52w_*: how close to the high/low, in percent")
    min_rvol: float = Field(default=2, ge=1, le=20, description="For unusual_volume: today's volume over the 20-day average")
    sma: Literal[20, 50, 100, 200] = 200
    limit: int = Field(default=20, ge=1, le=50)


@register("price_scan", "Price and volume scans",
          "Scan a universe for 52-week highs/lows (new or within a percent), unusual volume (today vs 20-day average), "
          "stocks above/below their 20/50/100/200-day moving average, or recent golden/death crosses. Use for "
          "'stocks at 52-week highs', 'near their lows', 'unusual volume today', 'stocks below the 200-day', 'golden cross'.",
          ScanInput)
def price_scan(p: ScanInput) -> ToolResult:
    names, label, _ = resolve(p)
    bars, source, failed = _bars(list(names), 210 if p.kind in ("golden_cross", "death_cross") or p.sma == 200 else 60, "2y")
    if not bars:
        raise ToolError("No price history could be loaded for these stocks right now.", 503)
    rows = []
    for s, b in bars.items():
        closes = [x["close"] for x in b]
        price = closes[-1]
        hi, lo = metrics.high_low(b)
        rvol = metrics.relative_volume(b, 1, 20)
        row = {"symbol": s, "name": names.get(s, ""), "price": _r(price), "change_pct": _r(metrics.pct(closes[-2], price)) if len(closes) > 1 else None,
               "high_52w": _r(hi), "low_52w": _r(lo), "from_high_pct": _r(metrics.pct(hi, price)), "from_low_pct": _r(metrics.pct(lo, price)),
               "rvol": _r(rvol)}
        if p.kind in ("near_52w_high", "new_52w_high"):
            prior_hi, _ = metrics.high_low(b[:-1])
            today_high = b[-1].get("high") or price
            keep = (prior_hi is not None and today_high > prior_hi) if p.kind == "new_52w_high" else (hi and (hi - price) / hi * 100 <= p.within_pct)
            key = row["from_high_pct"]
        elif p.kind in ("near_52w_low", "new_52w_low"):
            _, prior_lo = metrics.high_low(b[:-1])
            today_low = b[-1].get("low") or price
            keep = (prior_lo is not None and today_low < prior_lo) if p.kind == "new_52w_low" else (lo and (price - lo) / lo * 100 <= p.within_pct)
            key = -(row["from_low_pct"] or 0)
        elif p.kind == "unusual_volume":
            keep, key = rvol is not None and rvol >= p.min_rvol, rvol
        elif p.kind in ("above_sma", "below_sma"):
            avg = metrics.last(indicators.sma(closes, p.sma))
            row["sma"], row["vs_sma_pct"] = _r(avg), _r(metrics.pct(avg, price))
            keep = avg is not None and (price > avg if p.kind == "above_sma" else price < avg)
            key = row["vs_sma_pct"] if p.kind == "above_sma" else -(row["vs_sma_pct"] or 0)
        else:
            t = metrics.trend(closes)
            row["sma50"], row["sma200"] = _r(t["sma50"]), _r(t["sma200"])
            keep, key = t["cross"] == p.kind.replace("_", " "), row["change_pct"] or 0
        if keep:
            row["_key"] = key if key is not None else 0
            rows.append(row)
    rows.sort(key=lambda r: (-r["_key"], r["symbol"]))
    matched = len(rows)
    rows = [{k: v for k, v in r.items() if k != "_key"} for r in rows[:p.limit]]
    columns = [Column(key="symbol", label="Symbol"), Column(key="name", label="Name"), Column(key="price", label="Price", unit="USD"),
               Column(key="change_pct", label="Day change", unit="%")]
    if p.kind in ("above_sma", "below_sma"):
        columns += [Column(key="sma", label=f"SMA{p.sma}", unit="USD"), Column(key="vs_sma_pct", label=f"Vs SMA{p.sma}", unit="%")]
    elif p.kind in ("golden_cross", "death_cross"):
        columns += [Column(key="sma50", label="SMA50", unit="USD"), Column(key="sma200", label="SMA200", unit="USD")]
    else:
        columns += [Column(key="high_52w", label="52w high", unit="USD"), Column(key="from_high_pct", label="From high", unit="%"),
                    Column(key="low_52w", label="52w low", unit="USD"), Column(key="from_low_pct", label="From low", unit="%")]
    columns.append(Column(key="rvol", label="Rel. volume", unit="x"))
    notes = ["52-week range uses daily highs and lows of the last 252 sessions. Relative volume = latest session over the 20 before it."]
    if failed:
        notes.append(f"{len(failed)} stocks had no usable history and were skipped.")
    return ToolResult(
        tool="price_scan", title=f"{SCAN_TITLES[p.kind]} · {label}", inputs=p.model_dump(mode="json"), rows=rows, columns=columns,
        facts=[f"{matched} of {len(bars)} stocks matched."], notes=notes if rows else notes + ["No stocks matched. Loosen the filter."],
        source=source, as_of=now_iso())


# ---------------------------------------------------------------- sector_performance
class SectorInput(ToolInput):
    period: Literal["1d", "1w", "1m", "3m", "6m", "ytd", "1y"] = "1d"
    include_themes: bool = True


@register("sector_performance", "Sector and theme performance",
          "How US sectors and themes performed (sector ETFs such as XLK, XLE), today or over 1w/1m/3m/6m/YTD/1y, best first. "
          "Use for 'which sector is doing best', 'how is tech doing this month', 'worst sectors YTD'. To rank stocks inside one "
          "sector use period_returns with the sector filter.", SectorInput)
def sector_performance(p: SectorInput) -> ToolResult:
    items = [s for s in (_sectors() or []) if p.include_themes or not s.get("is_theme")]
    if not items:
        raise ToolError("Sector data is not available right now.", 503)
    rows = [{"sector": s.get("sector"), "symbol": s.get("symbol"), "kind": "theme" if s.get("is_theme") else "sector",
             "price": _r(s.get("current_price")), "return_pct": _r(s.get("avg_change_pct"))} for s in items]
    source = "Sector ETF quotes (Yahoo Finance, delayed)"
    if p.period != "1d":
        bars, source, _ = _bars([r["symbol"] for r in rows if r["symbol"]], metrics.PERIOD_BARS.get(p.period, 1) + 1, "2y")
        for r in rows:
            r["return_pct"] = _r(metrics.period_return(bars.get(r["symbol"], []), p.period))
    rows = [r for r in rows if r["return_pct"] is not None]
    if not rows:
        raise ToolError("Not enough history to measure sectors over that period.", 503)
    rows.sort(key=lambda r: -r["return_pct"])
    label = metrics.PERIOD_LABELS[p.period]
    facts = [f"Best: {rows[0]['sector']} {rows[0]['return_pct']:+.2f}%.", f"Worst: {rows[-1]['sector']} {rows[-1]['return_pct']:+.2f}%.",
             f"Up: {sum(1 for r in rows if r['return_pct'] > 0)} of {len(rows)}."]
    return ToolResult(
        tool="sector_performance", title=f"Sector performance, {label}", inputs=p.model_dump(), rows=rows, facts=facts,
        notes=["Each sector is measured by its ETF (the symbol column)."], source=source, as_of=now_iso(),
        columns=[Column(key="sector", label="Sector"), Column(key="symbol", label="ETF"), Column(key="kind", label="Type"),
                 Column(key="return_pct", label=f"Return ({p.period})", unit="%"), Column(key="price", label="Price", unit="USD")])
