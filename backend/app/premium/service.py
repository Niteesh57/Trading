"""Premium analysis service: fetch candles, run a strategy, serialise for the API. US symbols and indices only."""
from __future__ import annotations

import hashlib
import json
import logging
import math
import threading
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
import yfinance as yf

from ..services.yfinance_service import to_yf_symbol
from .p1 import run_p1
from .p2 import run_p2
from .p4 import run_p4
from .p5 import run_p5
from .p6 import run_p6
from .p7 import run_p7
from .registry import STRATEGIES, build_params, supported_intervals, unsupported_reason
from .stats import win_ratio_report

logger = logging.getLogger(__name__)

HISTORY_YEARS = 21
FRAME_TTL = 300
RESULT_TTL = 300
PERIOD_DAYS = {"1mo": 31, "3mo": 92, "6mo": 183, "1y": 366, "2y": 731, "5y": 1827, "max": None}

_frames: Dict[str, Any] = {}
_results: Dict[str, Any] = {}
_lock = threading.Lock()
_gate = threading.BoundedSemaphore(3)  # at most 3 analyses at once; the engine is CPU heavy


class Busy(Exception):
    pass


class DataError(Exception):
    pass


def _fetch(symbol: str, interval: str, *, raise_history_errors: bool = False) -> pd.DataFrame:
    sym = to_yf_symbol(symbol)
    t = yf.Ticker(sym)
    if interval in ("1h", "4h"):
        df = t.history(period="2y", interval="1h", auto_adjust=True)
        if interval == "4h" and not df.empty:
            df = df.resample("4h", origin="start_day", offset="9h30min").agg(
                {"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"}).dropna(subset=["Open", "Close"])
    else:
        options = {"raise_errors": True} if raise_history_errors else {}
        df = t.history(period="max", interval=interval, auto_adjust=True, **options)
        if not df.empty:
            cutoff = pd.Timestamp.now(tz=df.index.tz) - pd.DateOffset(years=HISTORY_YEARS)
            df = df[df.index >= cutoff]
    if df.empty:
        raise DataError(f"No price data for {symbol}.")
    df = df[["Open", "High", "Low", "Close", "Volume"]].copy()
    df = df[~df.index.duplicated(keep="last")].sort_index()
    df = df[(df["Close"] > 0) & (df["High"] >= df["Low"])].dropna(subset=["Open", "High", "Low", "Close"])
    df["Volume"] = df["Volume"].fillna(0)
    return df


def get_frame(symbol: str, interval: str) -> pd.DataFrame:
    key = f"{symbol.upper()}|{interval}"
    now = time.time()
    with _lock:
        hit = _frames.get(key)
        if hit and now - hit[0] < FRAME_TTL:
            return hit[1]
    df = _fetch(symbol, interval)
    with _lock:
        _frames[key] = (now, df)
        if len(_frames) > 60:
            for k in sorted(_frames, key=lambda k: _frames[k][0])[:20]:
                _frames.pop(k, None)
    return df


def _clean(o: Any) -> Any:
    """Recursively convert numpy/pandas values to JSON-safe primitives (NaN/inf -> None)."""
    if o is None or isinstance(o, (str, bool)):
        return o
    if isinstance(o, (np.bool_,)):
        return bool(o)
    if isinstance(o, (int, np.integer)):
        return int(o)
    if isinstance(o, (float, np.floating)):
        v = float(o)
        return None if math.isnan(v) or math.isinf(v) else v
    if isinstance(o, dict):
        return {str(k): _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple, set)):
        return [_clean(v) for v in o]
    if isinstance(o, np.ndarray):
        return [_clean(v) for v in o.tolist()]
    return str(o)


def _epoch(index: pd.DatetimeIndex) -> np.ndarray:
    idx = index.tz_convert("UTC") if index.tz is not None else index.tz_localize("UTC")
    return (idx.asi8 // 10**9).astype(np.int64)


def _dates(index: pd.DatetimeIndex) -> List[str]:
    return [str(x) for x in (index.tz_localize(None) if index.tz is not None else index).strftime("%Y-%m-%d")]


def _run(strategy: str, df: pd.DataFrame, interval: str, params, *, coverage_start: Optional[date] = None) -> Dict[str, Any]:
    if strategy == "p1":
        return run_p1(df, interval, params)
    if strategy == "p2":
        return run_p2(df, interval, params, coverage_start=coverage_start)
    if strategy in RULE_ENGINES:
        return RULE_ENGINES[strategy](df, interval, params)
    raise ValueError(f"Unknown strategy '{strategy}'.")


RULE_ENGINES = {"p4": run_p4, "p5": run_p5, "p6": run_p6, "p7": run_p7}


def _validate(strategy: str, symbol: str, interval: str) -> None:
    if strategy not in STRATEGIES:
        raise ValueError(f"Unknown strategy '{strategy}'.")
    if not symbol or len(symbol) > 15 or not all(ch.isalnum() or ch in "^.-=" for ch in symbol):
        raise ValueError("Invalid symbol.")
    if interval not in supported_intervals(strategy):
        raise ValueError(unsupported_reason(strategy, interval))


def _key(strategy, symbol, interval, params, df) -> str:
    raw = json.dumps([strategy, symbol.upper(), interval, params.to_dict(), len(df), int(df.index[-1].value)], sort_keys=True, default=str)
    return hashlib.sha1(raw.encode()).hexdigest()


def run_cached(strategy: str, symbol: str, interval: str, settings: Optional[Dict[str, Any]]):
    """Returns (df, params, raw engine result). Raises ValueError for bad input, DataError, Busy."""
    _validate(strategy, symbol, interval)
    params = build_params(strategy, interval, settings)
    df = get_frame(symbol, interval)
    key = _key(strategy, symbol, interval, params, df)
    with _lock:
        hit = _results.get(key)
        if hit and time.time() - hit[0] < RESULT_TTL:
            return df, params, hit[1]
    if not _gate.acquire(blocking=False):
        raise Busy("The analysis engine is busy. Try again in a few seconds.")
    try:
        t0 = time.time()
        res = _run(strategy, df, interval, params)
        logger.info("[premium] %s %s %s: %d bars, %d trades, %.2fs", strategy, symbol, interval, len(df), len(res["trades"]), time.time() - t0)
    finally:
        _gate.release()
    with _lock:
        _results[key] = (time.time(), res)
        if len(_results) > 80:
            for k in sorted(_results, key=lambda k: _results[k][0])[:30]:
                _results.pop(k, None)
    return df, params, res


def win_ratio(strategy: str, symbol: str, interval: str, settings: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    df, params, res = run_cached(strategy, symbol, interval, settings)
    if res.get("disabled_reason"):
        return {"strategy": strategy, "symbol": symbol.upper(), "interval": interval, "available": False, "reason": res["disabled_reason"]}
    times = _dates(df.index)
    report = win_ratio_report(res["trades"], len(df), times, 0.7, res["stats"]["buy_hold_pct"] if res.get("stats") else None)
    out = {"strategy": strategy, "name": STRATEGIES[strategy]["name"], "symbol": symbol.upper(), "interval": interval, "available": True,
           "settings": params.to_dict(), "report": report, "account": res.get("stats")}
    return _clean(out)


def compare(symbol: str, interval: str, strategies: Optional[List[str]] = None) -> Dict[str, Any]:
    """Headline numbers for each strategy at its default settings, so a user can pick the better fit for this symbol."""
    rows = []
    for sid in strategies or list(STRATEGIES):
        if sid in STRATEGIES and interval not in supported_intervals(sid):
            rows.append({"strategy": sid, "name": STRATEGIES[sid]["name"], "available": False, "reason": unsupported_reason(sid, interval)})
            continue
        _validate(sid, symbol, interval)
        try:
            w = win_ratio(sid, symbol, interval, None)
        except (ValueError, DataError) as e:
            rows.append({"strategy": sid, "name": STRATEGIES.get(sid, {}).get("name", sid), "available": False, "reason": str(e)})
            continue
        if not w.get("available"):
            rows.append({"strategy": sid, "name": STRATEGIES[sid]["name"], "available": False, "reason": w.get("reason")})
            continue
        o, rc = w["report"]["overall"], w["report"]["recent"]
        rows.append({"strategy": sid, "name": w["name"], "available": True, "verdict": w["report"]["verdict"],
                     "trades": o.get("trades"), "win_rate": o.get("win_rate"), "payoff_ratio": o.get("payoff_ratio"),
                     "breakeven_win_rate": o.get("breakeven_win_rate"), "expectancy_r": o.get("expectancy_r"),
                     "recent_trades": rc.get("trades"), "recent_expectancy_r": rc.get("expectancy_r"),
                     "reliability": o.get("reliability")})
    return _clean({"symbol": symbol.upper(), "interval": interval, "rows": rows})


def analyze(strategy: str, symbol: str, interval: str, period: str = "1y", settings: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Everything the premium chart draws: zones, trades, structure, indicator series and the volume profile."""
    df, params, res = run_cached(strategy, symbol, interval, settings)
    n = len(df)
    days = PERIOD_DAYS.get(period, PERIOD_DAYS["1y"])
    first = 0
    if days is not None:
        cutoff = df.index[-1] - timedelta(days=days)
        if cutoff.tzinfo is not None:  # index.values is UTC when the index is timezone-aware
            cutoff = cutoff.tz_convert("UTC").tz_localize(None)
        first = int(np.searchsorted(df.index.values, cutoff.to_datetime64()))
        first = max(0, min(first, n - 1))
    epoch, dates = _epoch(df.index), _dates(df.index)

    def tm(i: Optional[int]) -> Optional[Dict[str, Any]]:
        return None if i is None else {"i": int(i), "t": int(epoch[int(i)]), "d": dates[int(i)]}

    out: Dict[str, Any] = {
        "strategy": strategy, "name": STRATEGIES[strategy]["name"], "symbol": symbol.upper(), "interval": interval, "period": period,
        "settings": params.to_dict(), "bars": n, "window": {"first": first, "last": n - 1, "from": dates[first], "to": dates[-1]},
        "available": not res.get("disabled_reason"), "reason": res.get("disabled_reason"), "volume": {"zero_pct": res.get("zero_volume_pct")},
        "stats": res.get("stats"),
    }
    if not out["available"]:
        return _clean(out)

    # the exact candles the engine analysed, so every zone, marker and series lines up with the chart
    o_, h_, l_, c_, v_ = (df[k].values for k in ("Open", "High", "Low", "Close", "Volume"))
    out["candles"] = [{"time": int(epoch[i]), "open": float(o_[i]), "high": float(h_[i]), "low": float(l_[i]),
                       "close": float(c_[i]), "volume": float(v_[i])} for i in range(first, n)]
    trades = []
    for t in res["trades"]:
        if t["exit_idx"] < first:
            continue
        trades.append({**{k: v for k, v in t.items() if k not in ("exits", "info")}, "entry": tm(t["entry_idx"]), "exit": tm(t["exit_idx"]),
                       "exits": [{**x, **tm(x["idx"])} for x in t["exits"]], "info": t.get("info")})
    out["trades"] = trades
    if strategy == "p1":
        zones = []
        for z in res["zones"]:
            if (z["end_idx"] if z["end_idx"] is not None else n - 1) < first:
                continue
            zones.append({**z, "start": tm(z["start_idx"]), "end": tm(z["end_idx"]), "anchor": tm(z["anchor_idx"]),
                          "low": tm(z["low_idx"]), "entry": tm(z["entry_idx"])})
        out["zones"] = zones
        out["structure"] = {
            "trend": int(res["trend"][-1]),
            "unswept_highs": [{**p, "time": tm(p["idx"])} for p in res["unswept_highs"] if p["idx"] >= first],
            "unswept_lows": [{**p, "time": tm(p["idx"])} for p in res["unswept_lows"] if p["idx"] >= first],
            "breaks": [{"i": e["idx"], "dir": e["dir"], "t": tm(e["idx"])} for e in res["events"] if e["idx"] >= first],
        }
        bx = res["bx"]
        out["bx"] = {"times": [int(x) for x in epoch[first:]], "short": bx["short"][first:], "long": bx["long"][first:], "signal": bx["signal"][first:],
                     "turn_up": [int(i) for i in np.flatnonzero(bx["turn_up"][first:])], "turn_down": [int(i) for i in np.flatnonzero(bx["turn_down"][first:])]}
    elif strategy == "p2":
        out["profile"] = res.get("latest")
    else:
        times = [int(x) for x in epoch[first:]]
        out["status"] = res.get("status")
        trend = res.get("line_trend") or {}
        out["lines"] = [{"name": name, "values": [None if not np.isfinite(v) else float(v) for v in vals[first:]],
                         **({"up": [bool(x) for x in trend[name][first:]]} if name in trend else {})}
                        for name, vals in (res.get("lines") or {}).items()]
        pane = res.get("pane")
        if pane:
            out["pane"] = {**{k: v for k, v in pane.items() if k != "series"},
                           "series": [{"name": name, "values": [None if not np.isfinite(v) else float(v) for v in vals[first:]]}
                                      for name, vals in pane["series"].items()]}
        out["times"] = times
    return _clean(out)
