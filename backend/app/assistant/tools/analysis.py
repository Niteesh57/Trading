"""Cross-stock analysis tools that take time: RSI scans over a lookback window (30, 60, 200 days ...)."""
from typing import Literal

from pydantic import Field, model_validator

from . import indicators, prices
from .base import Column, ToolError, ToolInput, ToolResult, now_iso, register, report
from .live import INDEX_IDS, Symbol, _index_members

MEASURES = {"latest": "Latest RSI", "average": "Average RSI", "max": "Highest RSI", "min": "Lowest RSI",
            "days_above": "Days above level", "days_below": "Days below level"}


def _members(index_id: str) -> dict[str, str]:
    return _index_members(index_id)


class RsiScanInput(ToolInput):
    universe: Literal["sp500", "nasdaq100", "djia", "custom"] = "sp500"
    symbols: list[Symbol] = Field(default_factory=list, max_length=100)
    period: int = Field(default=14, ge=2, le=50)
    window_days: int = Field(default=30, ge=1, le=400)
    measure: Literal["latest", "average", "max", "min", "days_above", "days_below"] = "average"
    threshold: float | None = Field(default=None, ge=0, le=100)
    comparison: Literal["above", "below"] = "above"
    min_days: int | None = Field(default=None, ge=1, le=400)
    sort: Literal["highest", "lowest"] = "highest"
    limit: int = Field(default=15, ge=1, le=50)

    @model_validator(mode="after")
    def check(self):
        if self.universe == "custom" and not self.symbols:
            raise ValueError("Give the symbols to scan when universe is custom.")
        if self.measure in ("days_above", "days_below") and self.threshold is None:
            raise ValueError("Counting days needs a threshold, for example 60.")
        if self.min_days is not None and self.min_days > self.window_days:
            raise ValueError("min_days cannot be larger than window_days.")
        return self


@register("rsi_scan", "RSI scan over a window",
          "Scan a stock universe (S&P 500, Nasdaq-100, Dow or a custom list) by RSI over a lookback window of trading days: "
          "latest, average, highest, lowest, or the number of days RSI was above/below a level. Examples: 'stocks whose 60-day "
          "average RSI is above 60', 'stocks with RSI above 70 on at least 15 of the last 30 days', 'lowest 200-day average RSI'. "
          "Takes up to a minute for a whole index; progress is shown.",
          RsiScanInput)
def rsi_scan(p: RsiScanInput) -> ToolResult:
    if p.universe == "custom":
        names, label = {s: "" for s in p.symbols}, "your list"
    else:
        names = _members(INDEX_IDS[p.universe])
        label = p.universe.upper()
        if not names:
            raise ToolError(f"No {label} members were found in the database.", 503)
    need = p.period * 4 + p.window_days
    closes, source, failed = prices.get_closes(list(names), need, "2y" if need <= 480 else "5y")
    if not closes:
        raise ToolError("No price data could be loaded for this universe right now. Try again in a minute.", 503)

    rows = []
    for symbol, points in closes.items():
        rsi_all = indicators.rsi([c for _, c in points], p.period)
        window = [v for v in rsi_all[-p.window_days:] if v is not None]
        if len(window) < max(1, p.window_days // 2):
            continue
        if p.measure == "latest":
            value = window[-1]
        elif p.measure == "average":
            value = sum(window) / len(window)
        elif p.measure == "max":
            value = max(window)
        elif p.measure == "min":
            value = min(window)
        elif p.measure == "days_above":
            value = sum(1 for v in window if v > p.threshold)
        else:
            value = sum(1 for v in window if v < p.threshold)
        if p.measure in ("days_above", "days_below"):
            keep = p.min_days is None or value >= p.min_days
        elif p.threshold is not None:
            keep = value > p.threshold if p.comparison == "above" else value < p.threshold
        else:
            keep = True
        if not keep:
            continue
        last, before = points[-1][1], points[-2][1] if len(points) > 1 else None
        rows.append({"symbol": symbol, "name": names.get(symbol, ""), "value": round(value, 2) if "days" not in p.measure else int(value),
                     "rsi_latest": round(window[-1], 2), "rsi_average": round(sum(window) / len(window), 2),
                     "price": round(last, 2), "change_pct": round((last / before - 1) * 100, 2) if before else None})
    matched = len(rows)
    rows.sort(key=lambda r: (r["value"], r["symbol"]) if p.sort == "lowest" else (-r["value"], r["symbol"]))
    rows = rows[:p.limit]

    measure = MEASURES[p.measure]
    unit = "days" if "days" in p.measure else None
    what = f"{measure.lower()} over the last {p.window_days} trading days"
    if p.measure.startswith("days_"):
        what = f"days with RSI({p.period}) {p.measure[5:]} {p.threshold:g} in the last {p.window_days} trading days"
    facts = [f"{matched} of {len(closes)} {label} stocks matched ({what})."]
    if rows:
        top = rows[0]
        facts.append(f"{'Lowest' if p.sort == 'lowest' else 'Highest'}: {top['symbol']} at {top['value']}"
                     f"{' days' if unit else ''}.")
    notes = [f"RSI({p.period}) uses Wilder smoothing on adjusted daily closes; a window is counted in trading days, not calendar days."]
    if failed:
        notes.append(f"{len(failed)} stocks had no usable history and were skipped.")
    if not matched:
        notes.append("No stocks matched. Loosen the threshold or the window.")
    return ToolResult(
        tool="rsi_scan", title=f"RSI({p.period}) scan: {what}", inputs=p.model_dump(), rows=rows, facts=facts, notes=notes,
        columns=[Column(key="symbol", label="Symbol"), Column(key="name", label="Name"),
                 Column(key="value", label=measure, unit=unit), Column(key="rsi_latest", label="Latest RSI"),
                 Column(key="rsi_average", label=f"Avg RSI ({p.window_days}d)"), Column(key="price", label="Price", unit="USD"),
                 Column(key="change_pct", label="Day change", unit="%")],
        source=source, as_of=now_iso())
