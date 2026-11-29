"""Translate dashboard data into attributable observations. Missing values stay missing."""
import logging
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib.parse import quote, urlsplit

from ..services import yfinance_service as market
from .models import Evidence
from .stock_reports import amount, spoken_date

logger = logging.getLogger(__name__)
_workers = ThreadPoolExecutor(max_workers=6, thread_name_prefix="assistant-research")


def number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None
    return value


def _date(value):
    if value is None or value in ("None", ""):
        return "date unavailable"
    if isinstance(value, str) and value.isdigit():
        value = int(value)
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    return str(value)[:32]


def _price(symbol, period):
    interval = "5m" if period in ("1d", "5d") else "1d"
    data = market.get_ticker_history(symbol, period=period, interval=interval, adjusted=True)
    bars = [c for c in data.get("candles", []) if number(c.get("close")) is not None and c["close"] > 0]
    if len(bars) < 2:
        return []
    first, last = bars[0], bars[-1]
    peak, drawdown = first["close"], 0
    for bar in bars:
        peak = max(peak, bar["close"])
        drawdown = max(drawdown, 100 * (1 - bar["close"] / peak))
    change = 100 * (last["close"] / first["close"] - 1)
    source = data.get("source_symbol", symbol)
    proxy = f" using {source} as its index proxy" if source != symbol else ""
    stale = " The feed returned its last available cached series." if data.get("is_stale") else ""
    text = (f"{symbol}{proxy} moved {change:+.2f}% from {_date(first['time'])} to {_date(last['time'])}. "
            f"The latest adjusted close in this series was {last['close']:,.2f}. "
            f"The largest peak-to-trough decline between closes was {drawdown:.2f}% over {len(bars)} bars.{stale}")
    return [Evidence(source="Yahoo Finance · adjusted price history", text=text,
                     url=f"https://finance.yahoo.com/quote/{quote(source, safe='')}/history/")]


def _fundamentals(symbol, _period):
    data = market.get_ticker_overview(symbol)
    notes = []
    margin = number(data.get("profitMargins"))
    if margin is not None:
        notes.append(f"The reported net margin was {margin:.1%}, indicating {'a loss' if margin < 0 else 'a profit' if margin > 0 else 'break-even earnings'} over the reporting period.")
    pe = number(data.get("trailingPE"))
    if pe is not None and pe > 0:
        notes.append(f"The share price was {pe:.1f} times trailing earnings.")
    beta = number(data.get("beta"))
    if beta is not None:
        notes.append(f"The reported beta was {beta:.2f}, a historical measure of sensitivity to market moves.")
    if not notes:
        return []
    return [Evidence(source="Yahoo Finance · company fundamentals", text=f"{symbol}. " + " ".join(notes),
                     url=f"https://finance.yahoo.com/quote/{quote(symbol, safe='')}/key-statistics/")]


def _analysts(symbol, _period):
    rows = market.get_ticker_analysts(symbol).get("recommendations", [])
    # 0m is the provider's current reporting bucket. Never silently substitute an older month.
    row = next((r for r in rows if r.get("period") == "0m"), {})
    counts = [number(row.get(k)) for k in ("strongBuy", "buy", "hold", "sell", "strongSell")]
    if any(n is None or n < 0 or not float(n).is_integer() for n in counts) or not sum(counts):
        return []
    strong, positive, neutral, negative, very_negative = map(int, counts)
    total = sum(map(int, counts))
    if strong + positive > total / 2:
        balance = "A majority of the reporting analysts gave favorable ratings."
    elif negative + very_negative > total / 2:
        balance = "A majority of the reporting analysts gave unfavorable ratings."
    elif neutral > total / 2:
        balance = "A majority of the reporting analysts gave neutral ratings."
    else:
        balance = "No direction received a majority of the reported ratings."
    text = (f"For {symbol}, Yahoo Finance lists {strong + positive} of {total} ratings as buy or strong buy, "
            f"{neutral} were hold and {negative + very_negative} were sell or strong sell in the current monthly bucket. "
            f"{balance} Public sentiment is outside this sample.")
    return [Evidence(source="Yahoo Finance · analyst recommendations", text=text,
                     url=f"https://finance.yahoo.com/quote/{quote(symbol, safe='')}/analysis/")]


def _news(symbol, _period):
    items = []
    for row in market.get_ticker_news(symbol).get("news", [])[:3]:
        title = str(row.get("title") or "").strip()[:400]
        if not title:
            continue
        url = str(row.get("url") or "")[:1500]
        parsed = urlsplit(url)
        items.append(Evidence(source=str(row.get("provider") or "Yahoo Finance")[:120],
                              text=f"{symbol} · {_date(row.get('published_at'))} · Reported headline: “{title}”",
                              url=url if parsed.scheme in ("http", "https") and parsed.hostname else None))
    return items


def _financials(symbol, _period):
    data = market.get_ticker_financials(symbol)
    lines = []
    for statement, metric in (("income_statement", "Total Revenue"), ("income_statement", "Net Income"),
                              ("cash_flow", "Operating Cash Flow")):
        annual = data.get(statement, {}).get("annual", {})
        values = next((r["values"] for r in annual.get("metrics", []) if r["name"] == metric), {})
        dates = sorted((d for d, v in values.items() if number(v) is not None), reverse=True)
        if dates:
            readings = " versus ".join(f"{values[d]:,.0f} for {d}" for d in dates[:2])
            lines.append(f"Annual {metric.lower()} was {readings} (reported currency units).")
    return [Evidence(source="Yahoo Finance · annual statements", text=symbol + ". " + " ".join(lines))] if lines else []


def _options(symbol, _period):
    data = market.get_ticker_options(symbol)
    summary = data.get("summary") or {}
    calls, puts = (number(summary.get(k)) for k in ("total_call_volume", "total_put_volume"))
    if not data.get("has_options") or calls is None or puts is None:
        return []
    ratio = f" The put/call volume ratio was {puts / calls:.2f}." if calls else ""
    return [Evidence(source="Yahoo Finance · option chain",
                     text=f"{symbol} contracts expiring {data['selected_expiration']} recorded call volume of {calls:,} "
                          f"and put volume of {puts:,}.{ratio} Volume alone does not identify the trade direction.")]


def _estimates(symbol, _period):
    rows = market.get_ticker_estimates(symbol).get("earnings_estimate", [])
    labels = {"0q": "current quarter", "+1q": "next quarter", "0y": "current fiscal year", "+1y": "next fiscal year"}
    lines = []
    for row in rows:
        period = row.get("period") or row.get("index")
        mean = number(row.get("avg"))
        if period in labels and mean is not None:
            count = number(row.get("numberOfAnalysts"))
            sample = f" from {count:g} analysts" if count is not None else ""
            lines.append(f"The {labels[period]} EPS estimate averaged {mean:.2f}{sample}.")
    return [Evidence(source="Yahoo Finance · earnings forecasts", text=symbol + ". " + " ".join(lines))] if lines else []


def _holders(symbol, _period):
    rows = market.get_ticker_holders(symbol).get("institutional_holders", [])
    items = []
    for row in rows[:3]:
        name = row.get("Holder") or row.get("holder")
        shares = number(row.get("Shares", row.get("shares")))
        if name and shares is not None:
            date = spoken_date(row.get("Date Reported") or row.get("dateReported"))
            when = f" as of {date}" if date else ""
            items.append(f"{str(name)[:150]} reported {amount(shares)} shares{when}.")
    return [Evidence(source="Yahoo Finance · institutional holdings", text=symbol + ". " + " ".join(items))] if items else []


_TOOLS = {"price": _price, "fundamentals": _fundamentals, "analysts": _analysts, "news": _news,
          "financials": _financials, "options": _options, "estimates": _estimates, "holders": _holders}


def _read(args):
    symbol, topic, period = args
    try:
        items = _TOOLS[topic](symbol, period)
        if items:
            return items
    except Exception:
        logger.warning("Assistant research unavailable for %s (%s)", symbol, topic)
    return [Evidence(source=f"Yahoo Finance · {topic}", text=f"{symbol}: sufficient {topic} data was unavailable for this review.")]


def collect(requests):
    jobs = dict.fromkeys((r.symbol, topic, r.period) for r in requests for topic in r.topics)
    return [e.model_dump(exclude_none=True) for items in _workers.map(_read, jobs) for e in items]
