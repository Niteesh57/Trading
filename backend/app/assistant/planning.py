"""Handle common voice commands against the dashboard's own routes and stock directory."""
import re

from ..db import database
from . import strategy_review
from .responses import conversational_intent, quote_followup
from .models import MarketBrief, Navigate, Plan, ReadWorkspace, ShowSection, Strategy

_VIEWS = {
    "calendar": "calendar", "events": "calendar", "events and news": "calendar", "market calendar": "calendar",
    "news feed": "calendar", "indices": "indices", "scanner": "scanner", "morning scanner": "scanner",
    "universe": "universe", "stock universe": "universe", "strategy library": "strategies",
    "strategies": "strategies", "premium": "premium", "investors": "investors", "account": "account",
}
_COMPARE = re.compile(r"(?:which|what) (?:trading )?(?:strategy|strategies) (?:should|could|can|would|works?|fits?|is|are)\b|"
                      r"(?:suggest|compare|recommend) (?:a |some |the )?(?:trading )?strateg(?:y|ies)\b")
_SIMPLE_COMPARE = re.compile(r"(?:(?:hey |okay |so |now |please |can you |tell me )*(?:(?:which|what) (?:trading )?"
                             r"(?:strategy|strategies) (?:should i (?:apply|use|test)|would (?:work|fit)(?: best)?|is (?:best|good))|"
                             r"(?:suggest|compare|recommend) (?:a |some |the )?(?:trading )?strateg(?:y|ies)))"
                             r"(?: (?:here|on (?:this|my|the current) chart|for (?:this|this stock|me)))?")
_BRIEF_WORDS = set("""what whats s is are was be there the this that these those my your i we me you can could would
    should tell show give and or about of for on in at do does did have has to a an it now today todays latest current
    selected important biggest top main key upcoming scheduled released published market markets economic events event
    news headlines headline releases release calendar track watch watching matter matters data page screen dashboard
    overview brief briefing summarize summary highlights highlight happening happens happened morning tonight day
    hey hi okay ok well so uh um like exist right anything need please across from first here things""".split())
_NAV = re.compile(r"(?:(?:hey|okay|ok|now|please|so|and) )*(?:(?:can|could|would|will) you )?(?:please )?"
                  r"(?:open|go to|move to|switch to|navigate to|take me to|pull up|show me) (?:the )?(.+)")
_CORPORATE = re.compile(r"\b(?:incorporated|corporation|corp|inc|plc|limited|ltd|company|co|common stock)\b")


def _words(text):
    text = text.casefold().replace("’", "'").replace("'s", "s").replace("&", " and ")
    return " ".join(re.findall(r"[$^]?\w+(?:[.=-]\w+)*", text))


def _stock(target):
    if not target or len(target) > 75:
        return None
    # Preserve share classes, index prefixes and exchange suffixes in directory results.
    rows = database.search_stocks(target.lstrip("$"), limit=12)
    exact = [r for r in rows if target.lstrip("$").upper() == r["symbol"].upper()]
    if exact:
        return exact[0]["symbol"]
    def normal(s):
        return " ".join(_CORPORATE.sub(" ", _words(s)).split())
    exact = [r for r in rows if normal(r.get("name") or "") == normal(target)]
    if len(exact) == 1:
        return exact[0]["symbol"]
    if len(rows) == 1:
        return rows[0]["symbol"]
    # Voice transcription frequently renders "NVIDIA stock" as "NVIDIA store".
    if target in {"nvda", "nvidia", "nvidia corporation", "envidia"}:
        return "NVDA"
    return None


def compare_plan(ws, symbol):
    if not symbol:
        return Plan(intent="choose_symbol")
    ids = {s.id for s in ws.strategies}
    candidates = [s for s in ("ema_cross_9_21", "rsi_oversold_reversion", "macd_signal_cross") if s in ids]
    if not candidates:
        return Plan(intent="choose_strategy")
    return Plan(intent="answer", actions=[Strategy(kind="strategy", mode="backtest", id=s,
                symbol=symbol, period=ws.period, interval=ws.interval) for s in candidates])


def direct(message, ws, previous):
    smalltalk = conversational_intent(message)
    if smalltalk:
        return Plan(intent=smalltalk)
    words = re.sub(r"\bimportance (events?|releases?)\b", r"important \1", _words(message))
    # Only single-purpose requests take a shortcut. The planner handles compound
    # instructions, named strategies, explicit timeframes and questions about a company.
    if _SIMPLE_COMPARE.fullmatch(words):
        return compare_plan(ws, ws.symbol)
    if ws.view in {"ticker", "chart"} and ws.symbol:
        if quote_followup(message):
            return Plan(intent="answer", actions=[ReadWorkspace(kind="read_workspace")])
        if previous and conversational_intent(previous["message"]) == "clarify" and re.fullmatch(
                r"(?:a |the |which )?strateg(?:y|ies)(?: on (?:the |this )?chart)?(?: please)?", words):
            return compare_plan(ws, ws.symbol)
    if ws.active_strategy and ws.symbol and re.fullmatch(r"(?:is (?:this|my|the current|my current|the active) strategy (?:any )?good"
                                                         r"|how is (?:this|my|the current) strategy performing)(?: (?:on this chart|here))?", words):
        return Plan(intent="answer", actions=[Strategy(kind="strategy", mode="backtest", id=ws.active_strategy,
                    symbol=ws.symbol, period=ws.period, interval=ws.interval)])
    if previous and _SIMPLE_COMPARE.fullmatch(_words(previous["message"])) and not previous["actions"] and len(words.split()) <= 4:
        symbol = _stock(words)
        if symbol:
            return compare_plan(ws, symbol)
    if previous and re.fullmatch(r"(?:yes |please |okay |ok )*apply (?:it|that|that one|that strategy|the candidate)(?: (?:please|to (?:my|the) chart))?", words):
        summary, winner = strategy_review.compare(previous["actions"], previous["results"] or [])
        if summary:
            if not winner or (ws.symbol and ws.symbol != winner["symbol"]) or winner["id"] not in {s.id for s in ws.strategies}:
                return Plan(intent="choose_strategy")
            return Plan(intent="answer", actions=[Strategy.model_validate(winner)])

    section_request = re.fullmatch(r"(?:please )?(?:scroll to|show me|jump to|go to) (?:the )?(.+?)(?: section)?", words)
    if section_request:
        section = next((s for s in ws.page.sections if _words(s.name) == section_request[1]), None)
        if section:
            return Plan(intent="answer", actions=[ShowSection(kind="show_section", id=section.id)])
    match = _NAV.fullmatch(words)
    if match:
        target = re.sub(r" (?:within|inside|in|on) (?:this |my |the )?(?:app|webpage|website|dashboard|workspace|page)$", "", match[1])
        if target in _VIEWS:
            return Plan(intent="answer", actions=[Navigate(kind="navigate", view=_VIEWS[target])])
        if not re.search(r"\b(and|then|news|events|should|my|me|this|what|today|here|important|indicator|strategy|tab)\b", target):
            asset = re.sub(r" (?:stock|stocks|store|quote|chart|stock page|stock chart|overview|page)$", "", target)
            asset = re.sub(r"^(?:stock|chart|quote) (?:for |of )?", "", asset)
            symbol = _stock(asset)
            if symbol:
                chart = bool(re.search(r"\bchart\b", target))
                return Plan(intent="answer", actions=[Navigate(kind="navigate", view="chart" if chart else "ticker",
                            symbol=symbol, tab=None if chart else "overview")])

    tokens = set(words.split())
    if tokens <= _BRIEF_WORDS and ("calendar" in tokens or ws.view == "calendar" or not ws.symbol or "market" in tokens or "economic" in tokens):
        news = bool(tokens & {"news", "headlines", "headline"})
        events = bool(tokens & {"events", "event", "economic", "release", "releases", "calendar"})
        if ws.view == "calendar" and not (news or events) and tokens & {"important", "track", "watch", "brief", "briefing", "highlights"}:
            news = events = True
        if news or events:
            topics = []
            if events or (ws.view == "calendar" and news and bool(tokens & {"important", "track", "watch", "briefing"})):
                topics.append("events")
            if news:
                topics.append("headlines")
            when = "today" if tokens & {"today", "todays", "tonight"} else "latest" if "latest" in tokens or topics == ["headlines"] else "selected"
            if events and when == "selected" and "selected" not in tokens and any(
                    c.id == "calendar.layout" and c.value == "15day" for c in ws.controls):
                return Plan(intent="answer", actions=[ReadWorkspace(kind="read_workspace")])
            return Plan(intent="answer", brief=MarketBrief(topics=topics, when=when))
    if re.fullmatch(r"(?:(?:hey|okay|please|now) )*(?:(?:what(?:s| is) (?:on|important on)|summarize|read|describe) "
                    r"(?:my |the |this |my current |the current )?(?:page|screen|chart|dashboard)|(?:what|which) page am i on)", words):
        return Plan(intent="answer", actions=[ReadWorkspace(kind="read_workspace")])
    return None


def assessment_question(message):
    return bool(_COMPARE.search(_words(message)) or re.search(r"\b(?:should i (?:use|apply)|is .{1,60} (?:good|suitable))\b", _words(message)))
