"""Bounded readings from the stock tab that owns each displayed figure."""
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Text = Annotated[str, StringConstraints(max_length=180)]
Number = Annotated[float, Field(allow_inf_nan=False)]
Year = Annotated[int, Field(ge=1900, le=2199)]
Statement = Literal["income_statement", "balance_sheet", "cash_flow"]
Topic = Literal["holders", "financials", "estimates", "analysts", "options", "statistics"]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ReportQuery(Record):
    metric: Text = ""
    focus: Literal["overview", "strengths", "weaknesses", "watch"] = "overview"
    year: Year | None = None
    base_year: Year | None = None
    history: bool = False
    statement: Statement | None = None
    horizon: Literal["0q", "+1q", "0y", "+1y", "LTG"] | None = None
    side: Literal["calls", "puts", "both"] = "both"
    strike: Annotated[Number, Field(gt=0)] | None = None
    expiration: date | None = None


class Row(Record):
    target: Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_.-]{1,120}$")]


class Holder(Row):
    name: Text
    shares: Number | None = None
    fraction: Number | None = None
    change: Number | None = None
    reported: date | None = None
    transaction: Text = ""


class Holders(Record):
    kind: Literal["holders"]
    rows: list[Holder] = Field(max_length=20)


class LineItem(Row):
    name: Text
    statement: Statement
    period: date
    base: date
    value: Number
    previous: Number
    older: Number | None = None
    older_period: date | None = None
    sentiment: Literal["beneficial", "adverse", "risky", "flat", "neutral"]


class Financials(Record):
    kind: Literal["financials"]
    year: Year | None = None
    base_year: Year | None = None
    years: list[Year] = Field(max_length=30)
    rows: list[LineItem] = Field(max_length=80)


class Forecast(Row):
    period: Text
    category: Literal["eps", "revenue", "revisions", "growth", "trend"]
    mean: Number | None = None
    low: Number | None = None
    high: Number | None = None
    prior: Number | None = None
    growth: Number | None = None
    count: int | None = None
    up: int | None = None
    down: int | None = None


class Estimates(Record):
    kind: Literal["estimates"]
    rows: list[Forecast] = Field(max_length=40)


class Analysts(Record):
    kind: Literal["analysts"]
    ratings: list[Annotated[int, Field(ge=0)]] | None = Field(default=None, min_length=5, max_length=5)
    spot: Number | None = None
    mean: Number | None = None
    low: Number | None = None
    high: Number | None = None
    firm: Text = ""
    grade: Text = ""
    prior_grade: Text = ""
    reported: date | None = None


class Strike(Row):
    strike: Number
    calls: int | None = Field(default=None, ge=0)
    puts: int | None = Field(default=None, ge=0)


class Options(Record):
    kind: Literal["options"]
    spot: Number | None = None
    expiration: date | None = None
    rows: list[Strike] = Field(max_length=8)
    has_chain: bool = False
    tied: int = Field(default=0, ge=0)


class Statistic(Row):
    label: Text
    value: Text
    hint: Text = ""


class Statistics(Record):
    kind: Literal["statistics"]
    rows: list[Statistic] = Field(max_length=40)


Report = Annotated[Holders | Financials | Estimates | Analysts | Options | Statistics, Field(discriminator="kind")]
