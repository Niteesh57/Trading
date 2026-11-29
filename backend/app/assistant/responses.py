"""Conversational answers from verified workspace facts and existing action receipts."""
import re
from . import briefing, strategy_review


GREETING = "Hi. What would you like to explore?"


def conversational_intent(message):
    words = re.sub(r"[^\w' ]", " ", message.casefold().replace("’", "'"))
    words = re.sub(r"\b(?:u+h+|u+m+|erm+|hmm+)\b", " ", words)
    words = " ".join(words.split())
    if re.fullmatch(r"(?:(?:hey|hi|hello|good morning|good afternoon|good evening)(?: there| assistant)?\s*)+", words):
        return "greeting"
    words = re.sub(r"^(?:(?:hey|hi|hello|okay|ok|so|well|please|now) )+", "", words)
    # A complete question containing hesitation still goes through normal planning.
    # Only a fragment with no requested fact or action needs a follow-up.
    fragment = (r"(?:(?:can|could|would) you(?: please)? )?(?:tell me|show me|explain|"
                r"i (?:want|wanted) to (?:know|ask))(?: (?:in|on|about|what|why|how))?"
                r"(?: (?:the|this|my|that)(?: (?:stock|chart|page|company))?)?(?: like)?")
    if not words or words in {"like", "so", "well"} or re.fullmatch(fragment, words):
        if not re.search(r"\babout (?:the|this|my|that) (?:stock|chart|company|page)$", words):
            return "clarify"
    return None


def clarification(view, symbol=None, quote=None):
    asset = (quote or {}).get("name") or symbol or "this stock"
    if view in {"ticker", "chart"}:
        return f"What would you like to explore about {asset} — its price move, its valuation, or a strategy on the chart?"
    if view == "calendar":
        return "Would you like the day’s key releases, recent headlines, or an explanation of a particular event?"
    return "What would you like to explore on this page?"


def quote_followup(message):
    words = " ".join(re.findall(r"[a-z/]+", message.casefold().replace("’", "'").replace("what's", "what is")))
    return bool(re.fullmatch(r"(?:(?:please|uh|um|ok|okay|the|its|stock|share|current|latest|what is|tell me about|show me) )*"
                             r"(?:price(?: move)?|valuation|market cap(?:italization)?|beta|p/e)(?: please)?", words))


def _money(value, currency):
    if value >= 1e12:
        amount = f"{value / 1e12:,.2f} trillion"
    elif value >= 1e9:
        amount = f"{value / 1e9:,.2f} billion"
    elif value >= 1e6:
        amount = f"{value / 1e6:,.2f} million"
    else:
        amount = f"{value:,.2f}" if value >= 1 or value == 0 else f"{value:.4g}"
    return "$" + amount if currency == "USD" else f"{amount} {currency}".strip()


def quote_answer(message, page):
    q = page.get("quote") or {}
    if not q or q.get("symbol") != page.get("symbol"):
        return ""
    subject = q.get("name") or q["symbol"]
    currency = q.get("currency") or ""
    price, change = q.get("price"), q.get("change_pct")
    trailing, forward = q.get("trailing_pe"), q.get("forward_pe")
    valuation = ""
    if trailing and trailing > 0:
        valuation = f"The trailing P/E is {trailing:g}, the price paid for each unit of reported annual earnings."
        if forward and forward > 0 and forward != trailing:
            earnings = "higher" if forward < trailing else "lower"
            valuation = f"The forward P/E of {forward:g} versus a trailing P/E of {trailing:g} implies {earnings} earnings in the forecast."
    price_line = ""
    if price is not None:
        price_line = f"The page quotes {subject} at {_money(price, currency)}"
        if change is not None:
            if change == 0:
                price_line += ", unchanged from the previous close"
            elif abs(change) < 0.1:
                price_line += f", nearly flat at {abs(change):g}% {'below' if change < 0 else 'above'} the previous close"
            else:
                price_line += f", {abs(change):g}% {'below' if change < 0 else 'above'} the previous close"
        price_line += "."
    question = message.casefold()
    if re.search(r"\b(?:market cap(?:italization)?|company worth)\b", question) and q.get("market_cap") is not None:
        return f"The displayed market value of {subject}’s outstanding shares is {_money(q['market_cap'], currency)}."
    if re.search(r"\b(?:valuation|p/?e|earnings multiple)\b", question):
        return valuation
    if re.search(r"\bbeta\b", question) and q.get("beta") is not None:
        return f"The displayed beta for {subject} is {q['beta']:g}. Beta describes how sensitive the stock’s returns have been to market moves."
    if re.search(r"\b(?:current|latest|quoted|share|stock) price\b|\b(?:price move|trading at|previous close)\b", question) or (quote_followup(message) and "price" in question):
        return price_line
    if re.search(r"\bquote\b", question) or (page.get("tab") in (None, "overview") and
            re.search(r"\b(?:overview|summary|summarize|brief|highlights|takeaway)\b|about (?:this|the) (?:stock|company)", question)):
        return " ".join(filter(None, [price_line, valuation]))
    return ""


def legacy_page(reading):
    lines = reading.splitlines()
    for line in lines[:3]:
        found = re.fullmatch(r"([A-Z\d.^=-]{1,24})\s*·\s*(overview|analysts|news|financials|options|estimates|holders)", line.strip(), re.I)
        if found:
            return {"view": "ticker", "symbol": found[1].upper(), "tab": found[2]}
    return {}


def page_fallback(message, page):
    view, symbol = page.get("view"), page.get("symbol")
    if conversational_intent(message) == "clarify":
        return clarification(view, symbol, page.get("quote"))
    answer = quote_answer(message, page)
    if answer:
        return answer
    location = " ".join(filter(None, [symbol, page.get("tab")])) or page.get("title") or "current page"
    return f"I couldn’t verify that detail from the {location} view. " + clarification(view, symbol, page.get("quote"))


def present_turn(turn):
    """Give older saved turns the same playback behavior without changing stored evidence."""
    if not turn or not turn.get("reply"):
        return turn
    reply = briefing.legacy_calendar_reply(turn["reply"], turn.get("evidence") or [], turn["message"])
    if reply.startswith("I can explain market data, compare analyst ratings, backtest a strategy,") and conversational_intent(turn["message"]) == "greeting":
        reply = GREETING
    for action, result in zip(turn.get("actions") or [], turn.get("results") or []):
        if not result.get("ok"):
            continue
        text = result.get("text") or ""
        if action["kind"] == "read_workspace" and text and ("In view:" in text or text.count("\n") >= 4):
            # Previous versions copied the first 1,200 characters verbatim on a model failure.
            for excerpt in (text, text[:1200]):
                if excerpt in reply:
                    page = result.get("page") or legacy_page(text)
                    reply = reply.replace(excerpt, page_fallback(turn["message"], page))
                    break
        if action["kind"] == "navigate" and action.get("view") == "ticker" and action.get("symbol") and text.startswith("Opened ticker · "):
            reply = reply.replace(text, f"You’re on the {action['symbol']} stock {action.get('tab') or 'overview'}.")
    actions, results = turn.get("actions") or [], turn.get("results") or []
    if (len(actions) > 1 and len(actions) == len(results) and not turn.get("evidence") and
            all(a.get("mode") == "backtest" and r.get("ok") and r.get("sample") for a, r in zip(actions, results))):
        spoken, _ = strategy_review.compare(actions, results, spoken=True)
        return {**turn, "reply": reply, "spoken_reply": spoken or reply}
    if len(actions) == len(results) == 1 and not turn.get("evidence") and results[0].get("ok") and results[0].get("sample"):
        s = results[0]["sample"]
        prefix = f"I applied {s['name']} to the {s['symbol']} chart. " if actions[0].get("mode") == "apply" else ""
        asset = s["symbol"] if s["source_symbol"] == s["symbol"] else f"{s['symbol']} using {s['source_symbol']} as a proxy"
        if s["trades"]:
            spoken = (f"{prefix}In the simulation on {asset}, {s['name']} returned {s['net']:.2f}% across {s['trades']} "
                      f"{'trade' if s['trades'] == 1 else 'trades'}. Holding the asset returned {s['hold']:.2f}%. "
                      f"The largest simulated drawdown was {s['drawdown']:.2f}%.")
            if s["trades"] < 3:
                spoken += " That is too few trades to judge consistency."
        else:
            spoken = f"{prefix}{s['name']} completed no trades on {asset} in this window, so there’s no trading record here to assess."
        if s.get("stale"):
            spoken += " The feed supplied cached prices."
        return {**turn, "reply": reply, "spoken_reply": spoken}
    return {**turn, "reply": reply}
