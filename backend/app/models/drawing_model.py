"""Validation for chart drawings saved from the full-screen chart (and added by the assistant)."""
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

SYMBOL_RE = re.compile(r"^[A-Z0-9^][A-Z0-9.^=-]{0,23}$")
COLOR_RE = re.compile(r"^(#[0-9a-fA-F]{3,8}|var\(--[a-z0-9-]+\))$")
MAX_DRAWINGS = 200

DrawingType = Literal["hline", "trend", "ray", "fib", "rect"]
POINTS_NEEDED = {"hline": 1, "trend": 2, "ray": 2, "fib": 2, "rect": 2}


def clean_symbol(symbol: str) -> str:
    sym = (symbol or "").strip().upper()
    if not SYMBOL_RE.match(sym):
        raise ValueError("Invalid symbol.")
    return sym


class Point(BaseModel):
    model_config = ConfigDict(extra="forbid")
    time: int = Field(ge=0, le=4_102_444_800, description="Unix seconds (UTC) of the bar the point sits on")
    price: float = Field(gt=0, lt=1e9)


class Drawing(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    id: str = Field(min_length=1, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    type: DrawingType
    points: list[Point] = Field(min_length=1, max_length=2)
    color: str | None = Field(default=None, max_length=40)
    label: str | None = Field(default=None, max_length=80)
    note: str | None = Field(default=None, max_length=300)
    source: Literal["user", "ai"] = "user"
    hidden: bool = False
    locked: bool = False
    created_at: int | None = Field(default=None, ge=0)

    @field_validator("color")
    @classmethod
    def _color(cls, v):
        if v is not None and not COLOR_RE.match(v):
            raise ValueError("Colour must be a hex colour or a CSS variable.")
        return v

    @field_validator("points")
    @classmethod
    def _points(cls, v, info):
        need = POINTS_NEEDED.get(info.data.get("type"), 1)
        if len(v) < need:
            raise ValueError(f"This drawing needs {need} points.")
        return v[:need]


class DrawingsPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")
    drawings: list[Drawing] = Field(default_factory=list, max_length=MAX_DRAWINGS)
