"""Premium strategy registry: what exists, which settings each has (with limits), which timeframes it supports.

The settings form in the UI is generated from `settings_schema`, and `build_params` validates every request against
the same schema, so the form and the engine cannot drift apart. Defaults are the video's values unless research
(see .kiro/specs/premium-strategies/plan.md) showed a better setting; `source` names the lesson.
"""
from __future__ import annotations

from dataclasses import fields
from typing import Any, Dict, List, Optional

from .p2 import P2Params
from .p4 import P4Params
from .p5 import P5Params
from .p6 import P6Params
from .p7 import P7Params
from .smz import SmzParams

INTERVAL_ORDER = ["1s", "2s", "3s", "5s", "15s", "30s", "1m", "2m", "3m", "5m", "15m", "30m", "1h", "4h", "1d", "1wk", "1mo"]
SUPPORTED = {"1h", "4h", "1d", "1wk"}
INTERVAL_NOTES = {
    "1h": "About 2 years of history from the data source, so fewer trades to judge from.",
    "4h": "About 2 years of history from the data source, so fewer trades to judge from.",
    "1wk": "Few trades per symbol on weekly bars; the video calls weekly the strongest timeframe.",
}
UNSUPPORTED_REASON = {
    **{i: "Live-only interval: no history to analyse." for i in ("1s", "2s", "3s", "5s", "15s", "30s")},
    **{i: "The data source keeps at most 60 days of history at this interval, too little for swing structure and a 150-bar volume profile."
       for i in ("1m", "2m", "3m", "5m", "15m", "30m")},
    "1mo": "Too few monthly bars for trade statistics.",
}


def _f(key, label, group, kind, help_=None, **kw) -> Dict[str, Any]:
    return {"key": key, "label": label, "group": group, "type": kind, "help": help_, **kw}


def _risk_fields() -> List[Dict[str, Any]]:
    return [
        _f("initial_capital", "Starting capital", "Risk", "number", "Lesson 03 tests with 5,000.", min=100, max=100_000_000, step=100),
        _f("risk_pct", "Risk per trade %", "Risk", "number", "Lesson 03/10: risk 2% of the account per trade.", min=0.1, max=10, step=0.1),
        _f("fee_pct", "Fee % per side", "Risk", "number", None, min=0, max=2, step=0.01),
        _f("slippage_pct", "Slippage % per side", "Risk", "number", None, min=0, max=2, step=0.01),
    ]


def _bx_fields() -> List[Dict[str, Any]]:
    h = "THT setting from lesson 01 @0:34 (the original indicator uses 5/20/15/20/15)."
    return [
        _f("bx_short_l1", "B-Xtrender short L1", "B-Xtrender", "int", h, min=2, max=50),
        _f("bx_short_l2", "B-Xtrender short L2", "B-Xtrender", "int", h, min=3, max=100),
        _f("bx_short_l3", "B-Xtrender short L3", "B-Xtrender", "int", h, min=2, max=50),
        _f("bx_long_l1", "B-Xtrender long L1", "B-Xtrender", "int", h, min=3, max=100),
        _f("bx_long_l2", "B-Xtrender long L2", "B-Xtrender", "int", h, min=2, max=50),
    ]


P1_SCHEMA: List[Dict[str, Any]] = [
    _f("direction", "Direction", "Entry", "select", "Lesson 09/11 teach both shorts and longs.", options=["both", "long", "short"]),
    _f("pivot_left", "Swing bars left", "Structure", "int", "Bars each side that define a swing high/low.", min=2, max=15),
    _f("pivot_right", "Swing bars right", "Structure", "int", "A swing is only known this many bars later (no look-ahead).", min=2, max=15),
    _f("bos_mode", "Break of structure", "Structure", "select",
       "Candle CLOSE beyond the level (lesson 11: 'push and hold over') or any WICK through it.", options=["close", "wick"]),
    _f("anchor_mode", "Fib anchor", "Structure", "select",
       "extreme: the strongest swing in the leg (lesson 09 @5:04). recent: the latest swing.", options=["extreme", "recent"]),
    _f("min_leg_atr", "Minimum leg size (ATR)", "Structure", "number", "Ignores legs smaller than this many ATR(14).", min=0, max=20, step=0.5),
    _f("reanchor_frac", "Re-anchor after bounce", "Structure", "number",
       "A bounce of at least this fraction of the leg starts the next fib from the lower high.", min=0.1, max=0.9, step=0.01),
    _f("gp_low", "Golden pocket start", "Fibonacci", "number", "Lesson 09 @1:52: 0.618.", min=0.3, max=0.95, step=0.001),
    _f("gp_high", "Golden pocket end", "Fibonacci", "number", "Lesson 09 @1:52: 0.786.", min=0.3, max=0.95, step=0.001),
    _f("ote", "Optimal trade entry", "Fibonacci", "number", "The presenter's own 0.826 (lesson 05 @1:52); 0.886 is the common deep level.", min=0.5, max=0.99, step=0.001),
    _f("entry_level", "Entry level", "Entry", "number", "Near edge of the smart money zone (0.786); 0.786 with the stop at the swing gives 3.7:1 (lesson 12).", min=0.5, max=0.95, step=0.001),
    _f("fill_mode", "Entry fill", "Entry", "select", "touch: filled when price reaches the level. close_next_open: wait for a close inside the zone, fill at the next open.", options=["touch", "close_next_open"]),
    _f("min_rr", "Minimum reward:risk", "Entry", "number", "Lesson 10: at least 3:1.", min=0.5, max=20, step=0.5),
    _f("stop_mode", "Stop", "Exit", "select", "bos: the swing extreme (lesson 12 @1:21). smz_close: a candle close beyond the smart money zone (lesson 12 @1:47).", options=["bos", "smz_close"]),
    _f("stop_buffer_pct", "Stop buffer %", "Exit", "number", None, min=0, max=10, step=0.1),
    _f("t1_fraction", "Take at target", "Exit", "number", "Lesson 09 @4:03: half the position at the equal low/high.", min=0.1, max=1, step=0.05),
    _f("t2_rule", "Second exit", "Exit", "select", "Lesson 09 @4:12: rest on a B-Xtrender higher low. Tested: equal to the best rule on 30 stocks.", options=["bx_higher_low", "bx_turn", "bx_rise", "none"]),
    _f("after_t1_stop", "Stop after target", "Exit", "select", None, options=["original", "breakeven"]),
    _f("counter_pressure_weeks", "Opposing-pressure filter (weeks)", "Filters", "int",
       "Lesson 09 @7:37: skip when the weekly B-Xtrender shows this many weeks of pressure against the trade. 0 = off. Tested 2005-2026: no benefit, so off by default.", min=0, max=52),
] + _bx_fields() + _risk_fields()

P2_SCHEMA: List[Dict[str, Any]] = [
    _f("setups", "Setups", "Entry", "select", "bounce: buy the POC. breakout: buy a close above a thick block into thin volume.", options=["both", "bounce", "breakout"]),
    _f("entry", "Bounce entry", "Entry", "select", "Lesson 02 @11:06 enters at the point of control.", options=["poc", "block_top"]),
    _f("bars_back", "Bars back", "Volume profile", "int", "THT Volume Pro default 150 (lesson 02 @2:44).", min=30, max=500),
    _f("rows", "Rows", "Volume profile", "int", "THT Volume Pro default 35.", min=10, max=100),
    _f("value_area", "Value area", "Volume profile", "number", "THT Volume Pro default 0.70.", min=0.5, max=0.95, step=0.01),
    _f("thick_mult", "Thick block (x median)", "Volume profile", "number", "Rows at least this many times the median volume count as support/resistance.", min=1.1, max=5, step=0.1),
    _f("thin_mult", "Thin area (x median)", "Volume profile", "number", "Rows at most this many times the median are air pockets.", min=0.05, max=1, step=0.05),
    _f("gap_rows", "Air-pocket rows", "Volume profile", "int", "Thin rows required between the entry block and the next thick block.", min=1, max=10),
    _f("stop_buffer_atr", "Stop buffer (ATR)", "Exit", "number", "Stop on a close this many ATR below the block. Tested 0.25-2.0: tight stops lose.", min=0, max=5, step=0.25),
    _f("min_rr", "Minimum reward:risk", "Exit", "number", None, min=0.5, max=20, step=0.5),
    _f("require_bx", "B-Xtrender confirmation", "Filters", "select", "Lesson 02 @13:34. Tested: no benefit.", options=["off", "rising"]),
    _f("max_hold_bars", "Time stop (bars, 0 = off)", "Exit", "int", None, min=0, max=500),
] + _bx_fields() + _risk_fields()

P4_SCHEMA: List[Dict[str, Any]] = [
    _f("max_from_high", "Max % below 52-week high", "Trend template", "number", "Minervini: within 25% of the 52-week high.", min=5, max=50, step=1),
    _f("min_above_low", "Min % above 52-week low", "Trend template", "number", "Minervini: at least 30% above the 52-week low.", min=0, max=200, step=5),
    _f("base_bars", "Base length (bars)", "Base", "int", "Bars before the breakout that form the base.", min=5, max=100),
    _f("max_depth", "Max base depth %", "Base", "number", "High-to-low range of the base. Tight bases are the point of the setup.", min=3, max=40, step=1),
    _f("require_dry_up", "Volume dry-up in the base", "Base", "select", "Base volume below its 50-bar average.", options=["on", "off"]),
    _f("vol_mult", "Breakout volume (x 50-bar average)", "Entry", "number", "O'Neil: at least 40-50% above average.", min=1, max=5, step=0.1),
    _f("max_stop_pct", "Max stop %", "Exit", "number", "Stop at the base low, never more than this below the entry (Minervini: 7-8%).", min=2, max=25, step=0.5),
    _f("exit_len", "Exit average (bars)", "Exit", "int", "Sell on a close below this average.", min=10, max=200),
] + _risk_fields()

P5_SCHEMA: List[Dict[str, Any]] = [
    _f("trend_len", "Trend average (bars)", "Entry", "int", "Connors: only buy above the 200-day average.", min=50, max=400),
    _f("rsi_len", "RSI length", "Entry", "int", "Connors uses a 2-bar RSI.", min=2, max=14),
    _f("rsi_entry", "Buy below RSI", "Entry", "number", "Connors: below 10 (lower is rarer and stronger).", min=1, max=40, step=1),
    _f("exit_len", "Exit average (bars)", "Exit", "int", "Sell on the first close above this average.", min=2, max=20),
    _f("max_hold_bars", "Time stop (bars, 0 = off)", "Exit", "int", None, min=0, max=60),
    _f("stop_mode", "Price stop", "Exit", "select", "none: Connors' rules (the ATR distance only sizes the trade). atr: also sell if price falls that far.", options=["none", "atr"]),
    _f("stop_atr", "Stop distance (ATR)", "Exit", "number", "Risk unit, and the stop when the price stop is on.", min=0.5, max=10, step=0.5),
] + _risk_fields()

P6_SCHEMA: List[Dict[str, Any]] = [
    _f("min_score", "Buy at score", "Momentum", "number", "Volatility-adjusted 6- and 12-month return, reviewed each month end.", min=0, max=5, step=0.1),
    _f("exit_score", "Sell below score", "Momentum", "number", "Kept below the buy level so holdings are not traded every month.", min=-2, max=5, step=0.1),
    _f("stop_mode", "Price stop", "Exit", "select", "none: the published method (the ATR distance only sizes the trade). atr: also sell if price falls that far.", options=["none", "atr"]),
    _f("stop_atr", "Stop distance (ATR)", "Exit", "number", None, min=0.5, max=10, step=0.5),
] + _risk_fields()

P7_SCHEMA: List[Dict[str, Any]] = [
    _f("st_len", "Supertrend ATR length", "Supertrend", "int", "Common setting 10.", min=3, max=50),
    _f("st_mult", "Supertrend multiplier", "Supertrend", "number", "Common setting 3. Higher = fewer, longer trades.", min=1, max=6, step=0.5),
    _f("trend_filter", "200-bar trend filter", "Filter", "select", "Only buy while price is above its long average.", options=["on", "off"]),
    _f("filter_len", "Filter average (bars)", "Filter", "int", None, min=50, max=400),
] + _risk_fields()

STRATEGIES: Dict[str, Dict[str, Any]] = {
    "p1": {
        "id": "p1", "name": "THT Smart Money Zone", "cls": SmzParams, "schema": P1_SCHEMA, "needs_volume": False,
        "summary": "Trend and break of structure, then a Fibonacci on the last swing. Enter in the smart money zone, stop at the swing extreme, half off at the equal high/low, rest on a B-Xtrender signal. Long and short.",
        "lessons": ["14 Trend", "07 Mode", "05 Fibonacci", "09 Smart Money Zones", "12 Trading Examples", "11 Timeframes"],
    },
    "p2": {
        "id": "p2", "name": "THT Volume Profile Levels", "cls": P2Params, "schema": P2_SCHEMA, "needs_volume": True,
        "summary": "Buy the point of control after a pullback, or a close above a thick volume block into thin volume. Stop below the block, target the next thick block across the air pocket. Long only.",
        "lessons": ["02 Core Training: Volume Profile"],
    },
    "p4": {
        "id": "p4", "origin": "research", "intervals": ("1d",), "name": "52-Week-High Momentum Breakout", "cls": P4Params, "schema": P4_SCHEMA, "needs_volume": False,
        "summary": "A stock in a confirmed uptrend near its 52-week high breaks out of a tight, quiet base on strong volume. Stop at the base low (at most 8%), sell on a close below the 50-day average. Long only.",
        "lessons": ["Minervini trend template", "George & Hwang: 52-week high", "O'Neil base breakout"],
    },
    "p5": {
        "id": "p5", "origin": "research", "intervals": ("1d",), "name": "RSI(2) Pullback", "cls": P5Params, "schema": P5_SCHEMA, "needs_volume": False,
        "summary": "Buy a sharp 2-day dip (RSI(2) below 5) while price is above its 200-day average; sell on the first close above the 5-day average. Wins often, with small gains. Long only.",
        "lessons": ["Connors & Alvarez: Short Term Trading Strategies That Work"],
    },
    "p6": {
        "id": "p6", "origin": "research", "intervals": ("1d", "1wk"), "name": "Momentum Leaders", "cls": P6Params, "schema": P6_SCHEMA, "needs_volume": False,
        "summary": "Hold stocks with strong volatility-adjusted 6- and 12-month momentum, reviewed at each month end, as in the NSE Nifty200 Momentum 30 index. The rankings list shows the current leaders. Long only.",
        "lessons": ["Jegadeesh & Titman: momentum", "NSE Nifty200 Momentum 30 method"],
    },
    "p7": {
        "id": "p7", "origin": "research", "intervals": ("1d", "1wk"), "name": "Supertrend Trend Following", "cls": P7Params, "schema": P7_SCHEMA, "needs_volume": False,
        "summary": "Stay long while the Supertrend is up and price is above its 200-day average; step aside on a close below the Supertrend. Works on indices such as Nifty 50 and the S&P 500. Long only.",
        "lessons": ["Supertrend (Seban)", "Faber: 200-day timing", "AQR: a century of trend following"],
    },
}


def defaults_for(strategy: str, interval: str) -> Dict[str, Any]:
    cls = STRATEGIES[strategy]["cls"]
    base = cls()
    return {s["key"]: getattr(base, s["key"]) for s in STRATEGIES[strategy]["schema"]}


def supported_intervals(strategy: str) -> set:
    return set(STRATEGIES[strategy].get("intervals") or SUPPORTED)


def unsupported_reason(strategy: str, interval: str) -> str:
    if interval in SUPPORTED and interval not in supported_intervals(strategy):
        return "This strategy's published rules use daily bars (and weekly where shown); intraday bars are not supported."
    return UNSUPPORTED_REASON.get(interval, "Not supported.")


def timeframe_support(strategy: str) -> List[Dict[str, Any]]:
    """Every chart interval with whether this strategy supports it and why not."""
    rows = []
    allowed = supported_intervals(strategy)
    for iv in INTERVAL_ORDER:
        ok = iv in allowed
        rows.append({"id": iv, "supported": ok, "note": INTERVAL_NOTES.get(iv) if ok else unsupported_reason(strategy, iv)})
    return rows


def describe(strategy: str) -> Dict[str, Any]:
    s = STRATEGIES[strategy]
    return {
        "id": s["id"], "name": s["name"], "summary": s["summary"], "lessons": s["lessons"], "needs_volume": s["needs_volume"],
        "origin": s.get("origin", "course"),
        "settings": s["schema"], "defaults": {iv: defaults_for(strategy, iv) for iv in ("1h", "4h", "1d", "1wk")},
        "timeframes": timeframe_support(strategy),
    }


class SettingsError(ValueError):
    pass


def build_params(strategy: str, interval: str, overrides: Optional[Dict[str, Any]]):
    """Validated parameter object: defaults for the interval, plus the user's overrides, each checked against the schema."""
    spec = STRATEGIES[strategy]
    schema = {s["key"]: s for s in spec["schema"]}
    values = defaults_for(strategy, interval)
    for key, raw in (overrides or {}).items():
        if key not in schema:
            raise SettingsError(f"Unknown setting '{key}'.")
        s = schema[key]
        kind = s["type"]
        try:
            if kind == "int":
                v = int(raw)
            elif kind == "number":
                v = float(raw)
            elif kind == "select":
                v = str(raw)
                if v not in s["options"]:
                    raise SettingsError(f"'{key}' must be one of {s['options']}.")
            elif kind == "multiselect":
                v = list(raw)
                if any(x not in s["options"] for x in v):
                    raise SettingsError(f"'{key}' values must be from {s['options']}.")
            else:
                v = raw
        except (TypeError, ValueError) as e:
            if isinstance(e, SettingsError):
                raise
            raise SettingsError(f"'{key}' has an invalid value.") from e
        if kind in ("int", "number"):
            if v != v or v in (float("inf"), float("-inf")) or v < s["min"] or v > s["max"]:
                raise SettingsError(f"'{key}' must be between {s['min']} and {s['max']}.")
        values[key] = v
    if "require" in values:
        values["require"] = tuple(values["require"])
    allowed = {f.name for f in fields(spec["cls"])}
    p = spec["cls"](**{k: v for k, v in values.items() if k in allowed})
    if getattr(p, "gp_low", 0) >= getattr(p, "gp_high", 1):
        raise SettingsError("Golden pocket start must be below its end.")
    if hasattr(p, "ote") and not (p.gp_high <= p.entry_level < p.ote):
        raise SettingsError("Entry must be inside the Smart Money Zone, from the golden pocket end up to the deep retracement.")
    return p
