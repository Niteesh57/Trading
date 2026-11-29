"""Narrate stock-tab observations and keep each passage attached to the cell that supplied it."""
from datetime import date

from .report_models import ReportQuery


def amount(n, digits=2):
    for divisor, word in ((1e12, "trillion"), (1e9, "billion"), (1e6, "million")):
        if abs(n) >= divisor:
            return f"{n / divisor:,.2f}".rstrip("0").rstrip(".") + " " + word
    return f"{n:,.{digits}f}".rstrip("0").rstrip(".") if digits else f"{n:,.0f}"


def money(n):
    return ("−$" if n < 0 else "$") + amount(abs(n))


def spoken_date(value):
    if not value:
        return ""
    try:
        d = value if isinstance(value, date) else date.fromisoformat(str(value)[:10])
    except ValueError:
        return ""
    return f"{d.day} {d:%B %Y}"


def step(target, text):
    return {"target": target, "text": text}


def holdings(data, q, symbol):
    rows = data.rows
    if q.metric == "change":
        rows = [r for r in rows if r.change is not None]
        rows = sorted(rows, key=lambda r: abs(r.change), reverse=True)
    if not rows:
        detail = f" for {q.metric}" if q.metric and q.metric != "change" else ""
        return [step("holders", f"The Holders tab has no matching reported positions{detail} for {symbol}.")]
    seen_dates = set()
    steps = []
    for i, r in enumerate(rows[:2]):
        when = spoken_date(r.reported)
        date_clause = f" as of {when}" if when and when not in seen_dates else ""
        seen_dates.add(when)
        if q.metric == "insiders":
            line = f"{r.name} reported {r.transaction or 'an insider transaction'}{date_clause}."
        elif r.shares is not None:
            lead = "The largest reported position shown belongs to " if i == 0 and not q.metric else ""
            line = (f"{lead}{r.name}, with {amount(r.shares)} shares{date_clause}." if lead else
                    f"{r.name} reported {amount(r.shares)} shares{date_clause}.")
        else:
            line = f"{r.name} appears in the ownership filing{date_clause}."
        if r.fraction is not None:
            line += f" That represents {amount(r.fraction * 100)}% of outstanding shares."
        if r.change is not None and (q.metric or i == 0):
            line += (f" Its reported position {'increased' if r.change > 0 else 'decreased'} by {amount(abs(r.change) * 100)}%."
                     if r.change else " Its reported position was unchanged.")
        steps.append(step(r.target, line))
    return steps


def financials(data, q, symbol):
    year, base = data.year, data.base_year
    if not data.rows:
        years = ", ".join(str(y) for y in data.years[:5])
        detail = f" for {q.metric}" if q.metric else ""
        pair = f" for both {base} and {year}" if year and base else ""
        return [step("financials", f"The annual statements for {symbol} have no comparable readings{detail}{pair}." +
                     (f" Available fiscal years are {years}." if years else ""))]
    good = [r for r in data.rows if r.sentiment == "beneficial"]
    bad = [r for r in data.rows if r.sentiment in {"adverse", "risky"}]
    margins = {"net margin": ("net income", "net income common stockholders"), "operating margin": ("operating income",),
               "gross margin": ("gross profit",)}
    if q.metric in margins:
        income = next((r for r in data.rows if r.name.lower() in margins[q.metric]), None)
        sales = next((r for r in data.rows if r.name.lower() in {"total revenue", "operating revenue"} and income
                      and r.period == income.period and r.base == income.base), None)
        if not income or not sales or min(sales.previous, sales.value) <= 0:
            return [step("financials", f"The statements do not have comparable profit and revenue figures for the {q.metric} in both fiscal years.")]
        before, after = 100 * income.previous / sales.previous, 100 * income.value / sales.value
        movement = "unchanged" if before == after else f"{'up' if after > before else 'down'} {amount(abs(after - before), 1)} percentage points"
        return [step(income.target, f"{q.metric.capitalize()} was {amount(after, 1)}% in fiscal {year}, {movement} from {amount(before, 1)}% in {base}."),
                step(sales.target, f"That compares {money(income.value)} of {income.name.lower()} with {money(sales.value)} of revenue in {year}.")]
    if q.focus in {"weaknesses", "watch"}:
        rows = bad[:2]
    elif q.focus == "strengths":
        rows = good[:2]
    else:
        rows = [*good[:1], *bad[:1]]
        for r in data.rows:
            if len(rows) >= 3: break
            if r not in rows: rows.append(r)
    if not rows:
        description = "a deterioration" if q.focus in {"weaknesses", "watch"} else "an improvement"
        return [step(data.rows[0].target, f"For fiscal {year} versus {base}, the comparable lines shown do not identify {description}.")]
    steps = []
    for i, r in enumerate(rows):
        direction = "rose" if r.value > r.previous else "fell" if r.value < r.previous else "was unchanged"
        label = r.name
        lead = f"For fiscal {year} compared with {base}, {label.lower()}" if i == 0 else label
        fmt = (lambda v: amount(v)) if "shares" in label.lower() else money
        change = abs((r.value-r.previous)/r.previous)*100 if r.previous > 0 and r.value >= 0 else None
        pct = f" {amount(change, 1)}%" if change and change >= .05 else ""
        line = (f"{lead} {direction}{pct}, from {fmt(r.previous)} to {fmt(r.value)}." if r.value != r.previous else
                f"{lead} stayed at {fmt(r.value)}.")
        if r.older is not None and r.older_period:
            line += f" In {r.older_period.year}, it was {fmt(r.older)}."
        revenue = next((x for x in data.rows if x.name.casefold() in {"total revenue", "operating revenue"}
                        and (x.period, x.base) == (r.period, r.base) and x.value > 0 and x.previous > 0), None)
        if revenue and r.name.casefold() in {"net income", "net income common stockholders", "operating income", "gross profit"}:
            margin = {"operating income": "Operating", "gross profit": "Gross"}.get(r.name.casefold(), "Net")
            old, new = 100 * r.previous / revenue.previous, 100 * r.value / revenue.value
            line += f" {margin} margin went from {amount(old, 1)}% to {amount(new, 1)}%."
            if new < old:
                line += " Watch whether the company can retain more profit from each dollar of sales."
        elif r.sentiment in {"risky","adverse"}:
            key = label.lower()
            if "debt" in key: line += " Higher borrowing makes interest costs and debt coverage worth watching."
            elif "expense" in key or "cost" in key: line += " Watch whether revenue grows fast enough to absorb those costs."
            elif "cash flow" in key: line += " Less cash was available from this activity. Watch whether cash generation recovers."
            elif "income" in key or "profit" in key or "eps" in key:
                line += " This is a pressure point for earnings. Watch whether profitability recovers in the next report."
            elif "revenue" in key: line += " The business brought in less revenue. Watch whether sales recover in the next reporting period."
        steps.append(step(r.target, line))
    return steps


_PERIODS = {"0q": "current quarter", "+1q": "next quarter", "0y": "current fiscal year", "+1y": "next fiscal year", "LTG": "long term"}


def estimates(data, q, symbol):
    categories = [q.metric] if q.metric else ["eps", "revenue"]
    steps = []
    for cat in categories:
        group = [r for r in data.rows if r.category == cat and (not q.horizon or r.period == q.horizon)]
        group.sort(key=lambda r: {"+1q": 0, "0q": 1, "0y": 2, "+1y": 3}.get(r.period, 4))
        for r in group:
            when = _PERIODS.get(r.period, r.period)
            if cat == "revisions" and (r.up is not None or r.down is not None):
                counts = [f"{n} {label}" for n,label in ((r.up,"upward"),(r.down,"downward")) if n is not None]
                line = f"For the {when}, the table lists {' and '.join(counts)} earnings estimate revisions in the past 30 days."
            elif cat == "growth" and r.mean is not None:
                line = f"For the {when}, analysts estimate {amount(r.mean * 100, 1)}% growth for {symbol}."
                if r.prior is not None: line += f" The S&P 500 estimate is {amount(r.prior * 100, 1)}%."
            elif cat == "trend" and r.mean is not None:
                line = f"The {when} earnings estimate is {money(r.mean)} per share."
                if r.prior is not None: line += f" It was {money(r.prior)} 90 days ago."
            elif cat in {"eps","revenue"} and r.mean is not None:
                measure = "earnings of " + money(r.mean) + " per share" if cat == "eps" else "revenue of " + money(r.mean)
                line = f"For the {when}, {str(r.count) + ' analysts' if r.count else 'analysts'} estimate {measure}."
                if r.prior is not None:
                    line += f" The year-ago figure was {money(r.prior)}."
                if q.metric and r.low is not None and r.high is not None:
                    line += f" Estimates range from {money(r.low)} to {money(r.high)}."
            else: continue
            steps.append(step(r.target, line))
            break
    return steps or [step("estimates", f"The Estimates tab has no published {q.metric or 'consensus'} figures for {symbol} for the requested period.")]


def analysts(data, q, symbol):
    steps = []
    if q.metric in {"", "ratings"} and data.ratings and sum(data.ratings):
        positive, neutral, negative = sum(data.ratings[:2]), data.ratings[2], sum(data.ratings[3:])
        total = positive + neutral + negative
        groups = [(positive, "favorable"), (neutral, "neutral"), (negative, "unfavorable")]
        majority = next((name for n,name in groups if n > total/2), None)
        lead = f"A majority of analysts covering {symbol} are {majority}." if majority else f"Analysts covering {symbol} have no majority view."
        parts = [f"{n} are {name}" for n,name in groups if n]
        steps.append(step("analysts", f"{lead} Of {total} current ratings, " + " and ".join(parts) + "."))
    if q.metric in {"", "targets"} and data.mean is not None:
        line = f"The average analyst price target is {money(data.mean)}."
        if data.spot is not None and data.spot > 0:
            diff = (data.mean / data.spot - 1) * 100
            line += f" That is {amount(abs(diff), 1)}% {'above' if diff >= 0 else 'below'} the displayed price of {money(data.spot)}."
        if data.low is not None and data.high is not None:
            line += f" Targets range from {money(data.low)} to {money(data.high)}."
        steps.append(step("analyst_targets", line))
    if q.metric == "changes" and data.firm and data.grade:
        before = f" from {data.prior_grade}" if data.prior_grade else ""
        when = f" on {spoken_date(data.reported)}" if data.reported else ""
        steps.append(step("analyst_change_latest", f"{data.firm} reported a rating of {data.grade}{before}{when}."))
    return steps or [step("analyst_changes" if q.metric == "changes" else "analyst_targets" if q.metric == "targets" else "analysts",
                         f"The Analysts tab has no published {q.metric or 'consensus'} figures for {symbol} in this view.")]


def options(data, q, symbol):
    if q.expiration and q.expiration != data.expiration:
        return [step("options", f"The options chain has no selectable expiration for {spoken_date(q.expiration)}.")]
    if not data.has_chain:
        return [step("options", f"The dashboard has no option chain to inspect for {symbol}.")]
    expiry = " expiring " + spoken_date(data.expiration) if data.expiration else ""
    spot = f"{symbol} is quoted at {money(data.spot)}. " if data.spot and data.spot > 0 else ""
    if not data.rows:
        detail = f" at the {money(q.strike)} strike" if q.strike else ""
        return [step("options", spot + f"The chain{expiry} has no matching reported positive {q.side if q.side != 'both' else 'contract'} volume{detail}.")]
    steps = []
    for i,r in enumerate(data.rows[:1 if q.strike else 2]):
        quantities = [(r.calls,"calls"), (r.puts,"puts")]
        counts = [f"{n:,} {side}" for n,side in quantities if n is not None and q.side in {"both", side}]
        if not counts:
            steps.append(step(r.target, spot + f"Volume is unavailable for the {money(r.strike)} strike{expiry}."))
            continue
        if q.strike:
            line = spot + f"At {money(r.strike)}{expiry}, the chain shows {' and '.join(counts)} traded."
        elif i == 0:
            label = "combined" if q.side == "both" else q.side[:-1]
            lead = "shares the highest" if data.tied > 1 else "has the highest"
            line = spot + f"The {money(r.strike)} strike {lead} reported {label} volume for contracts{expiry}, with {' and '.join(counts)} traded."
        else:
            line = f"The {money(r.strike)} strike also saw activity, with {' and '.join(counts)} traded."
        steps.append(step(r.target, line))
    return steps


def statistics(data, q, symbol):
    rows = data.rows
    if q.metric:
        words = q.metric.casefold()
        rows = [r for r in rows if words in r.label.casefold() or words.replace(" ", "_") == r.hint]
    else:
        ordered = ["market_cap", "pe_ratio", "net_margin", "beta"]
        rows = sorted(rows, key=lambda r: ordered.index(r.hint) if r.hint in ordered else len(ordered))
    meanings = {"market_cap": "That is the market value of the company’s outstanding shares.",
                "pe_ratio": "It compares the share price with earnings over the past twelve months.",
                "forward_pe": "It compares the share price with expected earnings.",
                "net_margin": "This is the share of revenue that remains as profit.",
                "beta": "It measures how sensitively the stock has moved relative to the market.",
                "operating_margin": "This is the share of revenue left after operating costs.",
                "dividend_yield": "This expresses the annual dividend as a share of the stock price."}
    return [step(r.target, f"{r.label} is {r.value}." + (" " + meanings[r.hint] if r.hint in meanings else ""))
            for r in rows[:1 if q.metric else 3]] or [step("statistics", f"Key statistics has no reported {q.metric or 'figures'} for {symbol}.")]


_HANDLERS = {"holders": holdings, "financials": financials, "estimates": estimates, "analysts": analysts, "options": options, "statistics": statistics}


def explain(action, data, symbol):
    if not data or action["topic"] != data.kind:
        raise ValueError("The requested stock report did not match the displayed tab.")
    q = ReportQuery.model_validate(action["report"])
    if data.kind == "financials" and (
            (q.year is not None and q.year != data.year) or (q.base_year is not None and q.base_year != data.base_year) or
            any(r.period.year != data.year or r.base.year != data.base_year or (q.statement and r.statement != q.statement) for r in data.rows)):
        raise ValueError("The statement readings do not match the requested fiscal periods.")
    if data.kind == "options" and q.strike and any(r.strike != q.strike for r in data.rows):
        raise ValueError("The option chain readings do not match the requested strike.")
    steps = _HANDLERS[data.kind](data, q, symbol)
    evidence = [{"source": f"{symbol} · {data.kind} · dashboard", "text": s["text"], "in_brief": True} for s in steps]
    return steps, evidence
