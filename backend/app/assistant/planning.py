"""Handle common voice commands against the dashboard's own routes and stock directory."""
import re

from ..db import database
from . import guidance, stock_planning, strategy_review
from .responses import conversational_intent, quote_followup
from .models import ChartKnowledge, Inspect, MarketBrief, Navigate, Plan, ReadWorkspace, ShowSection, Strategy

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
    hey hi okay ok well so uh um like exist right anything need please across from first here things
    us u.s usa u.s.a united states america american""".split())
_NAV = re.compile(r"(?:(?:hey|okay|ok|now|please|so|and) )*(?:(?:can|could|would|will) you )?(?:please )?"
                  r"(?:open|go to|move to|switch to|navigate to|take me to|pull up|show me) (?:the )?(.+)")
_CORPORATE = re.compile(r"\b(?:incorporated|corporation|corp|inc|plc|limited|ltd|company|co|common stock)\b")


def _words(text):
    text = text.casefold().replace("’", "'").replace("&", " and ")
    text = re.sub(r"\b(google|alphabet|nvidia|microsoft|apple|googl|goog|nvda)'s\b", r"\1", text).replace("'s", "s")
    return " ".join(re.findall(r"[$^]?\w+(?:[.=-]\w+)*", text))


def _stock(target):
    if not target or len(target) > 75:
        return None
    # Preserve share classes, index prefixes and exchange suffixes in directory results.
    if target in {"google", "alphabet", "google class a"}:
        return "GOOGL"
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


def inspection_plan(ws, topic, symbol=None, **options):
    views, tab = guidance.targets(topic)
    needs_symbol = topic not in {"events", "stocks"}
    if needs_symbol and not symbol:
        return Plan(intent="choose_symbol")
    view = ws.view if ws.view in views else ("scanner" if topic == "stocks" else next(iter(views)))
    if topic == "stocks" and view in {"indices", "premium"} and not ws.stock_list:
        view = "scanner"
    actions = []
    if ws.view != view or (tab and ws.tab != tab) or (needs_symbol and ws.symbol != symbol):
        actions.append(Navigate(kind="navigate", view=view, tab=tab, symbol=symbol if needs_symbol else None))
    actions.append(Inspect(kind="inspect", topic=topic, symbol=symbol if needs_symbol else None, **options))
    return Plan(intent="answer", actions=actions)


def previous_chart_subject(previous, ws):
    if not previous:
        return {}
    for a, r in reversed(list(zip(previous["actions"], previous["results"] or []))):
        if not r.get("ok"):
            continue
        if (r.get("page") or {}).get("symbol") == ws.symbol:
            if a["kind"] == "chart_knowledge":
                return r.get("subject") or {"subject": a["subject"], "id": a.get("id")}
            if a.get("topic") == "active_indicators":
                return {"subject": "indicator", "id": a.get("indicator")}
        if a["kind"] == "strategy" and a.get("id") == ws.active_strategy and a.get("symbol") == ws.symbol:
            return {"subject": "strategy", "id": ws.active_strategy}
    return {}


def chart_question(words, ws, previous):
    if not ws.chart_knowledge or ws.view not in {"chart", "ticker"} or not ws.symbol:
        return None
    if _SIMPLE_COMPARE.fullmatch(words) or re.search(r"\b(?:add|apply|remove|backtest|recommend|invest|compare|should i|strategy performing|strategy good)\b", words):
        return None
    if re.search(r"\b(?:and then|then open|and open|and show (?:me )?(?:analysts|events))\b", words):
        return None
    prior = previous_chart_subject(previous, ws)
    ordinal = next((i for i, word in enumerate(("first", "second", "third", "fourth", "fifth"), 1)
                    if re.search(rf"\b{word} (?:one|indicator|instance)\b", words) or words in {word, "the " + word}), None)
    simplify = re.fullmatch(r"(?:please |can you |could you )*(?:break (?:that|it|this) down|"
                            r"(?:say (?:it|that) |explain (?:it|that) )?(?:(?:in |more )?(?:simple|simpler|plain|everyday) (?:terms|words|english)|more simply))"
                            r"(?: please| for me)?", words)
    explains = simplify or re.search(r"\b(?:explain|mean|means|meaning|math|formula|calculat\w*|interpret\w*|exactly|why|how|what is|what are|whats|what does|showing|doing|rules?|simpler|simply|plain english)\b", words)
    if not explains and not (ordinal and prior) and not prior.get("awaiting_choice"):
        return None
    # Keep inventory, strategy selection, unrelated screen questions and requests for other symbols with their usual tools.
    if re.search(r"\b(?:what|which) (?:are the |are my )?indicators? (?:are |is )?(?:active|visible|enabled|on|good|useful)\b", words):
        return None
    if re.search(r"\b(?:analysts?|news|events|valuation|price target|should|versus|business strategy|corporate strategy)\b", words):
        return None
    ids = sorted(set(ws.indicators) | set(ws.active_indicators), key=len, reverse=True)
    named = next((id_ for id_ in ids if re.search(r"\b" + re.escape(id_.lower().replace("_", " ")) + r"\b", words)), None)
    length = re.search(r"\b(\d+)[ -](?:bar|period)\b", words)
    if not explains and not ordinal and not (prior.get("awaiting_choice") and (named or length)):
        return None
    catalog = next((s for s in ws.strategies if any(len(label) > 2 and re.search(r"\b" + re.escape(label) + r"\b", words)
                    for label in (_words(s.name), s.id.lower().replace("_", " ")))), None)
    buy = bool(re.search(r"\b(?:buy|bought|entry)\b", words))
    sell = bool(re.search(r"\b(?:sell|sold|exit)\b", words))
    signal = bool(re.search(r"\b(?:markers?|arrows?|trigger\w*|signals?|rules?)\b", words) or buy or sell)
    pointer = re.search(r"\b(?:it|its|that|this|those|these|one)\b", words)
    if catalog or re.search(r"\bstrategy\b", words) or ((buy or sell or re.search(r"\b(?:markers?|arrows?)\b", words)) and (ws.active_strategy or not named)):
        subject = "strategy"
    elif named or (length and prior.get("awaiting_choice")) or re.search(r"\bindicator\b", words):
        subject = "indicator"
    elif (ordinal or (simplify and prior) or re.search(r"\b(?:math|formula)\b", words) or
          (pointer and re.search(r"\b(?:mean\w*|explain|simpl\w*|plain english|showing|doing|(?:how|why) (?:does|is) (?:it|that|this))\b", words))) and (prior or ws.active_indicators or ws.active_strategy):
        subject = prior.get("subject") or ("strategy" if ws.active_strategy else "indicator")
    else:
        return None
    if re.search(r"\b(?:for|on) (?:google|alphabet|apple|nvidia|microsoft|\$\w+)\b", words):
        return None
    if subject == "strategy":
        # Named catalog strategies other than the applied one use the catalog explanation action.
        if catalog and catalog.id != ws.active_strategy:
            return Plan(intent="answer", actions=[Strategy(kind="strategy", mode="explain", id=catalog.id, symbol=ws.symbol)])
    period = length or (re.search(rf"\b{re.escape(named)}\s+(\d+)\b", words) if named in {"ema", "sma", "wma", "rsi"} else None)
    refer_back = (subject == "indicator" and prior.get("subject") == subject and not ordinal and not period
                  and (not named or named == prior.get("id")))
    picked = named or (prior.get("id") if prior.get("subject") == subject and (refer_back or ordinal or period) else None)
    focus = "meaning"
    if re.search(r"\b(?:math|mathematics|formula|calculat\w*|equation)\b", words):
        focus = "math"
    elif signal:
        focus = "signal"
    elif simplify or re.search(r"\b(?:simple|simply|plain|simpler)\b", words):
        focus = "plain"
    elif re.search(r"\b(?:currently|right now|showing|this bar)\b", words) and not re.search(r"what exactly (?:this|the) \w+ is\b", words):
        focus = "reading"
    elif prior.get("subject") == subject and not named and pointer and "mean" in words:
        focus = "plain"
    bar = re.search(r"\b(?:(?:this|latest|current|last) (?:bar|candle)|right now|currently|crosshair)\b", words)
    trade = re.search(r"\b(?:this|selected|highlighted) trade\b", words)
    request = ChartKnowledge(kind="chart_knowledge", subject=subject, symbol=ws.symbol, focus=focus,
                id=ws.active_strategy if subject == "strategy" else picked, instance=prior.get("instance") if refer_back else None,
                ordinal=ordinal, period=int(period[1]) if period and 1 <= int(period[1]) <= 10000 else None,
                marker=("entry" if buy else "exit") if buy != sell else None,
                scope=("trade" if trade else "bar" if bar else None) if subject == "strategy" else None,
                latest="crosshair" not in words and bool(re.search(r"\b(?:latest|currently|current (?:bar|reading)|last (?:bar|buy|sell|marker|signal)|right now)\b", words)))
    if subject == "strategy" and named and re.search(r"\band (?:why|how|explain|what)\b", words):
        indicator = ChartKnowledge(kind="chart_knowledge", subject="indicator", id=named, symbol=ws.symbol,
                                   focus="math" if focus == "math" else "meaning")
        return Plan(intent="answer", actions=[indicator, request])
    return Plan(intent="answer", actions=[request])


def guided_request(words, ws, previous):
    last_stocks = []
    if previous:
        last_stocks = [s["target"][6:] for r in previous["results"] or [] for s in r.get("guide", [])
                       if s["target"].startswith("stock_") and (r.get("page") or {}).get("view") == ws.view]
    if last_stocks:
        ordinal = re.fullmatch(r"(?:please )?(?:open|go to|take me to) (?:the )?(first|second|third|fourth|fifth)(?: one| stock)?", words)
        if ordinal:
            index = ["first", "second", "third", "fourth", "fifth"].index(ordinal[1])
            if index < len(last_stocks):
                return Plan(intent="answer", actions=[Navigate(kind="navigate", view="ticker", symbol=last_stocks[index], tab="overview")])
        if re.fullmatch(r"(?:and |show |show me |go to |move to )*(?:the )?next(?: one| stock| company)?(?: please)?", words):
            return inspection_plan(ws, "stocks", after=last_stocks[-1], limit=1)
    if re.search(r"\b(?:add|apply|remove|turn on|plot|backtest|strategy|strategies|versus|compare|dont|without)\b", words):
        return None
    topics = []
    for topic, pattern in (("analysts", r"\banalysts?\b"), ("insights", r"\binsights?\b"),
                           ("opening", r"\b(?:opening|opened at|opening gap)\b"),
                           ("indicators", r"\b(?:indicators?|rsi|macd|moving averages?)\b"),
                           ("stocks", r"\b(?:top|ranked|leading|first) (?:\w+ )?stocks?\b"),
                           ("stock_events", r"\b(?:company|stock|its) (?:upcoming )?events?\b")):
        if re.search(pattern, words):
            topics.append(topic)
    if not topics and re.search(r"\btrend\b", words):
        topics.append("trend")
    if len(topics) != 1:
        return None
    topic = topics[0]
    if topic == "indicators" and re.search(r"\b(?:active|applied|visible|enabled|plotted|on (?:my|the|this) chart)\b", words) and not re.search(r"\b(?:good|useful|recommend|should)\b", words):
        topic = "active_indicators"
    if topic == "stocks":
        limit = next((i for i, n in enumerate(("one", "two", "three", "four", "five"), 1)
                      if re.search(rf"\b(?:{n}|{i})\b", words)), 3)
        return inspection_plan(ws, topic, limit=limit)
    # Let the planner handle compound requests and named instruments beyond this single subject.
    if re.search(r"\b(?:and then|and open|and go|price target|forecasts?|estimates?|upgrades?|downgrades?|earnings|versus)\b", words):
        return None
    symbol = ws.symbol
    named = re.search(r"\b(?:for|on|about|of)\s+(.+?)\s*$", words)
    if named and not re.match(r"(?:this|that|my|the (?:current|chart|screen|page|stock)|here|it)\b", named[1]):
        target = re.sub(r" (?:stock|shares?|please)$", "", named[1])
        symbol = _stock(target)
        if not symbol:
            return None
    elif re.search(r"\b(?:google|alphabet|nvidia|nvda|googl|goog|apple|microsoft)\b", words):
        alias = re.search(r"\b(?:google|alphabet|nvidia|nvda|googl|goog|apple|microsoft)\b", words)[0]
        symbol = _stock(alias)
    elif set(words.split()) - set(("what whats is are the a an analysts analyst saying say think consensus tell me can you "
            "show us see says about move go to open navigate take page tab here please now okay ok uh um and "
            "current this that thing stock share for on in its my today trend trending indicators indicator good look "
            "at which would should i use using recommend useful giving telling any technical moving averages average "
            "rsi macd how did was opening opened gap insights insight position scroll down up company events upcoming ratings rating recommendations "
            "read explain walk through has do does we our chart price of right these strength signals active applied visible enabled plotted have currently").split()):
        return None
    indicator = next((i for i, w in (("rsi", "rsi"), ("macd", "macd"), ("ma", "moving average")) if w in words), None)
    return inspection_plan(ws, topic, symbol, indicator=indicator if topic in {"indicators", "active_indicators"} else None)


def direct(message, ws, previous):
    words = re.sub(r"\bimportance (events?|releases?)\b", r"important \1", _words(message))
    if ws.chart_knowledge and (("rsi" in ws.active_indicators) or previous_chart_subject(previous, ws).get("id") == "rsi"):
        words = re.sub(r"\b(?:rsa|r s [ai])\b", "rsi", words)
    report = stock_planning.direct(message, words, ws, previous, _stock)
    if report:
        return report
    knowledge = chart_question(words, ws, previous)
    if knowledge:
        return knowledge
    smalltalk = conversational_intent(message)
    if smalltalk:
        return Plan(intent=smalltalk)
    if ws.guided:
        if re.search(r"\b(?:don t|do not|dont|without)\b", words):
            return None
        clauses = re.split(r"\s+(?:and then|and|then)\s+", words)
        if 1 < len(clauses) <= 3:
            cursor, actions = ws, []
            for i, clause in enumerate(clauses):
                piece = guided_request(clause, cursor, previous)
                if not piece and i == 0 and _NAV.fullmatch(clause):
                    piece = direct(clause, cursor.model_copy(update={"guided": False}), previous)
                if not piece or not piece.actions:
                    break
                for action in piece.actions:
                    if isinstance(action, Navigate):
                        cursor = cursor.model_copy(update={"view": action.view, "tab": action.tab, "symbol": action.symbol})
                    actions.append(action)
            else:
                if len(actions) <= 5 and any(isinstance(a, Inspect) for a in actions):
                    return Plan(intent="answer", actions=actions)
            # Preserve both requests when a compound question needs the language planner.
            if any(guided_request(c, ws, previous) for c in clauses) and "events and news" not in words:
                return None
        guided = guided_request(words, ws, previous)
        if guided:
            return guided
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

    words = re.sub(r"\bu s(?: a)?\b", "u.s", words)
    tokens = set(words.split())
    us_market = bool(re.search(r"\b(?:u\.s(?:\.a)?|usa|united states|america[n]?|in (?:the )?us|the us|"
                               r"us (?:markets?|economic|releases?|events?|calendar))\b", words))
    if tokens <= _BRIEF_WORDS and (us_market or ws.view == "calendar" or not ws.symbol or tokens & {"calendar", "market", "economic"} or
                                  (ws.guided and tokens & {"event", "events", "release", "releases"})):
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
            if not ws.guided and not us_market and events and when == "selected" and "selected" not in tokens and any(
                    c.id == "calendar.layout" and c.value == "15day" for c in ws.controls):
                return Plan(intent="answer", actions=[ReadWorkspace(kind="read_workspace")])
            return Plan(intent="answer", brief=MarketBrief(topics=topics, when=when,
                        market_region="US" if events and us_market else None))
    if re.fullmatch(r"(?:(?:hey|okay|please|now) )*(?:(?:what(?:s| is) (?:on|important on)|summarize|read|describe) "
                    r"(?:my |the |this |my current |the current )?(?:page|screen|chart|dashboard)|(?:what|which) page am i on)", words):
        return Plan(intent="answer", actions=[ReadWorkspace(kind="read_workspace")])
    return None


def assessment_question(message):
    return bool(_COMPARE.search(_words(message)) or re.search(r"\b(?:should i (?:use|apply)|is .{1,60} (?:good|suitable))\b", _words(message)))
