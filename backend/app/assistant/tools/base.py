"""One registry of read-only data tools, shared by the chat and the MCP endpoint.

A tool is a plain function with a pydantic input model. The registry validates inputs, enforces
per-user rate limits, and wraps every answer in the same ToolResult envelope (rows, source, as-of
time, notes) so the chat can draw a table card and an MCP client can read the same data.
"""
import contextvars
import math
import threading
import time
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable

from pydantic import BaseModel, ConfigDict, Field, ValidationError

RATE_LIMIT_CALLS = 30      # tool calls per user ...
RATE_LIMIT_WINDOW = 60.0   # ... per this many seconds


class ToolInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Column(BaseModel):
    key: str
    label: str
    unit: str | None = None


class Series(BaseModel):
    name: str
    points: list[dict[str, Any]]


class Table(BaseModel):
    """An extra table on a result card, for example a per-strategy summary under the detailed rows."""
    title: str
    columns: list[Column]
    rows: list[dict[str, Any]]


class ToolResult(BaseModel):
    tool: str
    title: str
    inputs: dict[str, Any]
    columns: list[Column]
    rows: list[dict[str, Any]]
    series: list[Series] = Field(default_factory=list)
    tables: list[Table] = Field(default_factory=list)
    facts: list[str] = Field(default_factory=list)
    source: str
    as_of: str
    notes: list[str] = Field(default_factory=list)
    # Optional price chart for the card: {symbol, candles: [{time, open, high, low, close}], drawings: [...],
    # lines: [{name, color, points: [{time, value}]}]}. The browser draws it; it is not sent back to the model.
    chart: dict[str, Any] | None = None


class ToolError(Exception):
    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.message, self.status = message, status


@dataclass(frozen=True)
class Tool:
    name: str
    title: str
    description: str
    input_model: type[ToolInput]
    handler: Callable[[Any], ToolResult]
    premium: bool = False


_TOOLS: dict[str, Tool] = {}


def register(name: str, title: str, description: str, input_model: type[ToolInput], premium: bool = False):
    def wrap(handler):
        _TOOLS[name] = Tool(name, title, description, input_model, handler, premium)
        return handler
    return wrap


_progress: contextvars.ContextVar = contextvars.ContextVar("tool_progress", default=None)
_user: contextvars.ContextVar = contextvars.ContextVar("tool_user", default=None)


def current_user() -> dict[str, Any]:
    """The signed-in user a tool runs for. Tools that read personal data (watchlists) use only this user's rows."""
    user = _user.get()
    if not user or not user.get("id"):
        raise ToolError("This needs a signed-in user.", 401)
    return user


def is_premium(user: dict[str, Any] | None) -> bool:
    user = user or {}
    return user.get("role") in {"premium", "admin"} or user.get("plan") == "premium"


def report(done: int, total: int, message: str = "") -> None:
    """Long tools call this as they work. The chat shows it as live progress; outside a chat it does nothing."""
    sink = _progress.get()
    if sink:
        sink({"done": done, "total": total, "message": message})


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def clean(value: Any) -> Any:
    """JSON-safe: NaN and infinity become None, nested containers are cleaned."""
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, dict):
        return {k: clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [clean(v) for v in value]
    return value


def catalog() -> list[dict[str, Any]]:
    return [{"name": t.name, "title": t.title, "description": t.description, "premium": t.premium,
             "input_schema": t.input_model.model_json_schema()} for t in _TOOLS.values()]


def openai_definitions() -> list[dict[str, Any]]:
    """The same tools as function definitions for a model that supports native tool calling."""
    return [{"type": "function", "function": {"name": t.name, "description": t.description,
                                                "parameters": t.input_model.model_json_schema()}} for t in _TOOLS.values()]


def run(name: str, arguments: dict[str, Any] | None, user: dict[str, Any] | None = None, on_progress=None) -> dict[str, Any]:
    tool = _TOOLS.get(name)
    if tool is None:
        raise ToolError(f"Unknown tool: {name}", 404)
    if tool.premium and not is_premium(user):
        raise ToolError("This tool needs a premium account.", 403)
    try:
        params = tool.input_model.model_validate(arguments or {})
    except ValidationError as err:
        problems = "; ".join(f"{'.'.join(map(str, e['loc'])) or 'input'}: {e['msg']}" for e in err.errors()[:5])
        raise ToolError(f"Invalid input for {name}: {problems}") from None
    token = _progress.set(on_progress)
    who = _user.set(user)
    try:
        result = tool.handler(params)
    finally:
        _progress.reset(token)
        _user.reset(who)
    return clean(result.model_dump(mode="json"))


class RateLimiter:
    def __init__(self, calls: int = RATE_LIMIT_CALLS, window: float = RATE_LIMIT_WINDOW):
        self.calls, self.window = calls, window
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str, now: float | None = None) -> None:
        now = time.monotonic() if now is None else now
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] > self.window:
                hits.popleft()
            if len(hits) >= self.calls:
                raise ToolError("Too many data requests. Please wait a minute and try again.", 429)
            hits.append(now)


limiter = RateLimiter()


def run_for_user(user: dict[str, Any], name: str, arguments: dict[str, Any] | None, on_progress=None) -> dict[str, Any]:
    limiter.check(str(user["id"]))
    return run(name, arguments, user, on_progress)
