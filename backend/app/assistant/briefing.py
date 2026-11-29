"""Day-specific research from the mounted calendar or the dashboard's own market feeds."""
import re
from datetime import date, datetime
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from ..services import calendar_service, news_service
from .models import CalendarEvent, Evidence, Headline

_EASTERN = ZoneInfo("America/New_York")
# Use the feed's impact rating first. These explanations describe what a release
# measures and do not predict the direction of prices.
_RELEASES = (
    (r"interest rate|fomc|fed funds|rate decision", "borrowing costs"),
    (r"inflation|consumer price|\bcpi\b|\bpce\b", "consumer price pressures"),
    (r"nonfarm|payroll|unemployment|jobless", "conditions in the labor market"),
    (r"gross domestic|\bgdp\b", "growth across the economy"),
    (r"retail sales", "consumer spending at retailers"),
    (r"industrial (output|production)|industrial o/p", "industrial production"),
    (r"service sector|services (?:pmi|output)", "activity in the services sector"),
)


def _control(ws, name, default=""):
    return next((c.value for c in ws.controls if c.id == name and c.value), default)


def _day(brief, ws):
    if brief.day:
        return brief.day
    if brief.when == "selected" and ws.view == "calendar":
        if ws.page.calendar:
            return ws.page.calendar.day
        try:
            return date.fromisoformat(_control(ws, "calendar.date"))
        except ValueError:
            pass
    return calendar_service.get_washington_dc_date()


def _field(value, length=180):
    return str(value).strip()[:length] if value is not None else ""


def _event(row):
    d = row.get("details") or {}
    return CalendarEvent(title=_field(row.get("title") or row.get("company_name") or row.get("event_type"), 320),
                         kind=_field(row.get("event_type")), symbol=_field(row.get("ticker")),
                         time=_field(row.get("event_time")), source=_field(row.get("source")),
                         impact=_field(row.get("impact") or row.get("importance") or d.get("impact") or d.get("importance")),
                         actual=_field(d.get("actual", d.get("reported_eps"))),
                         forecast=_field(d.get("expected", d.get("eps_estimate"))), previous=_field(d.get("last")))


def _macro_topic(title):
    for rank, (pattern, explanation) in enumerate(_RELEASES):
        if re.search(pattern, title, re.I):
            return rank, explanation
    return len(_RELEASES) + 1, ""


def _release(event):
    if event.kind == "economic":
        return _macro_topic(event.title)
    topics = {"earnings": "company earnings", "dividend": "the company’s dividend schedule",
              "split": "changes to the share count", "ipo": "the timetable for a new listing"}
    return len(_RELEASES) if event.kind == "earnings" else len(_RELEASES) + 1, topics.get(event.kind, "")


def _priority(event):
    impact = {"high": 3, "3": 3, "medium": 2, "2": 2, "low": 1, "1": 1}.get(event.impact.lower(), 0)
    return (-impact, _release(event)[0])


def _event_rows(ws, day, region):
    shown = ws.page.calendar if ws.view == "calendar" else None
    # Older dashboard snapshots assigned "US" to every economic release.
    if region and shown and shown.market_region != region:
        shown = None
    if shown and shown.day == day and shown.count == len(shown.events):
        return shown.events, shown.count, shown.unavailable_categories, None
    # The same query and cache key as the mounted calendar, including for another day in its window.
    today = calendar_service.get_washington_dc_date()
    start = today if 0 <= (day - today).days < 15 else day
    payload = calendar_service.fetch_market_calendar_events(start_date=start, days=15)
    if region and payload.get("market_region") != region:
        raise ValueError("Unverified calendar region")
    data = payload.get("days", {}).get(str(day), [])
    query = _control(ws, "calendar.search").casefold()
    categories = _control(ws, "calendar.category", "all").split(",")
    events = [_event(row) for row in data if row.get("title") and
              ("all" in categories or row.get("event_type") in categories) and
              (not query or any(query in str(row.get(k) or "").casefold() for k in ("ticker", "company_name", "title", "description")))]
    if not events and shown and shown.day == day and shown.events:
        return shown.events, shown.count, shown.unavailable_categories, payload
    return events, len(events), payload.get("unavailable_categories", []), payload


def _spoken_title(event):
    title = event.title
    if event.kind == "economic":
        if title.casefold() == "dallas fed mfg bus idx":
            return "the Dallas Fed manufacturing survey"
        if title.casefold() == "chicago pmi":
            return "the Chicago purchasing managers’ index"
        for pattern, prefix in ((r"\s+(?:YY|YoY|Y/Y)$", "year-over-year"), (r"\s+(?:MM|MoM|M/M)$", "month-over-month")):
            if re.search(pattern, title, re.I):
                title = prefix + " " + re.sub(pattern, "", title, flags=re.I)
        for pattern, replacement in ((r"\bO/P\b", "output"), (r"\bGr\b", "growth"), (r"\bPrelim\b", "preliminary")):
            title = re.sub(pattern, replacement, title, flags=re.I)
        return title
    return f"{event.symbol} {title}" if event.symbol and event.symbol.casefold() not in title.casefold().split() else title


def _spoken_time(value):
    match = re.fullmatch(r"(\d{1,2}):([0-5]\d)\s*E[DS]?T", value.strip(), re.I)
    if not match or int(match[1]) > 23:
        return value
    hour, minutes = int(match[1]), match[2]
    clock = str(hour % 12 or 12) + (":" + minutes if minutes != "00" else "")
    return clock + (" a.m." if hour < 12 else " p.m.") + " Eastern"


def _event_summary(events, day, question):
    names = [_spoken_title(e) for e in events]
    topics = list(dict.fromkeys(t for e in events if (t := _release(e)[1])))
    date_label = f"{day:%B} {day.day}"
    lines = [f"On {date_label}, watch " + " and ".join(names) + "."]
    if set(topics) == {"consumer spending at retailers", "industrial production"}:
        lines.append("Read them together to see whether consumer spending and industrial production are moving in the same direction.")
    elif len(events) > 1 and any(not _release(e)[1] for e in events):
        lines.extend(f"{n} gives a reading on {topic}." for n, e in zip(names, events) if (topic := _release(e)[1]))
    elif topics:
        lines.append(("Together, these releases give" if len(events) > 1 else "This release gives") +
                     " a reading on " + " and ".join(topics) + ".")
    times = [_spoken_time(e.time) for e in events]
    if all(times) and len(set(times)) == 1:
        lines.append(("Both are listed for " if len(times) == 2 else "It’s listed for ") + times[0] + ".")
    elif any(times):
        lines.append("The calendar lists " + " and ".join(f"{n} at {t}" for n, t in zip(names, times) if t) + ".")
    pending = []
    wants_previous = bool(re.search(r"\b(previous|prior|last reading)\b", question, re.I))
    for e, name in zip(events, names):
        if e.kind not in {"economic", "earnings"}:
            continue
        measure = name + (" earnings per share" if e.kind == "earnings" else "")
        if e.actual:
            comparison = ""
            if e.forecast:
                comparison = f", against a forecast of {e.forecast}"
            elif e.previous and not wants_previous:
                comparison = f", compared with {e.previous} previously"
            lines.append(f"The reported figure for {measure} is {e.actual}{comparison}.")
        else:
            pending.append(name)
            if e.forecast and re.search(r"\b(forecast|expected|estimate)\b", question, re.I):
                lines.append(f"The forecast for {measure} is {e.forecast}.")
        if e.previous and wants_previous:
            lines.append(f"The previous reading for {measure} was {e.previous}.")
    if pending:
        if len(pending) == len(events):
            lines.append("The calendar hasn’t posted " + ("either result yet." if len(pending) == 2 else "the result yet."))
        else:
            lines.append("The calendar hasn’t posted the result for " + pending[0] + " yet.")
    return " ".join(lines)


def legacy_calendar_reply(reply, evidence, question):
    """Rephrase the previous calendar template using only its saved release descriptions."""
    intro = re.match(r"^The calendar lists \d+ matching events? for (\d{4}-\d{2}-\d{2}) ET\. ", reply)
    if not intro:
        return reply
    first, separator, tail = reply.partition("\n\n")
    rows = [e["text"] for e in evidence if (e.get("source") or "").endswith(" · calendar") and e.get("text")]
    events = []
    for row in rows[:2]:
        if row not in first:
            return reply
        record = row.removeprefix(intro[0])
        match = re.fullmatch(r"(.{1,320}?) \(([^()]{1,50})\)\. (?:Previous (.{1,100}?)\. )?"
                             r"The feed has no reported result(?: yet)?\.(?: It tracks .+\.)?", record)
        if not match or not _macro_topic(match[1])[1]:
            return reply
        events.append(CalendarEvent(kind="economic", title=match[1], time=match[2], previous=match[3] or ""))
    if not events:
        return reply
    try:
        day = date.fromisoformat(intro[1])
    except ValueError:
        return reply
    if tail.startswith("The market feed has no matching published headlines") and not re.search(r"\b(news|headlines?)\b", question, re.I):
        tail = ""
    return _event_summary(events, day, question) + (separator + tail if tail else "")


def ranked_events(rows, question):
    ranked = sorted(rows, key=_priority)
    named_topic, _ = _macro_topic(question)
    if named_topic < len(_RELEASES):
        return [e for e in ranked if _release(e)[0] == named_topic] or ranked
    return ranked


def event_passages(calendar, day, question, summary):
    if not calendar or calendar.day != day or calendar.count != len(calendar.events):
        return []
    events = ranked_events(calendar.events, question)[:2]
    if not events or not all(e.target and e.target.startswith("event_") for e in events):
        return []
    if len(events) == 1:
        return [(events[0].target, summary)]
    first, second = [_spoken_title(e) for e in events]
    date_label = f"On {day:%B} {day.day}"
    rest = summary.removeprefix(f"{date_label}, watch {first} and {second}. ")
    if rest == summary:
        return []
    topic = _release(events[0])[1]
    lead = f"{date_label}, start with {first}." + (f" It tracks {topic}." if topic else "")
    return [(events[0].target, lead), (events[1].target, f"Next, look at {second}. {rest}")]


def _next_economic_release(day, window):
    """Look ahead within the calendar window only after establishing that today is quiet."""
    if window is None:
        window = calendar_service.fetch_market_calendar_events(start_date=day, days=15)
    if window.get("market_region") != "US" or "economic" in window.get("unavailable_categories", []):
        return ""
    for key, rows in sorted(window.get("days", {}).items()):
        if key <= day.isoformat():
            continue
        releases = [_event(row) for row in rows if row.get("event_type") == "economic" and row.get("title")]
        if releases:
            next_day = date.fromisoformat(key)
            names = [_spoken_title(e) + (f" at {_spoken_time(e.time)}" if e.time else "") for e in releases[:2]]
            return f"Looking ahead to {next_day:%A, %B} {next_day.day}, the calendar lists " + " and ".join(names) + "."
    return ""


def _events(ws, day, question, brief):
    region = brief.market_region
    label = f"{day:%A, %B} {day.day}"
    name = "U.S. market calendar" if region else "market calendar"
    try:
        rows, count, unavailable, window = _event_rows(ws, day, region)
    except (ValueError, OSError, RuntimeError, KeyError, TypeError):
        message = f"I couldn’t verify the {name} for {label}."
        return [Evidence(source="Events & news · calendar", text=message)], message
    categories = _control(ws, "calendar.category", "all").split(",")
    unavailable = [c for c in unavailable if "all" in categories or c in categories]
    names = {"earnings": "earnings", "economic": "economic releases", "split": "stock splits", "ipo": "IPOs"}
    missing = ", ".join(names.get(c, c) for c in unavailable)
    coverage = f"The feed couldn’t verify {missing} for {label}." if missing else ""
    if not rows:
        filtered = " with the current filters" if "all" not in categories or _control(ws, "calendar.search") else ""
        message = coverage or f"The {name} has no events listed for {label}{filtered}."
        if region and brief.when == "today" and not filtered and not coverage:
            try:
                upcoming = _next_economic_release(day, window)
            except (ValueError, OSError, RuntimeError, KeyError, TypeError):
                upcoming = ""
            if upcoming:
                message += " " + upcoming
        return [Evidence(source="Events & news · calendar", text=message)], message
    ranked = ranked_events(rows, question)
    intro = f"The calendar lists {count} matching event{'s' if count != 1 else ''} for {day} ET."
    findings = []
    for event in ranked[:3]:
        prefix = event.symbol and event.kind != "economic" and not event.title.upper().startswith(event.symbol.upper() + " ")
        title = (event.symbol + " · " if prefix else "") + event.title
        timing = re.sub(r"\bE[DS]T\b", "ET", event.time)
        line = f"{title} ({timing})." if timing else title + "."
        figures = [f"{label} {value}" for label, value in
                   (("reported EPS" if event.kind == "earnings" else "actual", event.actual),
                    ("estimated EPS" if event.kind == "earnings" else "forecast", event.forecast),
                    ("previous", event.previous)) if value]
        if figures:
            details = ", ".join(figures)
            line += " " + details[0].upper() + details[1:] + "."
        if not event.actual and event.kind in {"economic", "earnings"}:
            line += " The feed has no reported result."
        findings.append(Evidence(source=(event.source or "Dashboard")[:90] + " · calendar", text=line))
    findings[0].text = intro + " " + findings[0].text
    summary = _event_summary(ranked[:2], day, question)
    if coverage:
        findings.append(Evidence(source="Events & news · calendar", text=coverage))
        summary += " " + coverage
    return findings, summary


def _published(article):
    if not article.published:
        return None
    return datetime.fromtimestamp(article.published, _EASTERN)


def _news_rows(ws, day, latest):
    shown = ws.page.news if ws.view == "calendar" else None
    def matches(article):
        stamp = _published(article)
        return latest or (stamp is not None and stamp.date() == day)
    if shown:
        matching = [a for a in shown.items if matches(a)]
        if len(matching) >= 2 or not shown.more:
            return matching
    category = _control(ws, "calendar.news.category", "general")
    query = _control(ws, "calendar.news.search").casefold()
    articles = []
    for row in news_service.fetch_finnhub_news(category=category):
        if not row.get("headline"):
            continue
        if query and not any(query in str(row.get(k) or "").casefold() for k in ("headline", "summary", "source", "related_symbols")):
            continue
        stamp = row.get("datetime")
        article = Headline(title=_field(row["headline"], 500), source=_field(row.get("source")),
                           published=stamp if isinstance(stamp, int) and 0 < stamp <= 253402300799 else None,
                           url=_field(row.get("url"), 1500))
        if matches(article):
            articles.append(article)
    return articles or (matching if shown else [])


def _headlines(ws, day, latest):
    try:
        articles = _news_rows(ws, day, latest)
    except (ValueError, OSError, RuntimeError, TypeError):
        message = "The market news feed is unavailable."
        return [Evidence(source="Market news · Finnhub", text=message)], message
    if not articles:
        span = "in the latest market feed" if latest else f"for {day} ET"
        note = Evidence(source="Market news · Finnhub", text=f"The market feed has no matching published headlines {span}.")
        summary = "The latest feed shows no matching headlines." if latest else f"The feed shows no matching headlines for {day:%B} {day.day}."
        return [note], summary
    findings, stories, seen = [], [], set()
    # For a dated briefing, surface broad economic developments before other stories.
    # Explicit latest-news requests keep the feed in publication order.
    ordered = sorted(articles, key=lambda a: (0 if latest else _macro_topic(a.title)[0], -(a.published or 0)))
    for article in ordered:
        if article.title.casefold() in seen:
            continue
        seen.add(article.title.casefold())
        stamp = _published(article)
        when = stamp.strftime("%Y-%m-%d %H:%M ET") if stamp else "publication time unavailable"
        try:
            parsed = urlsplit(article.url)
            url = article.url if parsed.scheme in {"https", "http"} and parsed.hostname else None
        except ValueError:
            url = None
        source = (article.source or "Market news")[:120]
        findings.append(Evidence(source=source, text=f"{source} ({when}) reported “{article.title}”.", url=url))
        published = f" on {stamp:%B} {stamp.day}" if stamp and latest else ""
        stories.append(f"{source} reported{published}, “{article.title.rstrip('.')}.”")
        if len(findings) == 2:
            break
    return findings, " ".join(stories)


def collect(brief, workspace, question=""):
    day = _day(brief, workspace)
    evidence, paragraphs = [], []
    if "events" in brief.topics:
        rows, summary = _events(workspace, day, question, brief)
        evidence.extend(rows)
        paragraphs.append(summary)
    if "headlines" in brief.topics:
        rows, summary = _headlines(workspace, day, brief.when == "latest" and not brief.day)
        evidence.extend(rows)
        paragraphs.append(summary)
    return [{**e.model_dump(exclude_none=True), "in_brief": True} for e in evidence], "\n\n".join(paragraphs)
