"""Portfolio risk for the signed-in user's own holdings (read-only): concentration, sector weights, volatility, beta
against SPY, worst one-day loss, drawdown and how closely the holdings move together."""
import math
from typing import Literal

from pydantic import Field

from . import portfolio as pf
from .base import Column, Table, ToolError, ToolInput, ToolResult, now_iso, register


def _profiles(symbols: list[str]) -> dict[str, dict]:
    try:
        from ...db import database
        return {k: v for k, v in database.get_stock_profiles(symbols).items() if v}
    except Exception:
        return {}


def _returns(bars: list[dict]) -> dict:
    return {bars[i]["day"]: bars[i]["close"] / bars[i - 1]["close"] - 1 for i in range(1, len(bars)) if bars[i - 1]["close"]}


def _stdev(xs: list[float]) -> float | None:
    if len(xs) < 20:
        return None
    m = sum(xs) / len(xs)
    return math.sqrt(sum((x - m) ** 2 for x in xs) / (len(xs) - 1))


def _beta(xs: list[float], ys: list[float]) -> float | None:
    if len(xs) < 20:
        return None
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    var = sum((y - my) ** 2 for y in ys)
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / var if var else None


def _corr(xs: list[float], ys: list[float]) -> float | None:
    sx, sy = _stdev(xs), _stdev(ys)
    b = _beta(xs, ys)
    return b * sy / sx if b is not None and sx and sy else None


def _max_drawdown(rets: list[float]) -> float:
    peak = value = 1.0
    worst = 0.0
    for r in rets:
        value *= 1 + r
        peak = max(peak, value)
        worst = min(worst, value / peak - 1)
    return worst * 100


class RiskInput(ToolInput):
    benchmark: Literal["SPY", "QQQ", "DIA", "IWM"] = "SPY"
    period: Literal["6mo", "1y", "2y"] = Field(default="1y", description="History used to measure volatility, beta and drawdown")


@register("portfolio_risk", "My portfolio risk",
          "Risk of the signed-in user's own open positions (from the Portfolio page): weight of each holding and sector, "
          "concentration (largest and top-3 weight), annualised volatility, beta to SPY (or QQQ/DIA/IWM), 1-day 95% value "
          "at risk, worst day, maximum drawdown of today's mix over the period, and average correlation between holdings. "
          "Use for 'how risky is my portfolio', 'am I too concentrated', 'portfolio beta', 'diversification'. Read-only.",
          RiskInput)
def portfolio_risk(p: RiskInput) -> ToolResult:
    trades = pf._my_trades(None)
    symbols = sorted({t["symbol"] for t in trades})
    need = {"6mo": 100, "1y": 220, "2y": 460}[p.period]
    bars, source, _ = pf._bars(symbols + [p.benchmark], need // 2, p.period)
    quotes = pf.svc.quotes_from_bars(bars)
    val = pf.svc.valuation(trades, quotes)
    held = [r for r in val["rows"] if r["open"] and r["market_value"]]
    if not held:
        raise ToolError("You have no open positions with prices, so there is no risk to measure.", 404)
    total = sum(r["market_value"] for r in held)
    weights = {r["symbol"]: r["market_value"] / total for r in held}
    rets = {s: _returns(bars[s]) for s in weights if s in bars}
    bench = _returns(bars.get(p.benchmark, []))
    days = sorted(set(bench).intersection(*[set(r) for r in rets.values()])) if rets and bench else []
    profiles = _profiles(list(weights))

    rows = []
    for s, w in sorted(weights.items(), key=lambda kv: -kv[1]):
        r = rets.get(s, {})
        common = [d for d in days if d in r]
        xs, ys = [r[d] for d in common], [bench[d] for d in common]
        others = [o for o in weights if o != s and o in rets]
        corr = [c for c in (_corr(xs, [rets[o][d] for d in common]) for o in others) if c is not None]
        sd = _stdev(list(r.values()))
        rows.append({"symbol": s, "sector": (profiles.get(s) or {}).get("sector") or "Unknown", "weight_pct": round(w * 100, 2),
                     "value": round(w * total, 2), "volatility_pct": round(sd * math.sqrt(252) * 100, 1) if sd else None,
                     "beta": round(b, 2) if (b := _beta(xs, ys)) is not None else None,
                     "max_drawdown_pct": round(_max_drawdown([r[d] for d in sorted(r)]), 1) if r else None,
                     "avg_corr": round(sum(corr) / len(corr), 2) if corr else None})

    port = [sum(weights[s] * rets[s][d] for s in rets) for d in days]
    facts = [f"Portfolio value: ${total:,.2f} in {len(held)} positions"]
    top = rows[0]
    top3 = sum(r["weight_pct"] for r in rows[:3])
    facts.append(f"Largest holding: {top['symbol']} at {top['weight_pct']:.1f}%; top 3 = {top3:.1f}%")
    sectors: dict[str, float] = {}
    for r in rows:
        sectors[r["sector"]] = sectors.get(r["sector"], 0) + r["weight_pct"]
    big_sector = max(sectors.items(), key=lambda kv: kv[1])
    facts.append(f"Largest sector: {big_sector[0]} at {big_sector[1]:.1f}%")
    notes = ["Risk is measured on today's holdings as if held through the whole period (daily adjusted closes); it is not your "
             "actual past result. Value at risk is historical: the 5th-worst percentile of daily returns."]
    if len(port) >= 20:
        sd = _stdev(port)
        beta = _beta(port, [bench[d] for d in days])
        var95 = sorted(port)[max(0, int(len(port) * 0.05) - 1)]
        facts += [f"Volatility: {sd * math.sqrt(252) * 100:.1f}% a year",
                  f"Beta to {p.benchmark}: {beta:.2f}" if beta is not None else f"Beta to {p.benchmark}: n/a",
                  f"1-day 95% VaR: {var95 * 100:.2f}% (about ${-var95 * total:,.0f})",
                  f"Worst day: {min(port) * 100:.2f}%; max drawdown: {_max_drawdown(port):.1f}%"]
    else:
        notes.append("Too little shared price history to measure portfolio volatility and beta.")
    corrs = [r["avg_corr"] for r in rows if r["avg_corr"] is not None]
    if corrs:
        avg = sum(corrs) / len(corrs)
        facts.append(f"Average correlation between holdings: {avg:.2f} ({'move closely together' if avg > 0.6 else 'moderate' if avg > 0.3 else 'well spread'})")
    if top["weight_pct"] > 25:
        notes.append(f"{top['symbol']} is over 25% of the portfolio; one stock drives much of the risk.")
    sector_rows = [{"sector": k, "weight_pct": round(v, 2)} for k, v in sorted(sectors.items(), key=lambda kv: -kv[1])]
    return ToolResult(
        tool="portfolio_risk", title=f"My portfolio risk ({p.period}, vs {p.benchmark})", inputs=p.model_dump(mode="json"),
        rows=rows, facts=facts, notes=notes,
        tables=[Table(title="Sectors", rows=sector_rows, columns=[Column(key="sector", label="Sector"), Column(key="weight_pct", label="Weight", unit="%")])],
        columns=[Column(key="symbol", label="Symbol"), Column(key="sector", label="Sector"), Column(key="weight_pct", label="Weight", unit="%"),
                 Column(key="value", label="Value", unit="USD"), Column(key="volatility_pct", label="Volatility (yr)", unit="%"),
                 Column(key="beta", label=f"Beta vs {p.benchmark}"), Column(key="max_drawdown_pct", label="Max drawdown", unit="%"),
                 Column(key="avg_corr", label="Avg correlation")],
        source=f"Your trades (Portfolio page) · {source}", as_of=now_iso())
