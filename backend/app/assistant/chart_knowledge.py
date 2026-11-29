"""Explain a typed, read-only result from the chart that computed the indicator or drew the strategy markers."""
import re

from . import provider
from .models import IndicatorKnowledge, KnowledgeSelection, StrategyKnowledge


def number(value):
    if value and abs(value) < 0.0001:
        return f"{value:.3g}"
    return f"{value:.4f}".rstrip("0").rstrip(".") if value else "0"


def evidence(source, text):
    return {"source": source[:120], "text": text[:1800], "in_brief": True}


def macd_explanation(facts, focus):
    params = facts.params
    fast, slow, signal = (params.get(k) for k in ("fast", "slow", "signal"))
    if not all(isinstance(p, (int, float)) and p > 0 for p in (fast, slow, signal)):
        return facts.description, ""
    source = {"close": "closing prices", "open": "opening prices", "high": "high prices", "low": "low prices"}.get(params.get("source"), str(params.get("source") or "prices"))
    definition = (f"MACD stands for moving average convergence divergence. It compares a {fast:g}-bar exponential average "
                  f"of {source} with a {slow:g}-bar average. The shorter average responds faster to price changes.")
    if focus == "math":
        definition = (f"MACD subtracts the {slow:g}-bar exponential average of {source} from the {fast:g}-bar average. "
                      f"The signal line is a {signal:g}-bar exponential average of MACD. The histogram is MACD minus its signal line.")
    rows = {o.key: o for o in facts.outputs}
    m, s, hist = (rows.get(k) for k in ("macd", "signal", "histogram"))
    if m is None or m.value is None:
        return definition, ""
    order = "below" if m.value < 0 else "above" if m.value > 0 else "equal to"
    line = f"The MACD reading of {number(m.value)} puts the faster average {order} the slower one."
    if s is None or s.value is None:
        return definition, line + " The signal line does not have a reading on this bar yet."
    gap = hist.value if hist and hist.value is not None else m.value - s.value
    position = "above" if m.value > s.value else "below" if m.value < s.value else "level with"
    takeaway = ""
    if m.value < 0 and gap > 0:
        takeaway = "The shorter price average is still below the longer one, but the gap is less negative than its recent average. That points to easing downward momentum."
    elif m.value > 0 and gap < 0:
        takeaway = "The shorter price average is still above the longer one, but its lead is smaller than its recent average. That points to easing upward momentum."
    elif m.value < 0 and gap < 0:
        takeaway = "The shorter price average is below the longer one, and its deficit is larger than its recent average. Both readings point to downward momentum."
    elif m.value > 0 and gap > 0:
        takeaway = "The shorter price average is above the longer one, and its lead is larger than its recent average. Both readings point to upward momentum."
    elif gap != 0:
        takeaway = f"The gap between the price averages is {'stronger' if gap > 0 else 'weaker'} than its recent average."
    else:
        takeaway = "The gap between the price averages matches its recent average."
    if focus == "math":
        line += f" Here, {number(m.value)} minus {number(s.value)} gives a histogram of about {number(gap)}."
    else:
        line = takeaway
        if focus != "plain" and gap:
            line += f" MACD is {position} its signal line by {number(abs(gap))}."
    if m.previous is not None and s.previous is not None:
        if m.previous <= s.previous and m.value > s.value:
            line += " MACD crossed above its signal line on this bar."
        elif m.previous >= s.previous and m.value < s.value:
            line += " MACD crossed below its signal line on this bar."
        elif focus == "signal":
            line += " The two lines did not cross on this bar."
    elif focus == "signal":
        line += " Confirming a crossover requires the previous bar’s readings."
    return definition, line


def explain_indicator(action, facts, message, symbol):
    focus = action["focus"]
    available = [o for o in facts.outputs if o.value is not None]
    if facts.id == "macd":
        definition, interpretation = macd_explanation(facts, focus)
    else:
        definition = facts.description or f"The chart library has no description for {facts.name}."
        interpretation = ""
        if available:
            primary = available[0]
            interpretation = f"{primary.label} reads {number(primary.value)}"
            if primary.previous is not None:
                movement = "up" if primary.value > primary.previous else "down" if primary.value < primary.previous else "unchanged"
                interpretation += f", {movement} from {number(primary.previous)} on the preceding bar"
            interpretation += "."
            if facts.id in {"ema", "sma", "wma"} and facts.source_value is not None:
                side = "above" if facts.source_value > primary.value else "below" if facts.source_value < primary.value else "at"
                interpretation += f" The selected price is {side} its moving average."
            elif facts.id == "rsi":
                period = facts.params.get("period")
                definition = ("RSI stands for Relative Strength Index. It compares the size of recent gains with losses"
                              + (f" over {period:g} bars" if isinstance(period, (int, float)) else "") + " on a scale from zero to 100.")
                value = primary.value
                interpretation = (f"RSI is about {value:.1f}. " +
                                  ("Gains and losses are balanced." if value == 50 else
                                   f"Recent {'gains' if value > 50 else 'losses'} have {'slightly ' if abs(value-50) <= 5 else ''}outweighed {'losses' if value > 50 else 'gains'}."))
                for zone, above in (("Overbought", True), ("Oversold", False)):
                    threshold = facts.levels.get(zone)
                    if threshold is not None and (primary.value >= threshold if above else primary.value <= threshold):
                        interpretation += f" It is in the chart’s {zone.lower()} zone, where recent {'gains' if above else 'losses'} have dominated."
                        break
                else:
                    lo, hi = facts.levels.get("Oversold"), facts.levels.get("Overbought")
                    if lo is not None and hi is not None and lo < value < hi:
                        interpretation += f" It sits between the chart’s oversold level of {lo:g} and overbought level of {hi:g}."
    if facts.basis == "catalog":
        live = "This is the library definition. There is no visible instance with a chart reading."
    else:
        where = "at the crosshair" if facts.basis == "crosshair" else "on the latest bar"
        if interpretation:
            clause = interpretation[0].lower() + interpretation[1:] if interpretation.startswith("The ") else interpretation
            live = f"For {symbol} {where}, {clause}"
        else:
            live = f"The {symbol} chart has no computed value for this indicator {where}."
    source = {**facts.model_dump(exclude_none=True), "symbol": symbol}
    # Keep equations, comparisons and signal timing authoritative. The model can explain the concept in conversational terms.
    concept = provider.explain_chart_concept(message, source, definition)
    if focus == "math" and facts.id == "macd":
        periods = [number(facts.params[k]) for k in ("fast", "slow", "signal") if isinstance(facts.params.get(k), (int, float))]
        if not all(word in concept.lower() for word in ("signal", "histogram", "average")) or not all(re.search(rf"\b{p}\b", concept) for p in periods):
            concept = ""
    parts = [concept or definition]
    if focus == "math" and facts.id != "macd":
        parts.append(facts.formula.replace("; ", ". ") if facts.formula else "The library does not publish a formula for this indicator.")
        if facts.params:
            parts.append("Its settings are " + ", ".join(f"{k} {v:g}" if isinstance(v, (float, int)) else f"{k} {v}" for k, v in facts.params.items()) + ".")
    if focus in {"reading", "plain"}:
        parts.insert(0, live)
    else:
        parts.append(live)
    sources = [evidence("Indicator library · " + facts.id, " ".join(filter(None, [facts.name, facts.description, facts.formula])))]
    if facts.basis != "catalog":
        readings = ", ".join(f"{o.label} {number(o.value)}" for o in available)
        sources.append(evidence(f"{symbol} chart · {facts.basis}", " · ".join(filter(None, [facts.bar, facts.name, readings or "No computed values"]))))
    return " ".join(parts), sources


def explain_strategy(action, facts, message, symbol):
    focus = action["focus"]
    name = facts.name
    if not facts.entry or not facts.exit:
        return f"{name} is an indicator preset. It has no entry or exit rule to generate Buy or Sell markers.", [evidence("Applied strategy", name)]
    rules = [f"The strategy marks a simulated entry when {facts.entry}.", f"It marks an exit when {facts.exit}."]
    if facts.stop:
        rules.append(facts.stop.rstrip(".") + ".")
    def spoken_label(text):
        if len(facts.inputs) != 1 or "MACD(" not in facts.inputs[0]:
            return text
        return re.sub(r"MACD\([^)]*\) (macd|signal|histogram)\b",
                      lambda m: {"macd": "the MACD line", "signal": "the signal line", "histogram": "the histogram"}[m[1]], text)
    rules = [spoken_label(rule) for rule in rules]
    fallback = f"{name} marks entries and exits in a historical simulation."
    concept = provider.explain_chart_concept(message, {**facts.model_dump(exclude_none=True), "symbol": symbol}, fallback)
    text = " ".join([concept or fallback, *rules])
    sources = [evidence("Applied strategy · executed rules", " ".join([name, *rules, *facts.inputs]))]
    if action["focus"] == "math" and facts.formulas:
        text += " The configured inputs are " + ", ".join(line.partition(" = ")[-1] for line in facts.inputs) + "."
        for id_, formula in list(facts.formulas.items())[:3]:
            text += " " + formula.replace("; ", ". ")
            sources.append(evidence("Indicator library · " + id_, formula))
    marker = facts.marker
    if marker:
        side = "Buy" if marker.side == "entry" else "Sell"
        location = {"latest": "most recent matching", "latest_bar": "latest bar’s", "selected": "selected trade’s", "crosshair": "crosshair bar’s"}[facts.basis]
        if marker.fill == "stop":
            detail = f"The {location} {side} marker on {marker.bar} came from the protective stop. The simulation filled it on that bar."
        else:
            timing = "The simulation used the next bar’s open for the fill." if marker.fill == "next_open" else "The simulation is waiting for the next bar to fill it."
            detail = f"The {location} {side} marker on {marker.bar} records when the {'entry' if marker.side == 'entry' else 'exit'} rule held at the close. {timing}"
        if focus == "signal" and marker.conditions:
            c = marker.conditions[0]
            other = number(c.right_value) if c.right == number(c.right_value) else f"{spoken_label(c.right)} at {number(c.right_value)}"
            detail += f" At that close, the rule compared {spoken_label(c.left)} at {number(c.left_value)} with {other}."
        text += " " + detail
        record = [f"{marker.bar} · {side}. {marker.reason}"]
        for c in marker.conditions:
            record.append(f"{c.left} = {number(c.left_value)}, {c.right} = {number(c.right_value)}.")
            if c.previous_left is not None and c.previous_right is not None:
                record.append(f"Previous bar, respectively {number(c.previous_left)} and {number(c.previous_right)}.")
        if marker.fill_price is not None:
            record.append(f"Simulated fill price {number(marker.fill_price)}.")
        sources.append(evidence("Chart · strategy marker", " ".join(record)))
    elif focus == "signal" or action.get("scope") or not facts.markers_available:
        loc = {"crosshair": "on the crosshair bar", "latest_bar": "on the latest bar", "selected": "for the selected trade", "latest": "in this chart window"}[facts.basis]
        text += f" There is no matching simulated marker {loc}." if facts.markers_available else " Marker history is unavailable for this chart window."
    return text, sources


def explain(action, outcome, message):
    facts, page = outcome.knowledge, outcome.page
    if not page or page.view not in {"ticker", "chart"} or not page.symbol or (action.get("symbol") and action["symbol"] != page.symbol):
        raise ValueError("The displayed chart changed before the knowledge lookup finished.")
    if isinstance(facts, KnowledgeSelection):
        text = " ".join([facts.message, ", ".join(facts.choices)]).strip()
        return [{"target": "chart_indicators", "text": text}], [], {
            "subject": action["subject"], "id": action.get("id"), "awaiting_choice": bool(facts.choices)}
    if not isinstance(facts, (IndicatorKnowledge, StrategyKnowledge)) or facts.kind != action["subject"] or (action.get("id") and facts.id != action["id"]):
        raise ValueError("The chart could not verify the requested indicator or strategy.")
    subject = {"subject": facts.kind, "id": facts.id}
    if isinstance(facts, IndicatorKnowledge):
        if action.get("instance") and action["instance"] != facts.instance:
            raise ValueError("The requested indicator instance has changed.")
        text, sources = explain_indicator(action, facts, message, page.symbol)
        target = "indicator_" + facts.instance if facts.instance else ""
        if facts.instance:
            subject["instance"] = facts.instance
    else:
        if facts.marker and action.get("marker") and action["marker"] != facts.marker.side:
            raise ValueError("The requested marker did not match the chart’s signal record.")
        text, sources = explain_strategy(action, facts, message, page.symbol)
        target = "chart_strategy"
    return [{"target": target, "text": text}], sources, subject
