from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from .report_models import Report, ReportQuery


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


Name = Annotated[str, StringConstraints(min_length=1, max_length=120)]
Symbol = Annotated[str, StringConstraints(to_upper=True, pattern=r"^[A-Za-z0-9^][A-Za-z0-9.^=-]{0,23}$")]
Period = Literal["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "max"]
Interval = Literal["1s", "2s", "3s", "5s", "15s", "30s", "1m", "2m", "3m", "5m", "15m", "30m", "1h", "4h", "1d", "1wk", "1mo"]
View = Literal["ticker", "chart", "indices", "universe", "scanner", "strategies", "premium", "calendar", "investors", "account", "admin", "users", "change-password"]


class CatalogItem(Model):
    id: Name
    name: Name


class Control(Model):
    id: Name
    value: str = Field(max_length=160)
    choices: list[Annotated[str, StringConstraints(max_length=160)]] | None = Field(default=None, max_length=100)


ShortText = Annotated[str, StringConstraints(max_length=180)]


class CalendarEvent(Model):
    title: str = Field(min_length=1, max_length=320)
    target: Name | None = None
    kind: ShortText = ""
    symbol: ShortText = ""
    time: ShortText = ""
    impact: ShortText = ""
    actual: ShortText = ""
    forecast: ShortText = ""
    previous: ShortText = ""
    source: ShortText = ""


class CalendarDay(Model):
    day: date
    count: int = Field(ge=0)
    events: list[CalendarEvent] = Field(max_length=24)
    market_region: Literal["US"] | None = None
    unavailable_categories: list[ShortText] = Field(default_factory=list, max_length=5)


class Headline(Model):
    title: str = Field(min_length=1, max_length=500)
    source: ShortText = ""
    published: int | None = Field(default=None, ge=0, le=253402300799)
    url: str = Field(default="", max_length=1500)


class NewsPage(Model):
    items: list[Headline] = Field(max_length=12)
    more: bool = False


Finite = Annotated[float, Field(allow_inf_nan=False)]


class Quote(Model):
    symbol: Symbol
    name: ShortText = ""
    currency: ShortText = ""
    price: Finite | None = None
    change_pct: Finite | None = None
    trailing_pe: Finite | None = None
    forward_pe: Finite | None = None
    beta: Finite | None = None
    market_cap: Finite | None = None


class ReadingContext(Model):
    title: ShortText
    view: View
    tab: Name | None = None
    symbol: Symbol | None = None
    quote: Quote | None = None


class Page(Model):
    title: ShortText = ""
    viewport: str = Field(default="", max_length=900)
    readings: list[Annotated[str, StringConstraints(max_length=1400)]] = Field(default_factory=list, max_length=8)
    sections: list[CatalogItem] = Field(default_factory=list, max_length=32)
    calendar: CalendarDay | None = None
    news: NewsPage | None = None
    quote: Quote | None = None


class Workspace(Model):
    view: View
    guided: bool = False
    chart_knowledge: bool = False
    stock_reports: bool = False
    stock_list: bool = False
    symbol: Symbol | None = None
    chart_symbol: Symbol
    tab: Name | None = None
    period: Period
    interval: Interval
    active_strategy: Name | None = None
    strategies: list[CatalogItem] = Field(max_length=250)
    indicators: list[Name] = Field(max_length=500)
    active_indicators: list[Name] = Field(max_length=150)
    controls: list[Control] = Field(default_factory=list, max_length=80)
    page: Page = Field(default_factory=Page)


class TurnRequest(Model):
    request_id: UUID
    message: str = Field(min_length=1, max_length=3000)
    workspace: Workspace


class Research(Model):
    symbol: Symbol
    topics: list[Literal["price", "fundamentals", "financials", "analysts", "estimates", "options", "holders", "news"]] = Field(min_length=1, max_length=8)
    period: Period = "6mo"


class Navigate(Model):
    kind: Literal["navigate"]
    view: View
    symbol: Symbol | None = None
    tab: Name | None = None
    index: Literal["SP500", "NASDAQ100", "DJIA", "SP400", "SP600"] | None = None
    tier: Literal["MEGA", "LARGE", "MID", "SMALL", "MICRO"] | None = None


class Strategy(Model):
    kind: Literal["strategy"]
    mode: Literal["apply", "backtest", "explain", "remove"]
    id: Name
    symbol: Symbol | None = None
    period: Period | None = None
    interval: Interval | None = None


class Chart(Model):
    kind: Literal["chart"]
    symbol: Symbol | None = None
    period: Period | None = None
    interval: Interval | None = None
    style: Literal["candles", "hollow", "heikin_ashi", "bars", "line", "area", "baseline"] | None = None
    indicator: Name | None = None
    indicator_mode: Literal["add", "remove"] = "add"
    indicator_period: int | None = Field(default=None, ge=1, le=1000)
    volume: bool | None = None
    adjusted: bool | None = None


class SetControl(Model):
    kind: Literal["set_control"]
    id: Name
    value: str = Field(max_length=160)


class ReadWorkspace(Model):
    kind: Literal["read_workspace"]


class ShowSection(Model):
    kind: Literal["show_section"]
    id: Name


class MarketBrief(Model):
    topics: list[Literal["events", "headlines"]] = Field(min_length=1, max_length=2)
    when: Literal["today", "selected", "latest"] = "selected"
    day: date | None = None
    market_region: Literal["US"] | None = None


class Inspect(Model):
    kind: Literal["inspect"]
    topic: Literal["trend", "indicators", "active_indicators", "opening", "analysts", "insights", "stocks", "events", "stock_events",
                   "holders", "financials", "estimates", "options", "statistics"]
    report: ReportQuery | None = None
    symbol: Symbol | None = None
    indicator: Literal["rsi", "ma", "macd"] | None = None
    limit: int = Field(default=3, ge=1, le=5)
    after: Symbol | None = None
    brief: MarketBrief | None = None


class ChartKnowledge(Model):
    """Read an indicator definition or an applied strategy's rules and simulated markers from the displayed chart."""
    kind: Literal["chart_knowledge"]
    subject: Literal["indicator", "strategy"]
    id: Name | None = None
    instance: Name | None = None
    ordinal: int | None = Field(default=None, ge=1, le=150)
    period: int | None = Field(default=None, ge=1, le=10000)
    focus: Literal["meaning", "reading", "plain", "math", "signal"] = "meaning"
    marker: Literal["entry", "exit"] | None = None
    scope: Literal["bar", "trade"] | None = None
    latest: bool = False
    symbol: Symbol | None = None


Action = Annotated[Navigate | Strategy | Chart | SetControl | ReadWorkspace | ShowSection | Inspect | ChartKnowledge, Field(discriminator="kind")]


class Plan(Model):
    intent: Literal["answer", "investment_review", "greeting", "clarify", "help", "choose_symbol", "choose_strategy", "unsupported"]
    research: list[Research] = Field(default_factory=list, max_length=3)
    brief: MarketBrief | None = None
    actions: list[Action] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def check_intent(self):
        if self.intent not in {"answer", "investment_review"} and (self.actions or self.research or self.brief):
            raise ValueError("A clarification or help message cannot execute tools.")
        return self


class Evidence(Model):
    source: Name
    text: str = Field(min_length=1, max_length=1800)
    url: str | None = Field(default=None, max_length=1500)


class BacktestSample(Model):
    name: Name
    symbol: Symbol
    source_symbol: Symbol
    interval: Interval
    period: Period
    start: int = Field(ge=-2208988800, le=253402300799)
    end: int = Field(ge=-2208988800, le=253402300799)
    bars: int = Field(ge=2)
    trades: int = Field(ge=0)
    net: float = Field(allow_inf_nan=False)
    drawdown: float = Field(ge=0, allow_inf_nan=False)
    hold: float = Field(allow_inf_nan=False)
    fee: float = Field(ge=0, allow_inf_nan=False)
    slippage: float = Field(ge=0, allow_inf_nan=False)
    position_pct: float = Field(gt=0, allow_inf_nan=False)
    capital: float = Field(gt=0, allow_inf_nan=False)
    adjusted: bool
    stale: bool = False


class DisplayedStock(Model):
    symbol: Symbol
    name: ShortText = ""
    change: Finite | None = None
    net: Finite | None = None
    score: Finite | None = None


class LegendReading(Model):
    target: Name
    name: ShortText
    reading: ShortText


class InspectionData(Model):
    report: Report | None = None
    ma: ShortText = ""
    macd: ShortText = ""
    rsi: Finite | None = Field(default=None, ge=0, le=100)
    rsi_status: ShortText = ""
    interval: Interval | None = None
    stale: bool = False
    opening: Finite | None = None
    previous: Finite | None = None
    last_price: Finite | None = None
    currency: ShortText = ""
    ratings: list[int] | None = Field(default=None, min_length=5, max_length=5)
    stocks: list[DisplayedStock] = Field(default_factory=list, max_length=5)
    legend: list[LegendReading] = Field(default_factory=list, max_length=5)
    visible_count: int = Field(default=0, ge=0)
    crosshair: bool = False
    excerpt: str = Field(default="", max_length=2400)
    calendar: CalendarDay | None = None
    news: NewsPage | None = None
    controls: list[Control] = Field(default_factory=list, max_length=12)


class PlotReading(Model):
    key: Name
    label: ShortText
    value: Finite | None = None
    previous: Finite | None = None


class IndicatorKnowledge(Model):
    kind: Literal["indicator"]
    id: Name
    name: ShortText
    instance: Name | None = None
    description: str = Field(max_length=1000)
    formula: str = Field(max_length=1600)
    params: dict[Name, Finite | ShortText] = Field(default_factory=dict, max_length=32)
    outputs: list[PlotReading] = Field(default_factory=list, max_length=32)
    source_value: Finite | None = None
    levels: dict[Name, Finite] = Field(default_factory=dict, max_length=16)
    basis: Literal["latest", "crosshair", "catalog"]
    bar: ShortText = ""
    interval: ShortText = ""


class RuleCondition(Model):
    op: Literal["gt", "gte", "lt", "lte", "crossover", "crossunder"]
    left: ShortText
    right: ShortText
    left_value: Finite
    right_value: Finite
    previous_left: Finite | None = None
    previous_right: Finite | None = None


class MarkerReading(Model):
    side: Literal["entry", "exit"]
    bar: ShortText
    reason: str = Field(max_length=1600)
    fill: Literal["next_open", "stop", "pending"]
    price: Finite | None = None
    fill_price: Finite | None = None
    conditions: list[RuleCondition] = Field(default_factory=list, max_length=6)


class StrategyKnowledge(Model):
    kind: Literal["strategy"]
    id: Name
    name: ShortText
    entry: str = Field(max_length=1800)
    exit: str = Field(max_length=1800)
    stop: str = Field(max_length=500)
    inputs: list[ShortText] = Field(max_length=32)
    formulas: dict[Name, Annotated[str, StringConstraints(max_length=1600)]] = Field(default_factory=dict, max_length=32)
    markers_available: bool
    interval: ShortText = ""
    basis: Literal["latest", "latest_bar", "crosshair", "selected"]
    marker: MarkerReading | None = None


class KnowledgeSelection(Model):
    kind: Literal["selection"]
    choices: list[ShortText] = Field(default_factory=list, max_length=12)
    message: str = Field(min_length=1, max_length=1200)


class ActionResult(Model):
    ok: bool
    text: str = Field(min_length=1, max_length=6000)
    sample: BacktestSample | None = None
    page: ReadingContext | None = None
    inspection: InspectionData | None = None
    knowledge: Annotated[IndicatorKnowledge | StrategyKnowledge | KnowledgeSelection, Field(discriminator="kind")] | None = None


class FinishRequest(Model):
    results: list[ActionResult] = Field(min_length=1, max_length=5)


class SpeechRequest(Model):
    text: str = Field(min_length=1, max_length=4096)
    voice: Name | None = None


class VoicePreference(Model):
    engine: Literal["auto", "browser", "provider"] = "auto"
    id: Annotated[str, StringConstraints(min_length=1, max_length=512)] | None = None
    lang: Annotated[str, StringConstraints(max_length=64)] | None = None

    @model_validator(mode="after")
    def check_choice(self):
        if (self.engine == "auto") != (self.id is None):
            raise ValueError("Choose a voice for this playback source.")
        if self.lang is not None and self.engine != "browser":
            raise ValueError("Language identifies a device voice.")
        return self


class ChatSessionSave(Model):
    """A saved Super Formula chat: its title and the messages exactly as the chat page renders them."""
    title: str | None = Field(default=None, max_length=200)
    messages: list[dict] = Field(max_length=400)
