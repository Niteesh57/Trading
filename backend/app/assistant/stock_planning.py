"""Translate stock research questions into a tab, a bounded report query and an optional navigation."""
import re

from .models import Inspect, Navigate, Plan
from .report_models import ReportQuery

TABS = {"holders": "holders", "estimates": "estimates", "financials": "financials", "analysts": "analysts",
        "options": "options", "statistics": "overview"}
_PATTERNS = {
    "holders": r"\b(?:holdings?|holders?|owners?|ownership|who owns|shareholders?|insiders?|institutions?|institutional)\b",
    "estimates": r"\b(?:estimates?|forecasts?|consensus eps|eps revisions?|revisions?|projected (?:earnings|revenue))\b",
    "financials": r"\b(?:financials?|income statement|balance sheet|cash flows?|fiscal year|year over year|previous years?|last year|what (?:has |has been |had |got )?(?:improved|worsened)|what got worse)\b",
    "analysts": r"\b(?:analysts?|ratings?|price targets?|upgrades?|downgrades?)\b",
    "options": r"\b(?:options?|option chain|strikes?|calls|puts|call volume|put volume)\b",
    "statistics": r"\b(?:key stat(?:istic)?s?|valuation|market cap|trailing p.?e|forward p.?e|price to book|dividend yield|beta)\b",
}
_METRICS = {
    "financials": (("gross margin", "gross margin"), ("operating margin", "operating margin"), ("(?:net|profit) margin", "net margin"),
                   ("free cash flow", "free cash flow"), ("operating cash flow", "operating cash flow"), ("operating income", "operating income"),
                   ("operating (?:expenses?|costs?)", "operating expense"), ("cost of revenue", "cost of revenue"), ("(?:net (?:profit|income)|bottom line)", "net income"),
                   ("gross profit", "gross profit"), ("(?:total )?debt", "total debt"), ("(?:total )?assets", "total assets"),
                   ("(?:earnings per share|eps)", "eps"), ("(?:sales|revenue)", "revenue")),
    "estimates": (("revisions?|revised", "revisions"), ("trend", "trend"), ("growth", "growth"), ("sales|revenue", "revenue"), ("earnings per share|eps", "eps")),
    "analysts": (("upgrades?|downgrades?|rating changes?", "changes"), ("targets?|upside|downside", "targets"), ("ratings?|consensus", "ratings")),
    "holders": (("black\\s?rock", "blackrock"), ("vanguard", "vanguard"), ("fmr", "fmr"), ("insider\\w*", "insiders"), ("chang\\w*|increas\\w*|reduc\\w*", "change")),
    "statistics": (("market cap", "market cap"), ("trailing p.?e", "trailing p/e"), ("forward p.?e", "forward p/e"),
                   ("p.?e ratio", "trailing p/e"), ("price to book", "price / book"), ("profit margin", "profit margin"),
                   ("dividend yield", "dividend yield"), ("operating margin", "operating margin"), ("beta", "beta"), ("earnings per share|eps", "eps")),
}
_STAT_NAMES = (("enterprise value", "enterprise_value"), ("(?:trailing )?p[/ .-]?e(?: ratio)?", "pe_ratio"),
               ("peg ratio", "peg_ratio"), ("price (?:to|/) sales", "ps_ratio"), ("price (?:to|/) book", "pb_ratio"),
               ("previous close", "prev_close"), ("day range", "day_range"), ("52.?week range", "week52_range"),
               ("average volume", "avg_volume"), ("shares outstanding", "shares_outstanding"), ("float", "float"),
               ("short ratio", "short_ratio"), ("(?:net |profit )?margin", "net_margin"), ("forward eps", "eps_estimate"),
               ("annual dividend", "dividend_rate"), ("payout ratio", "payout_ratio"),
               ("return on equity|roe", "roe"), ("return on assets|roa", "roa"))
_FOLLOW = re.compile(r"\b(?:what about|how about|and (?:the |in |for )?|what (?:else|could|needs|changed|improved|got|went)|"
                     r"what(?:s| is| was| are) (?:the )?(?:bad|good|weak|strong|downside|upside|risk|range|next|opposite)|"
                     r"why|more detail|tell me more|explain that|previous year|prior year|last year|next quarter|next year|"
                     r"better|worse|risk|weakness|watch|improve\w*|when (?:was|were|did)|largest|second|runners? up|that (?:level|strike|holder))\b")
_ALIASES = {"google": "GOOGL", "alphabet": "GOOGL", "nvidia": "NVDA", "apple": "AAPL", "microsoft": "MSFT",
            "amazon": "AMZN", "tesla": "TSLA", "meta": "META"}


def destination(topic, query, ws, symbol):
    tab = TABS[topic]
    actions = [] if ws.view == "ticker" and ws.tab == tab and ws.symbol == symbol else [
        Navigate(kind="navigate", view="ticker", tab=tab, symbol=symbol)]
    actions.append(Inspect(kind="inspect", topic=topic, symbol=symbol, report=query))
    return Plan(intent="answer", actions=actions)


def guide_plan(plan, ws, message):
    """Even when the model selects data research, open the corresponding report for single-stock questions."""
    if re.search(r"\b(?:without|don.t navigate|don.t move|do not (?:navigate|move|open)|stay (?:here|on))\b", message, re.I):
        return
    if plan.intent != "answer":
        return
    if all(isinstance(a, Navigate) and a.view == "ticker" for a in plan.actions) and len(plan.research) == 1:
        job = plan.research[0]
        if len(job.topics) == 1 and job.topics[0] in TABS:
            plan.actions = destination(job.topics[0], ReportQuery(), ws, job.symbol).actions
            plan.research = []
            return
    rebuilt = []
    view, tab, symbol = ws.view, ws.tab, ws.symbol
    for action in plan.actions:
        if isinstance(action, Navigate):
            view, tab, symbol = action.view, action.tab or "overview", action.symbol or symbol
        if isinstance(action, Inspect) and action.topic in TABS:
            action.report = action.report or ReportQuery()
            action.symbol = action.symbol or symbol
            if action.symbol and (view != "ticker" or tab != TABS[action.topic] or action.symbol != symbol):
                view, tab, symbol = "ticker", TABS[action.topic], action.symbol
                rebuilt.append(Navigate(kind="navigate", view=view, tab=tab, symbol=symbol))
        rebuilt.append(action)
    if len(rebuilt) <= 5:
        plan.actions = rebuilt


def _previous(previous, ws):
    if previous and ws.view == "ticker":
        for a, r in reversed(list(zip(previous["actions"], previous["results"] or []))):
            page = r.get("page") or {}
            if r.get("ok") and a.get("report") and page.get("symbol") == ws.symbol and page.get("tab") == ws.tab:
                return a, r.get("report_context") or {}
    return {}, {}


def _instrument(message, words, ws, lookup):
    for name, symbol in _ALIASES.items():
        if re.search(rf"\b{name}\b", words):
            return symbol
    # A literal ticker, including share classes, or a company following "for/in/on".
    tickers = re.findall(r"(?<!\w)(?:\$([A-Za-z][A-Za-z0-9.-]{0,8})|([A-Z]{2,6}(?:[.-][A-Z])?))\b", message)
    for cash, upper in tickers:
        if cash or upper not in {"EPS", "FY", "PE", "ETF", "RSI", "MACD", "RSA", "TTM", "ROE", "ROA", "USD", "CEO", "EBITDA", "FCF", "YOY"}:
            ticker = (cash or upper).upper()
            if ticker == ws.symbol:
                return ticker
            if found := lookup(ticker):
                return found
    match = re.search(r"\b(?:for|on|in|of)\s+(?:the\s+)?([a-z][\w .-]{0,48}?)\s*(?:stock|shares|please)?$", words)
    if match and not re.search(r"\b(?:this|that|its|my|last|prior|current|previous|next|year|quarter|tab|screen|chart|stock|chain|options|report|financials|holdings|cash flow|here|there|it|them|google)\b", match[1]):
        return lookup(match[1].strip())
    return ws.symbol


def direct(message, words, ws, previous, lookup):
    if not ws.stock_reports or not ws.guided or re.search(r"\b(?:do not|don t|dont|without|stay on|backtest|strateg(?:y|ies)|invest|portfolio)\b", words):
        return None
    prior, context = _previous(previous, ws)
    found = [t for t,p in _PATTERNS.items() if re.search(p, words)]
    stat_metric = next((m for p,m in _STAT_NAMES if re.search(r"\b(?:" + p + r")\b", words)), None)
    if stat_metric and not found and ws.tab != "financials" and prior.get("topic") != "financials":
        found.append("statistics")
    if "estimates" in found and "analysts" in found and not re.search(r"\b(?:ratings?|upgrades?|downgrades?|price targets?)\b", words):
        found.remove("analysts")
    if ("estimates" in found or "statistics" in found) and "financials" in found and "financial" not in words:
        found.remove("financials")
    if len(found) > 1 or re.search(r"\b(?:and then|and (?:what|show|explain|tell).*(?:trend|indicator)|(?:trend|opening|events?).*\band\b)\b", words):
        return None
    explicit = found[0] if found else None
    if (not explicit or explicit == "financials") and re.search(
            r"\b(?:indicators?|macd|rsi|rsa|candles?|chart|headlines?|news|events?|stock price|share price|scanner)\b", words):
        return None
    last_topic = prior.get("topic") or (ws.tab if ws.view == "ticker" and ws.tab in TABS else None)
    detail_follow = bool(_FOLLOW.search(words) or re.search(r"\b(?:20\d\d|eps|revenue|debt|margin|costs?|puts|calls)\b", words))
    topic = explicit or (last_topic if detail_follow else None)
    if not topic and re.search(r"\b(?:revenue|net income|profit|earnings|expenses?)\b", words) and re.search(r"\b(?:compar\w*|20\d\d|declin\w*|improv\w*)\b", words):
        topic = "financials"
    if not topic:
        return None
    if len({symbol for name, symbol in _ALIASES.items() if re.search(rf"\b{name}\b", words)}) > 1:
        return None
    symbol = _instrument(message, words, ws, lookup)
    if not symbol:
        return Plan(intent="choose_symbol") if not ws.symbol else None
    continuity = bool(prior) and topic == last_topic and symbol == ws.symbol and (detail_follow or not explicit)
    q = ReportQuery.model_validate(prior["report"]) if continuity else ReportQuery()
    if topic == "financials":
        years = list(dict.fromkeys(int(s) for s in re.findall(r"\b(?:19|20)\d{2}\b", words)))
        if len(years) > 1:
            q.year, q.base_year = max(years[:2]), min(years[:2])
        elif years:
            q.year, q.base_year = years[0], years[0] - 1
        elif continuity and re.search(r"\b(?:what|how) about (?:the )?(?:previous|last|prior) year\b", words) and context.get("year"):
            q.year, q.base_year = context["year"] - 1, context["year"] - 2
        elif continuity and q.year is None:
            q.year, q.base_year = context.get("year"), context.get("base_year")
        if re.search(r"previous years|past years|over (?:the )?years", words):
            q.history = True
        for phrase, stmt in (("balance sheet", "balance_sheet"), ("cash flow", "cash_flow"), ("income statement", "income_statement")):
            if phrase in words:
                q.statement = stmt
                q.metric = ""
        bad = re.search(r"\b(?:bad|worse|worsened|weaker|weakness\w*|deteriorat\w*|declin\w*|risks?)\b", words)
        good = re.search(r"\b(?:better|improved|stronger|strengths?|grew)\b", words)
        watch = re.search(r"\b(?:watch|could improve|could be improv\w*|should (?:be the )?improv\w*|needs? (?:to improve|improvement)|could be better|room for improvement)\b", words)
        q.focus = "watch" if watch else "overview" if good and bad else "weaknesses" if bad else "strengths" if good else "overview"
    match = next((m for pattern,m in _METRICS.get(topic, ()) if re.search(r"\b(?:" + pattern + r")\b", words)), None)
    if topic == "statistics":
        match = match or stat_metric
    if match:
        q.metric = match
        if topic == "financials" and not re.search(r"balance sheet|cash flow statement|income statement", words):
            q.statement = "cash_flow" if "cash flow" in match else "balance_sheet" if match in {"total debt","total assets"} else "income_statement"
    elif topic == "holders" and continuity:
        ref = re.search(r"\b(?:about|did|does|has)\s+([a-z]+)\b", words)
        if ref and ref[1] not in {"the","it","they","this","that","those","their","its","last","next"}:
            q.metric = ref[1]
    if topic == "options":
        if re.search(r"\bcalls?\b", words): q.side = "calls"
        if re.search(r"\bputs?\b", words): q.side = "both" if re.search(r"\bcalls?\b", words) else "puts"
        strike = re.search(r"\b(?:strike|level|at)\s+(?:of\s+)?\$?(\d+(?:\.\d+)?)\b|\$(\d+(?:\.\d+)?)\s+(?:strike|calls?|puts?)", words)
        if strike: q.strike = float(strike[1] or strike[2]) or None
        elif "that strike" in words or "that level" in words: q.strike = context.get("strike")
        if match_date := re.search(r"\b\d{4}-\d{2}-\d{2}\b", words):
            from datetime import date
            try:
                q.expiration = date.fromisoformat(match_date[0])
            except ValueError:
                return None
    if topic == "estimates":
        for pattern, period in ((r"next quarter", "+1q"), (r"(?:current|this) quarter", "0q"), (r"next (?:fiscal )?year", "+1y"), (r"(?:current|this) (?:fiscal )?year", "0y")):
            if re.search(pattern, words): q.horizon = period
    return destination(topic, q, ws, symbol)
