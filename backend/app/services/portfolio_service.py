"""Portfolio maths from a user's trades: positions (average cost method), realised and unrealised P&L,
CSV import, and the check that a sell never exceeds the shares held at that date.

Average cost method: a buy adds its quantity and cost (quantity x price + fees) to the position; a sell removes
quantity x average cost from the cost basis, and its realised P&L is quantity x (sell price - average cost) - fees.
The average cost does not change on a sell. Short selling is not supported.
"""
import csv
import io
import re
from datetime import date, datetime
from typing import Any, Iterable

EPS = 1e-9
SIDES = {"buy": "buy", "b": "buy", "bought": "buy", "long": "buy", "sell": "sell", "s": "sell", "sold": "sell"}
SYMBOL = re.compile(r"^[A-Z][A-Z0-9.\-^=]{0,14}$")


class TradeError(ValueError):
    pass


def _day(value: Any) -> date:
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value)[:10])


def normalize(trade: dict[str, Any]) -> dict[str, Any]:
    """Validate and clean one trade (from the API or a CSV row). Raises TradeError with a plain message."""
    symbol = str(trade.get("symbol") or "").strip().upper()
    if not SYMBOL.match(symbol):
        raise TradeError(f"'{trade.get('symbol')}' is not a valid symbol.")
    side = SIDES.get(str(trade.get("side") or "").strip().lower())
    if not side:
        raise TradeError("Side must be buy or sell.")
    try:
        quantity = float(trade.get("quantity"))
        price = float(trade.get("price"))
        fees = float(trade.get("fees") or 0)
    except (TypeError, ValueError):
        raise TradeError("Quantity, price and fees must be numbers.") from None
    if not quantity > 0:
        raise TradeError("Quantity must be more than 0.")
    if not price > 0:
        raise TradeError("Price must be more than 0.")
    if fees < 0:
        raise TradeError("Fees cannot be negative.")
    try:
        traded_at = _day(trade.get("traded_at"))
    except (TypeError, ValueError):
        raise TradeError("Date must look like 2026-01-31.") from None
    if traded_at > date.today():
        raise TradeError("The trade date is in the future.")
    note = trade.get("note")
    note = str(note).strip()[:500] if note not in (None, "") else None
    return {"symbol": symbol, "side": side, "quantity": quantity, "price": price, "fees": fees, "traded_at": traded_at, "note": note}


def _ordered(trades: Iterable[dict]) -> list[dict]:
    return sorted(trades, key=lambda t: (_day(t["traded_at"]), 0 if t["side"] == "buy" else 1, t.get("id") or 0))


def positions(trades: Iterable[dict]) -> dict[str, Any]:
    """{'positions': {symbol: {...}}, 'realized': [sell events], 'problems': [...]}. Same-day buys count before sells."""
    book: dict[str, dict] = {}
    realized, problems = [], []
    for t in _ordered(trades):
        s = t["symbol"]
        p = book.setdefault(s, {"symbol": s, "quantity": 0.0, "cost_basis": 0.0, "realized_pnl": 0.0, "fees": 0.0,
                                "bought": 0.0, "sold": 0.0, "trades": 0, "first_trade": _day(t["traded_at"]), "last_trade": None})
        q, price, fees = float(t["quantity"]), float(t["price"]), float(t.get("fees") or 0)
        p["trades"] += 1
        p["fees"] += fees
        p["last_trade"] = _day(t["traded_at"])
        if t["side"] == "buy":
            p["quantity"] += q
            p["cost_basis"] += q * price + fees
            p["bought"] += q * price
            continue
        if q > p["quantity"] + EPS:
            problems.append(f"Sell of {q:g} {s} on {_day(t['traded_at'])} is more than the {p['quantity']:g} shares held then.")
            q = p["quantity"]
            if q <= EPS:
                continue
        avg = p["cost_basis"] / p["quantity"]
        pnl = q * (price - avg) - fees
        realized.append({"symbol": s, "day": _day(t["traded_at"]), "quantity": q, "price": price, "avg_cost": avg,
                         "pnl": pnl, "proceeds": q * price - fees})
        p["realized_pnl"] += pnl
        p["sold"] += q * price
        p["cost_basis"] -= avg * q
        p["quantity"] -= q
        if p["quantity"] <= EPS:
            p["quantity"], p["cost_basis"] = 0.0, 0.0
    for p in book.values():
        p["avg_cost"] = p["cost_basis"] / p["quantity"] if p["quantity"] > EPS else None
    return {"positions": book, "realized": realized, "problems": problems}


def check(trades: Iterable[dict]) -> None:
    """Raise TradeError when the trades would sell more shares than were held at some date."""
    problems = positions(trades)["problems"]
    if problems:
        raise TradeError(problems[0])


def valuation(trades: Iterable[dict], quotes: dict[str, dict]) -> dict[str, Any]:
    """Positions priced with quotes {symbol: {'price', 'previous_close'}}. A symbol without a quote keeps its
    cost figures and gets None for market values, never a guessed price."""
    book = positions(trades)
    rows, missing = [], []
    for s, p in sorted(book["positions"].items()):
        q = quotes.get(s) or {}
        price, prev = q.get("price"), q.get("previous_close")
        open_ = p["quantity"] > EPS
        row = {**p, "price": price, "market_value": None, "unrealized_pnl": None, "unrealized_pct": None,
               "day_change": None, "day_change_pct": None, "open": open_}
        if open_ and price is None:
            missing.append(s)
        if open_ and price is not None:
            row["market_value"] = p["quantity"] * price
            row["unrealized_pnl"] = row["market_value"] - p["cost_basis"]
            row["unrealized_pct"] = row["unrealized_pnl"] / p["cost_basis"] * 100 if p["cost_basis"] else None
            if prev:
                row["day_change"] = p["quantity"] * (price - prev)
                row["day_change_pct"] = (price / prev - 1) * 100
        row["total_pnl"] = p["realized_pnl"] + (row["unrealized_pnl"] or 0)
        rows.append(row)
    total_mv = sum(r["market_value"] or 0 for r in rows)
    for r in rows:
        r["allocation_pct"] = r["market_value"] / total_mv * 100 if r["market_value"] and total_mv else None
    priced = [r for r in rows if r["open"] and r["market_value"] is not None]
    totals = {
        "market_value": total_mv,
        "cost_basis": sum(r["cost_basis"] for r in priced),
        "unrealized_pnl": sum(r["unrealized_pnl"] for r in priced),
        "realized_pnl": sum(r["realized_pnl"] for r in rows),
        "day_change": sum(r["day_change"] or 0 for r in priced),
        "open_positions": sum(1 for r in rows if r["open"]),
    }
    totals["total_pnl"] = totals["realized_pnl"] + totals["unrealized_pnl"]
    return {"rows": rows, "realized": book["realized"], "problems": book["problems"], "missing_prices": missing, "totals": totals}


# ---------------------------------------------------------------- CSV import
ALIASES = {
    "symbol": {"symbol", "ticker", "stock", "instrument"},
    "side": {"side", "action", "type", "buy/sell", "transaction", "transaction type"},
    "quantity": {"quantity", "qty", "shares", "units", "amount"},
    "price": {"price", "fill price", "avg price", "price per share", "execution price"},
    "fees": {"fees", "fee", "commission", "commissions"},
    "traded_at": {"traded_at", "date", "trade date", "trade_date", "executed", "time", "datetime"},
    "note": {"note", "notes", "comment", "memo"},
}
DATE_FORMATS = ("%Y-%m-%d", "%m/%d/%Y", "%d/%m/%Y", "%m/%d/%y", "%Y/%m/%d", "%d-%b-%Y", "%b %d, %Y")


def _parse_date(text: str) -> date:
    text = text.strip()
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).date()
    except ValueError:
        raise TradeError(f"Unrecognised date '{text}'. Use YYYY-MM-DD.") from None


def parse_csv(text: str, max_rows: int = 2000) -> tuple[list[dict], list[str]]:
    """(trades, errors). The header row names the columns: symbol, side, quantity, price, date, and optionally fees
    and note (common broker names such as ticker, action, shares, commission, trade date also work)."""
    if not text or not text.strip():
        return [], ["The file is empty."]
    reader = csv.reader(io.StringIO(text.strip().lstrip("﻿")))
    rows = list(reader)
    header = [h.strip().lower() for h in rows[0]]
    index = {}
    for key, names in ALIASES.items():
        for i, h in enumerate(header):
            if h in names and key not in index:
                index[key] = i
    missing = [k for k in ("symbol", "side", "quantity", "price", "traded_at") if k not in index]
    if missing:
        return [], [f"Missing column(s): {', '.join('date' if m == 'traded_at' else m for m in missing)}. "
                    "The first row must name the columns: symbol, side, quantity, price, date (fees and note optional)."]
    if len(rows) - 1 > max_rows:
        return [], [f"Too many rows: at most {max_rows} trades per import."]
    trades, errors = [], []
    for n, raw in enumerate(rows[1:], start=2):
        if not any(c.strip() for c in raw):
            continue
        get = lambda k: raw[index[k]].strip() if k in index and index[k] < len(raw) else ""  # noqa: E731
        try:
            item = {k: get(k) for k in ALIASES}
            for k in ("quantity", "price", "fees"):
                item[k] = item[k].replace("$", "").replace(",", "") or ("0" if k == "fees" else "")
            item["quantity"] = str(abs(float(item["quantity"]))) if item["quantity"] else ""
            item["traded_at"] = _parse_date(item["traded_at"])
            trades.append(normalize(item))
        except (TradeError, ValueError) as err:
            errors.append(f"Row {n}: {err}")
    if not trades and not errors:
        errors.append("No trades were found in the file.")
    return trades, errors


def serialize(trade: dict) -> dict:
    out = dict(trade)
    for k in ("traded_at", "created_at", "updated_at"):
        if isinstance(out.get(k), (date, datetime)):
            out[k] = out[k].isoformat()
    return out


def quotes_from_bars(bars: dict[str, list[dict]]) -> dict[str, dict]:
    """Latest close and the one before, from daily bars."""
    out = {}
    for s, b in bars.items():
        if b:
            out[s] = {"price": b[-1]["close"], "previous_close": b[-2]["close"] if len(b) > 1 else None, "day": b[-1]["day"]}
    return out

