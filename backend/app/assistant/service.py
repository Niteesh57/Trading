from typing import get_args

from fastapi import HTTPException

from . import briefing, chart_knowledge, guidance, planning, provider, repository, research, stock_planning, strategy_review
from .models import Chart, ChartKnowledge, Inspect, Navigate, ReadWorkspace, Research, SetControl, ShowSection, Strategy, View
from .responses import GREETING, clarification

_TABS = {
    "ticker": {"overview", "options", "financials", "analysts", "estimates", "news", "holders"},
    "indices": {"overview", "options", "constituents"},
    "account": {"watchlists", "presets", "password"},
}
_REPLIES = {
    "answer": "",
    "greeting": GREETING,
    "clarify": "",
    "investment_review": "Weigh these observations against your time horizon and tolerance for losses. The investment decision is yours.",
    "choose_symbol": "Which ticker would you like me to research?",
    "choose_strategy": "Which strategy should I use? You can give its name from the strategy library.",
    "help": "I can explain market data, compare analyst ratings, backtest a strategy, apply it to your chart, or change a workspace control. Try “Backtest EMA 9/21 on AAPL.”",
    "unsupported": "I can help with dashboard research, chart settings and strategies. What would you like to explore?",
}


def available_views(user):
    views = list(get_args(View))
    return views if user.get("role") == "admin" else [v for v in views if v not in {"admin", "users"}]


def _validate(action, workspace, views):
    if isinstance(action, Navigate):
        if action.view not in views:
            raise HTTPException(403, "Your account cannot open that workspace.")
        if action.tab and action.tab not in _TABS.get(action.view, set()):
            raise ValueError("Unknown workspace tab.")
    if isinstance(action, Strategy) and action.id not in {s.id for s in workspace.strategies}:
        raise ValueError("That strategy is no longer in the available catalog.")
    if isinstance(action, Chart) and action.indicator and action.indicator not in workspace.indicators:
        raise ValueError("Unknown chart indicator.")
    if isinstance(action, ShowSection) and action.id not in {s.id for s in workspace.page.sections}:
        raise ValueError("That section is unavailable on the current page.")
    if isinstance(action, SetControl):
        if action.id.split(".")[0] not in views:
            raise HTTPException(403, "Your account cannot use that workspace control.")
        control = next((c for c in workspace.controls if c.id == action.id), None)
        if control is None or (control.choices is not None and action.value not in control.choices):
            raise ValueError("That control or value is unavailable on the current page.")


def start(user, request):
    uid = user["id"]
    existing = repository.find(uid, request.request_id)
    if existing:
        if existing["message"] != request.message:
            raise HTTPException(409, "This request ID was already used for another message.")
        return {"turn": existing, "dispatch": False}
    if not provider.configured():
        raise HTTPException(503, "Configure the backend assistant URL and model to enable chat.")
    recent = repository.history(uid, 6)
    views = available_views(user)
    ws = request.workspace
    plan = planning.direct(request.message, ws, recent[-1] if recent else None)
    if plan is None:
        history = [{"user": t["message"][:600], "reply": t["reply"][:1400], "actions": t["actions"],
                    "results": [{"ok": r["ok"], "text": r["text"][:240]} for r in t["results"] or []]} for t in recent]
        plan = provider.make_plan(request.message, ws, history, views)
        if ws.guided and ws.stock_reports:
            stock_planning.guide_plan(plan, ws, request.message)
    if planning.assessment_question(request.message):
        for action in plan.actions:
            if isinstance(action, Strategy) and action.mode == "apply":
                action.mode = "backtest"
    if plan.intent == "answer" and not (plan.brief or plan.research or plan.actions):
        plan.actions = [ReadWorkspace(kind="read_workspace")]
    if ws.guided and plan.brief and not plan.research and all(isinstance(a, Navigate) and a.view == "calendar" for a in plan.actions):
        brief = plan.brief
        if brief.when == "today" and not brief.day:
            brief.day = briefing.calendar_service.get_washington_dc_date()
        plan = planning.inspection_plan(ws, "events", brief=brief)
    try:
        view, tab, symbol = ws.view, ws.tab, ws.symbol
        for action in plan.actions:
            _validate(action, ws, views)
            if isinstance(action, Navigate):
                view, tab, symbol = action.view, action.tab or "overview", action.symbol or symbol
            if isinstance(action, Chart) or (isinstance(action, Strategy) and action.mode == "apply"):
                view = "premium" if isinstance(action, Strategy) and action.id.startswith("premium_") else "chart"
                tab, symbol = None, action.symbol or symbol or ws.chart_symbol
            if isinstance(action, Inspect):
                if action.report is not None and (not ws.stock_reports or action.topic not in stock_planning.TABS):
                    raise ValueError("This workspace does not support that stock report.")
                destinations, expected_tab = guidance.targets(action.topic)
                if not ws.guided or view not in destinations or (expected_tab and tab != expected_tab) or (action.symbol and action.symbol != symbol):
                    raise ValueError("That reading needs its corresponding dashboard page.")
            if isinstance(action, ChartKnowledge):
                if not ws.chart_knowledge or view not in {"ticker", "chart"} or not symbol or (action.symbol and action.symbol != symbol):
                    raise ValueError("This lookup needs an open stock chart.")
                action.symbol = symbol
                if action.subject == "indicator" and action.id and action.id not in {*ws.indicators, *ws.active_indicators}:
                    raise ValueError("That indicator is absent from the chart library.")
    except ValueError as err:
        raise HTTPException(422, str(err)) from None

    # Always ground an investment review in actual numbers. Ambiguous assets need a follow-up.
    if plan.intent == "investment_review" and not plan.research:
        if ws.symbol:
            plan.research = [Research(symbol=ws.symbol, topics=["price", "fundamentals", "analysts"])]
        elif not any(isinstance(a, Strategy) for a in plan.actions):
            plan.intent, plan.actions = "choose_symbol", []
    reply = _REPLIES[plan.intent]
    if plan.intent == "clarify":
        quote = ws.page.quote
        reply = clarification(ws.view, ws.symbol, quote.model_dump() if quote and quote.symbol == ws.symbol else None)
    if plan.intent == "choose_symbol" and planning.assessment_question(request.message):
        reply = "Which company or ticker should I compare strategies on?"
    evidence = research.collect(plan.research)
    if plan.brief:
        brief_evidence, summary = briefing.collect(plan.brief, ws, request.message)
        if evidence and not plan.actions:
            reply = _compose(request.message, evidence, [], reply)
        reply = "\n\n".join(part for part in (summary, reply) if part)
        evidence.extend(brief_evidence)
    actions = [a.model_dump(mode="json", exclude_none=True) for a in plan.actions]
    if evidence and not actions and not plan.brief:
        reply = _compose(request.message, evidence, [], reply)
    turn, inserted = repository.record(uid, request, reply, actions, evidence)
    if turn["message"] != request.message:
        raise HTTPException(409, "This request ID was already used for another message.")
    return {"turn": turn, "dispatch": inserted and bool(actions)}


def finish(user, request_id, payload):
    uid = user["id"]
    turn = repository.find(uid, request_id)
    if turn is None:
        raise HTTPException(404, "Conversation turn not found.")
    if len(turn["actions"]) != len(payload.results):
        raise HTTPException(422, "Each requested action needs one result.")
    if turn["results"] is not None:
        return turn
    results = [r.model_dump(mode="json", exclude_none=True) for r in payload.results]
    evidence = list(turn["evidence"])
    for action, outcome, result in zip(turn["actions"], payload.results, results):
        if action["kind"] in {"inspect", "chart_knowledge"} and result["ok"]:
            try:
                if action["kind"] == "chart_knowledge":
                    steps, sources, result["subject"] = chart_knowledge.explain(action, outcome, turn["message"])
                else:
                    steps, sources = guidance.inspect(action, outcome, turn["message"])
                    if action.get("report") is not None:
                        report = outcome.inspection.report
                        if report.kind == "financials":
                            result["report_context"] = {"year": report.year, "base_year": report.base_year}
                        elif report.kind == "options" and report.rows:
                            result["report_context"] = {"strike": report.rows[0].strike}
                result.update(guide=steps, text=" ".join(s["text"] for s in steps))
                evidence.extend(sources)
            except ValueError as error:
                result.update(ok=False, text=str(error))
        elif result["ok"] and result.get("page") and action["kind"] in {"navigate", "show_section"}:
            target = action.get("id") or {"ticker": "quote", "calendar": "events"}.get(action.get("view"))
            if target:
                result["guide"] = [{"target": target, "text": result["text"]}]
        result.pop("inspection", None)
        result.pop("knowledge", None)
    reply = _compose(turn["message"], evidence, results, turn["reply"], turn["actions"])
    return repository.finish(uid, request_id, results, reply, evidence)


def _compose(message, evidence, results, closing, actions=()):
    readers = {"inspect", "chart_knowledge"}
    if any(a["kind"] in readers for a in actions) and all(a["kind"] in readers | {"navigate", "show_section"} for a in actions):
        inspected = [r["text"] for a, r in zip(actions, results) if a["kind"] in readers or not r["ok"]]
        return "\n\n".join(filter(None, [*inspected, *[e["text"] for e in evidence if not e.get("in_brief")], closing]))
    already_explained = closing or any(a["kind"] in readers for a in actions)
    evidence = [e for e in evidence if not (already_explained and e.get("in_brief")) and e["text"] not in closing]
    readings = [r for a, r in zip(actions, results) if a["kind"] == "read_workspace" and r["ok"]]
    page_answer = provider.answer_page(message, "\n".join(r["text"] for r in readings), readings[-1].get("page")) if readings else ""
    comparison, _ = strategy_review.compare(actions, results)
    if comparison:
        notes = [r["text"] for a, r in zip(actions, results) if not r["ok"] or
                 (a["kind"] != "read_workspace" and (a.get("mode") != "backtest" or not r.get("sample")))]
        return "\n\n".join(filter(None, [comparison, *notes, page_answer, *[e["text"] for e in evidence], closing]))
    if readings:
        other = [r["text"] for a, r in zip(actions, results) if a["kind"] != "read_workspace" or not r["ok"]]
        return "\n\n".join(dict.fromkeys(filter(None, [*other, page_answer, *[e["text"] for e in evidence], closing])))
    observations = [e["text"] for e in evidence] + [r["text"] for r in results]
    selected = provider.select_findings(message, observations)
    paragraphs = [observations[i] for i in selected]
    # Always acknowledge changes to the workspace, even when market findings lead the answer.
    for action, result in zip(actions, results):
        changed = action["kind"] in {"chart", "navigate", "set_control", "show_section", "chart_knowledge"} or action.get("mode") in {"apply", "remove"}
        if (changed or not result["ok"]) and result["text"] not in paragraphs:
            paragraphs.append(result["text"])
    if closing:
        paragraphs.append(closing)
    if planning.assessment_question(message) and len(results) == 1 and results[0].get("ok") and results[0].get("sample"):
        paragraphs.insert(0, strategy_review.assessment(results[0]["sample"]))
    return "\n\n".join(paragraphs)
