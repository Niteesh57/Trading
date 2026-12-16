"""Options research: one stock's option chain, and a transparent ranking of the most tradable contracts.

Chains come from the site's own options fetch (services/yfinance_service.get_ticker_options, delayed Yahoo Finance data).
Yahoo gives no greeks, so delta is estimated with Black-Scholes from the contract's implied volatility and says so.
Research and education only: the ranking measures liquidity and cost, not expected profit.
"""
import math
from datetime import date
from typing import Literal

from pydantic import Field

from .base import Column, Table, ToolError, ToolInput, ToolResult, now_iso, register, report
from .live import Symbol

RISK_FREE = 0.04
DISCLAIMER = ("Research and education only, not investment advice. Options can lose their whole value quickly; the score ranks "
              "liquidity and cost, not the chance of profit.")
WEIGHTS = {"liquidity": 0.30, "spread": 0.25, "iv": 0.20, "distance": 0.15, "time": 0.10}
FORMULA = ("score = 30% liquidity (average percentile of volume and open interest) + 25% tight spread (1 - spread percentile) + "
           "20% lower implied volatility (1 - IV percentile within the same stock) + 15% closeness to spot "
           "(1 - |distance| / max distance) + 10% time fit (1 - |days to expiry - target| / range).")


def _chain(symbol: str, expiration: str | None = None) -> dict:
    from ...services import yfinance_service
    return yfinance_service.get_ticker_options(symbol, expiration)


def _num(v):
    return float(v) if isinstance(v, (int, float)) and math.isfinite(v) else None


def _r(v, n=2):
    return round(v, n) if isinstance(v, (int, float)) and math.isfinite(v) else None


def _ncdf(x: float) -> float:
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def bs_delta(spot: float, strike: float, years: float, iv: float, call: bool, rate: float = RISK_FREE) -> float | None:
    """Black-Scholes delta, no dividends. None when an input is missing or zero."""
    if not spot or not strike or not iv or iv <= 0 or years <= 0:
        return None
    d1 = (math.log(spot / strike) + (rate + iv * iv / 2) * years) / (iv * math.sqrt(years))
    return _ncdf(d1) if call else _ncdf(d1) - 1


def days_to(expiration: str, today: date) -> int:
    return (date.fromisoformat(expiration) - today).days


def contract_rows(chain: dict, side: str, max_distance_pct: float | None, min_volume: int, today: date) -> list[dict]:
    spot = _num(chain.get("underlying_price"))
    exp = chain.get("selected_expiration")
    dte = days_to(exp, today) if exp else None
    out = []
    for kind in (["calls", "puts"] if side == "both" else [side]):
        call = kind == "calls"
        for c in chain.get(kind) or []:
            strike = _num(c.get("strike"))
            if strike is None:
                continue
            distance = (strike / spot - 1) * 100 if spot else None
            if max_distance_pct is not None and distance is not None and abs(distance) > max_distance_pct:
                continue
            volume = _num(c.get("volume")) or 0
            if volume < min_volume:
                continue
            bid, ask = _num(c.get("bid")), _num(c.get("ask"))
            mid = (bid + ask) / 2 if bid and ask and ask >= bid else None
            iv = _num(c.get("impliedVolatility"))
            delta = bs_delta(spot, strike, max(dte or 0, 0.5) / 365, iv, call) if spot and iv else None
            out.append({"contract": c.get("contractSymbol") or "", "type": "call" if call else "put", "expiration": exp, "days": dte,
                        "strike": strike, "last": _num(c.get("lastPrice")), "bid": bid, "ask": ask, "mid": mid,
                        "spread_pct": (ask - bid) / mid * 100 if mid else None, "volume": int(volume),
                        "open_interest": int(_num(c.get("openInterest")) or 0), "iv_pct": iv * 100 if iv is not None else None,
                        "delta": delta, "distance_pct": distance,
                        "moneyness": "ITM" if c.get("inTheMoney") else "OTM"})
    return out


def _fetch(symbol: str, expiration: str | None = None) -> dict:
    try:
        chain = _chain(symbol, expiration)
    except Exception:
        chain = None
    if not chain or not chain.get("has_options"):
        raise ToolError(f"No option chain is available for {symbol} right now"
                        + (f" ({chain['error']})" if chain and chain.get("error") else "") + ". It may have no listed options.", 404)
    return chain


def _pick_expirations(expirations: list[str], today: date, min_days: int, max_days: int, count: int) -> list[str]:
    return [e for e in expirations if min_days <= days_to(e, today) <= max_days][:count]


CHAIN_COLUMNS = [
    Column(key="type", label="Type"), Column(key="strike", label="Strike", unit="USD"), Column(key="bid", label="Bid", unit="USD"),
    Column(key="ask", label="Ask", unit="USD"), Column(key="last", label="Last", unit="USD"), Column(key="spread_pct", label="Spread", unit="%"),
    Column(key="volume", label="Volume"), Column(key="open_interest", label="Open int."), Column(key="iv_pct", label="IV", unit="%"),
    Column(key="delta", label="Delta (est.)"), Column(key="distance_pct", label="From spot", unit="%"), Column(key="moneyness", label="ITM/OTM"),
]


def _round_row(r: dict) -> dict:
    out = dict(r)
    for k in ("strike", "last", "bid", "ask", "mid", "spread_pct", "iv_pct", "distance_pct"):
        out[k] = _r(r.get(k))
    out["delta"] = _r(r.get("delta"), 3)
    return out


# ---------------------------------------------------------------- options_chain
class ChainInput(ToolInput):
    symbol: Symbol
    expiration: date | None = Field(default=None, description="Exact expiry date; when empty the expiry nearest to target_days is used")
    target_days: int = Field(default=30, ge=0, le=900, description="Pick the expiry closest to this many days away when no expiration is given")
    side: Literal["calls", "puts", "both"] = "both"
    max_strike_distance_pct: float | None = Field(default=15, ge=0.5, le=200, description="Only strikes within this percent of the stock price")
    min_volume: int = Field(default=0, ge=0)
    limit: int = Field(default=40, ge=1, le=120)


@register("options_chain", "Option chain for one stock",
          "One stock's option chain for an expiry: strikes, bid/ask, spread, last price, volume, open interest, implied "
          "volatility and an estimated delta, for calls, puts or both, near the money by default. Also lists every expiry "
          "and the put/call ratios. Use for 'AAPL options chain', 'NVDA calls expiring next month', 'implied volatility on TSLA'.",
          ChainInput)
def options_chain(p: ChainInput) -> ToolResult:
    today = date.today()
    first = _fetch(p.symbol)
    expirations = first.get("expirations") or []
    if p.expiration:
        want = p.expiration.isoformat()
        if want not in expirations:
            raise ToolError(f"{p.symbol} has no options expiring on {want}. Expiries: {', '.join(expirations[:12])}.", 404)
    else:
        want = min(expirations, key=lambda e: abs(days_to(e, today) - p.target_days)) if expirations else None
    chain = first if want in (None, first.get("selected_expiration")) else _fetch(p.symbol, want)
    rows = contract_rows(chain, p.side, p.max_strike_distance_pct, p.min_volume, today)
    spot = _num(chain.get("underlying_price"))
    rows.sort(key=lambda r: (r["type"], r["strike"]))
    if len(rows) > p.limit and spot:  # keep the strikes closest to the money
        rows = sorted(sorted(rows, key=lambda r: abs(r["strike"] - spot))[:p.limit], key=lambda r: (r["type"], r["strike"]))
    rows = [_round_row(r) for r in rows[:p.limit]]
    summary = chain.get("summary") or {}
    atm = [r for r in contract_rows(chain, "both", None, 0, today) if r["iv_pct"]]
    atm_iv = min(atm, key=lambda r: abs(r["strike"] - spot))["iv_pct"] if atm and spot else None
    facts = [f"Stock price: ${spot:,.2f}" if spot else "Stock price: n/a", f"Expiry: {chain.get('selected_expiration')} ({days_to(chain['selected_expiration'], today)} days)",
             f"At-the-money IV: {atm_iv:.1f}%" if atm_iv else "At-the-money IV: n/a"]
    if summary.get("put_call_volume_ratio") is not None:
        facts.append(f"Put/call volume ratio: {summary['put_call_volume_ratio']}")
    if summary.get("total_call_open_interest") is not None:
        facts.append(f"Open interest: {int(summary['total_call_open_interest']):,} calls / {int(summary.get('total_put_open_interest') or 0):,} puts")
    exp_rows = [{"expiration": e, "days": days_to(e, today)} for e in expirations]
    notes = ["Delayed Yahoo Finance data. Delta is estimated with Black-Scholes from each contract's implied volatility "
             f"(risk-free rate {RISK_FREE:.0%}, no dividends); Yahoo provides no greeks.", DISCLAIMER]
    if p.max_strike_distance_pct is not None:
        notes.insert(0, f"Strikes within {p.max_strike_distance_pct:g}% of the stock price.")
    if not rows:
        notes.append("No contracts matched. Widen the strike distance or lower min_volume.")
    return ToolResult(
        tool="options_chain", title=f"{p.symbol} options · {chain.get('selected_expiration')} · {p.side}", inputs=p.model_dump(mode="json"),
        rows=rows, columns=CHAIN_COLUMNS, facts=facts, notes=notes,
        tables=[Table(title="All expiries", rows=exp_rows, columns=[Column(key="expiration", label="Expiry"), Column(key="days", label="Days")])],
        source="Yahoo Finance option chain (delayed)", as_of=now_iso())


# ---------------------------------------------------------------- best_options
def percentile(values: list[float | None]) -> list[float | None]:
    """Percentile rank 0..1 of each value among the non-missing values (ties share the average rank)."""
    present = sorted(v for v in values if v is not None)
    n = len(present)
    out = []
    for v in values:
        if v is None or n == 0:
            out.append(None)
            continue
        below = sum(1 for x in present if x < v)
        equal = sum(1 for x in present if x == v)
        out.append((below + (equal - 1) / 2) / (n - 1) if n > 1 else 0.5)
    return out


def score_contracts(rows: list[dict], max_distance: float, target_days: int, day_range: float) -> list[dict]:
    vol = percentile([math.log1p(r["volume"]) for r in rows])
    oi = percentile([math.log1p(r["open_interest"]) for r in rows])
    spread = percentile([r["spread_pct"] for r in rows])
    by_symbol: dict[str, list[int]] = {}
    for i, r in enumerate(rows):
        by_symbol.setdefault(r["symbol"], []).append(i)
    iv = [None] * len(rows)
    for idx in by_symbol.values():
        for i, v in zip(idx, percentile([rows[i]["iv_pct"] for i in idx])):
            iv[i] = v
    out = []
    for i, r in enumerate(rows):
        parts = {
            "liquidity": ((vol[i] or 0) + (oi[i] or 0)) / 2,
            "spread": 1 - spread[i] if spread[i] is not None else 0,
            "iv": 1 - iv[i] if iv[i] is not None else 0.5,
            "distance": max(0.0, 1 - abs(r["distance_pct"] or 0) / max_distance) if max_distance else 0.5,
            "time": max(0.0, 1 - abs((r["days"] or 0) - target_days) / day_range) if day_range else 1.0,
        }
        score = sum(WEIGHTS[k] * v for k, v in parts.items()) * 100
        out.append({**r, "score": score, **{f"{k}_score": v * 100 for k, v in parts.items()}})
    return sorted(out, key=lambda r: -r["score"])


class BestOptionsInput(ToolInput):
    symbols: list[Symbol] = Field(min_length=1, max_length=10)
    side: Literal["calls", "puts", "both"] = "calls"
    min_days: int = Field(default=7, ge=0, le=900)
    max_days: int = Field(default=60, ge=1, le=900)
    max_strike_distance_pct: float = Field(default=10, ge=0.5, le=100)
    min_volume: int = Field(default=10, ge=0)
    min_open_interest: int = Field(default=100, ge=0)
    expiries_per_symbol: int = Field(default=2, ge=1, le=4)
    limit: int = Field(default=15, ge=1, le=50)


@register("best_options", "Most tradable option contracts (transparent score)",
          "Rank option contracts on 1-10 stocks by a transparent score of liquidity (volume, open interest), bid/ask spread, "
          "implied volatility, distance from the stock price and days to expiry, for calls, puts or both within an expiry "
          "window and strike distance. Shows every component and the formula. Use for 'best option today on NVDA', 'most "
          "liquid AAPL calls next month', 'cheapest puts on SPY'. It ranks tradability, not expected profit.",
          BestOptionsInput)
def best_options(p: BestOptionsInput) -> ToolResult:
    if p.min_days > p.max_days:
        raise ToolError("min_days must not be more than max_days.")
    today = date.today()
    rows, skipped, problems = [], 0, []
    total = len(p.symbols)
    for n, symbol in enumerate(p.symbols, 1):
        report(n - 1, total, f"Loading {symbol} option chains")
        try:
            first = _fetch(symbol)
        except ToolError as err:
            problems.append(err.message)
            continue
        exps = _pick_expirations(first.get("expirations") or [], today, p.min_days, p.max_days, p.expiries_per_symbol)
        if not exps:
            problems.append(f"{symbol} has no expiry between {p.min_days} and {p.max_days} days.")
            continue
        for e in exps:
            try:
                chain = first if e == first.get("selected_expiration") else _fetch(symbol, e)
            except ToolError as err:
                problems.append(err.message)
                continue
            for r in contract_rows(chain, p.side, p.max_strike_distance_pct, p.min_volume, today):
                if r["open_interest"] < p.min_open_interest or r["spread_pct"] is None:
                    skipped += 1
                    continue
                rows.append({"symbol": symbol, **r})
    report(total, total, "Scoring contracts")
    if not rows:
        raise ToolError("No contracts passed the filters. " + " ".join(problems[:3])
                        + " Try a wider expiry window, a larger strike distance or lower minimum volume/open interest.", 404)
    target = (p.min_days + p.max_days) / 2
    scored = score_contracts(rows, p.max_strike_distance_pct, target, max(1.0, (p.max_days - p.min_days) / 2))
    out = []
    for r in scored[:p.limit]:
        row = _round_row(r)
        row.update({k: _r(r[k], 1) for k in ("score", "liquidity_score", "spread_score", "iv_score", "distance_score", "time_score")})
        out.append(row)
    top = out[0]
    facts = [f"Top contract: {top['symbol']} {top['type']} {top['strike']:g} exp {top['expiration']} (score {top['score']})",
             f"Contracts scored: {len(rows)}", f"Expiry window: {p.min_days}-{p.max_days} days"]
    columns = [Column(key="symbol", label="Symbol"), Column(key="type", label="Type"), Column(key="expiration", label="Expiry"),
               Column(key="days", label="Days"), Column(key="strike", label="Strike", unit="USD"), Column(key="mid", label="Mid", unit="USD"),
               Column(key="spread_pct", label="Spread", unit="%"), Column(key="volume", label="Volume"), Column(key="open_interest", label="Open int."),
               Column(key="iv_pct", label="IV", unit="%"), Column(key="delta", label="Delta (est.)"), Column(key="distance_pct", label="From spot", unit="%"),
               Column(key="score", label="Score")]
    parts = Table(title="Score components", rows=out, columns=[
        Column(key="symbol", label="Symbol"), Column(key="contract", label="Contract"), Column(key="score", label="Score"),
        Column(key="liquidity_score", label="Liquidity (30%)"), Column(key="spread_score", label="Spread (25%)"),
        Column(key="iv_score", label="Low IV (20%)"), Column(key="distance_score", label="Near spot (15%)"), Column(key="time_score", label="Time fit (10%)")])
    notes = [FORMULA, f"Filters: strikes within {p.max_strike_distance_pct:g}% of the stock price, volume ≥ {p.min_volume}, open interest ≥ "
             f"{p.min_open_interest}, a two-sided quote. {skipped} contracts were filtered out.",
             f"Delta is estimated with Black-Scholes from implied volatility (risk-free {RISK_FREE:.0%}).", DISCLAIMER] + problems[:5]
    return ToolResult(tool="best_options", title=f"Most tradable {p.side if p.side != 'both' else 'options'} · {', '.join(p.symbols[:5])}",
                      inputs=p.model_dump(mode="json"), rows=out, columns=columns, tables=[parts], facts=facts, notes=notes,
                      source="Yahoo Finance option chains (delayed)", as_of=now_iso())
