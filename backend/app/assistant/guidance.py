"""Turn the inspected component's readings into spoken passages with matching screen targets."""
from types import SimpleNamespace

from . import briefing, provider, stock_reports
from .stock_planning import TABS
from .models import MarketBrief


def targets(topic):
    if topic == "active_indicators":
        return {"chart"}, None
    if topic == "stocks":
        return {"scanner", "universe", "indices", "premium"}, None
    if topic == "events":
        return {"calendar"}, None
    return {"ticker"}, TABS.get(topic, "overview")


def _step(target, text):
    return {"target": target, "text": text}


def _technical(topic, data, symbol, indicator):
    steps = []
    if not indicator or indicator == "ma":
        ma = data.ma.lower()
        if "bullish alignment" in ma:
            trend = "Price is above its 20-period moving average, which is above its 50-period average. That ordering points to an upward trend."
        elif "bearish alignment" in ma:
            trend = "Price is below its 20-period moving average, which is below its 50-period average. That ordering points to a downward trend."
        elif ma and ma not in {"n/a", "no data"}:
            status = data.ma.split("|", 1)[0].strip()
            trend = f"The moving-average reading is {status}. It compares the price with its recent trend."
        else:
            trend = "Moving averages help identify trend direction. There is no current moving-average reading here."
        steps.append(_step("ma", f"For {symbol}, {trend[0].lower()}{trend[1:]}"))
    if topic == "indicators" and indicator in (None, "rsi"):
        value = f" Its displayed reading is {data.rsi:.1f}" if data.rsi is not None else ""
        if value:
            value += f", classified as {data.rsi_status.lower()}." if data.rsi_status and data.rsi_status != "N/A" else "."
            if data.rsi_status.lower() == "overbought":
                value += " Gains have dominated the recent price moves."
            elif data.rsi_status.lower() == "oversold":
                value += " Losses have dominated the recent price moves."
        else:
            value = " The current value is unavailable."
        steps.append(_step("rsi", "The 14-period RSI measures momentum." + value))
    if topic == "indicators" and indicator in (None, "macd"):
        status = data.macd.lower()
        if status in {"bullish crossover", "bearish crossover"}:
            position = "above" if status.startswith("bullish") else "below"
            line = f"The dashboard shows a {status} on MACD. Its line is {position} the signal line."
        elif status and status != "n/a":
            line = f"The MACD reading is {status}. It helps check whether momentum supports the price trend."
        else:
            line = "MACD can help check whether momentum supports the trend. A current reading is unavailable."
        steps.append(_step("macd", line))
    if data.stale and steps:
        steps[0]["text"] += " These readings use cached price history."
    return steps


def inspect(action, outcome, message):
    """Compose only after the browser confirms the destination and supplies its own data."""
    page = outcome.page
    data = outcome.inspection
    topic = action["topic"]
    views, tab = targets(topic)
    if not page or data is None or page.view not in views or (tab and page.tab != tab) or (
            action.get("symbol") and action["symbol"] != page.symbol):
        raise ValueError("The displayed page changed before its data could be verified.")
    symbol = page.symbol or ""
    if action.get("report") is not None:
        return stock_reports.explain(action, data.report, symbol)
    evidence = []
    if topic in {"trend", "indicators"}:
        steps = _technical(topic, data, symbol, action.get("indicator") if topic == "indicators" else None)
    elif topic == "active_indicators":
        prefix = f"The {symbol} chart has {data.visible_count} visible indicator{'s' if data.visible_count != 1 else ''}. "
        if not action.get("indicator") and 0 < len(data.legend) < data.visible_count:
            prefix += f"Here are the first {len(data.legend)} in the legend. "
        bar = "at the crosshair" if data.crosshair else "at the latest bar"
        steps = [_step(row.target, (prefix if i == 0 else "") + (f"{row.name} shows {row.reading} {bar}." if row.reading else
                       f"{row.name} has no displayed value for this bar.")) for i, row in enumerate(data.legend)]
        if not steps:
            label = action.get("indicator")
            text = f"The {symbol} chart has no visible {label.upper()} indicator." if label else f"There are no visible indicators on the {symbol} chart."
            steps = [_step("chart_indicators", text)]
    elif topic == "opening":
        if data.opening is not None and data.previous and data.previous > 0:
            change = (data.opening / data.previous - 1) * 100
            direction = f"{abs(change):.2f}% {'above' if change > 0 else 'below'} the previous close" if change else "at the previous close"
            price = f"${data.opening:,.2f}" if data.currency == "USD" else f"{data.opening:,.2f} {data.currency}".strip()
            line = f"{symbol} opened at {price}, {direction}."
            if data.last_price is not None:
                where = "above" if data.last_price > data.opening else "below" if data.last_price < data.opening else "at"
                line += f" The latest displayed quote is {where} that opening price."
        else:
            line = f"The displayed quote for {symbol} is missing an opening price or a previous close for comparison."
        steps = [_step("opening", line)]
    elif topic == "analysts":
        counts = data.ratings
        total = sum(counts) if counts and min(counts) >= 0 else 0
        if total:
            favorable, hold, adverse = sum(counts[:2]), counts[2], sum(counts[3:])
            majority = next((name for count, name in ((favorable, "favorable"), (hold, "neutral"), (adverse, "unfavorable"))
                             if count > total / 2), None)
            lead = f"A majority of the analysts covering {symbol} are {majority}." if majority else f"No rating group has a majority for {symbol}."
            text = f"{lead} Of {total} current ratings, {favorable} are favorable, {hold} are neutral and {adverse} are unfavorable."
        else:
            text = f"The Analysts tab has no complete current rating counts for {symbol}, so it can’t establish a majority."
        steps = [_step("analysts", text)]
    elif topic == "stocks":
        steps = []
        for stock in data.stocks[:action.get("limit", 3)]:
            label = stock.name if stock.name and stock.name != stock.symbol else stock.symbol
            if stock.net is not None:
                line = f"{label} had a simulated net return of {stock.net:.2f}% in this ranking."
            elif stock.change is not None:
                move = f"{'up' if stock.change > 0 else 'down'} {abs(stock.change):.2f}%" if stock.change else "unchanged"
                line = f"{label} is {move} on the displayed list."
            else:
                line = f"{label} appears in the displayed ranking."
            if stock.score is not None:
                line += f" Its scanner momentum score is {stock.score:g}."
            steps.append(_step("stock_" + stock.symbol, line))
        if not steps:
            steps = [_step("stocks", "There are no further stocks in the current list." if action.get("after")
                           else "The current list has no stock rows to review.")]
    elif topic == "events":
        brief = MarketBrief.model_validate(action.get("brief") or {"topics": ["events"]})
        workspace = SimpleNamespace(view="calendar", page=data, controls=data.controls)
        evidence, summary = briefing.collect(brief, workspace, message)
        ids = [target for t, target in (("events", "events"), ("headlines", "market_news")) if t in brief.topics]
        steps = []
        for target, text in zip(ids, summary.split("\n\n")):
            day = brief.day or (data.calendar.day if data.calendar else None)
            verified_region = not brief.market_region or (data.calendar and data.calendar.market_region == brief.market_region)
            events = briefing.event_passages(data.calendar, day, message, text) if target == "events" and verified_region else []
            if events:
                steps.extend(_step(key, phrase) for key, phrase in events)
            else:
                if target == "events" and data.calendar and day != data.calendar.day:
                    target = ""
                steps.append(_step(target, text))
    else:
        label = "insights" if topic == "insights" else "upcoming company events"
        if data.excerpt and not any(phrase in data.excerpt.lower() for phrase in ("no third-party insights", "insights are unavailable", "no upcoming earnings")):
            text = provider.answer_page(message, data.excerpt, {"title": label, "symbol": symbol, "view": "ticker", "tab": "overview"})
        else:
            text = f"The {label} section has no published detail to report for {symbol}."
        steps = [_step(topic, text)]
    return steps, evidence
