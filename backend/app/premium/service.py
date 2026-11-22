"""Premium analysis service: fetch candles, run a strategy, serialise for the API. US symbols and indices only."""
from __future__ import annotations

import hashlib
import json
import logging
import math
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
import yfinance as yf

from ..services.yfinance_service import to_yf_symbol
from .data import aggregate_four_hour, frame_fingerprint, prepare_frame
from .p1 import run_p1
from .p2 import run_p2
from .p3 import run_p3
from .registry import STRATEGIES, SUPPORTED, UNSUPPORTED_REASON, build_params
from .stats import win_ratio_report

logger = logging.getLogger(__name__)

HISTORY_YEARS = 21
FRAME_TTL = 300
RESULT_TTL = 300
ENGINE_VERSION = "premium-2026-11-22.1"
PERIOD_DAYS = {"1mo": 31, "3mo": 92, "6mo": 183, "1y": 366, "2y": 731, "5y": 1827, "max": None}

_frames: Dict[str, Any] = {}
_results: Dict[str, Any] = {}
_lock = threading.Lock()
_gate = threading.BoundedSemaphore(3)  # at most 3 analyses at once; the engine is CPU heavy


class Busy(Exception):
    pass


class DataError(Exception):
    pass


class SourceUnavailable(DataError):
    pass


def _fetch(symbol: str, interval: str) -> pd.DataFrame:
    sym = to_yf_symbol(symbol)
    t = yf.Ticker(sym)
    try:
        intraday = interval in ("1h", "4h")
        source_interval = "1h" if intraday else interval
        raw = t.history(period="2y" if intraday else "max", interval=source_interval,
                        auto_adjust=True, prepost=False, timeout=15)
        if raw.empty:
            raise DataError(f"No price data for {symbol}.")
        # The completion clock is specific to US stocks/indices. Never silently
        # apply it to a different exchange or a 24-hour instrument.
        meta = t.get_history_metadata()
        if meta.get("exchangeTimezoneName") not in ("America/New_York", "US/Eastern"):
            raise DataError("Premium analysis requires a verified US Eastern exchange session.")
        if meta.get("instrumentType") not in ("EQUITY", "ETF", "INDEX"):
            raise DataError("Premium analysis supports US equities, ETFs and indices only.")
        if not intraday:
            cutoff = pd.Timestamp.now(tz=raw.index.tz) - pd.DateOffset(years=HISTORY_YEARS)
            raw = raw[raw.index >= cutoff]
        df = prepare_frame(raw, source_interval)
        if interval == "4h":
            df = aggregate_four_hour(df)
        df.attrs["data_quality"]["data_fingerprint"] = frame_fingerprint(df)
        return df
    except DataError:
        raise
    except Exception as exc:
        logger.warning("[premium] price data unavailable for %s (%s)", symbol, type(exc).__name__)
        if isinstance(exc, ValueError):
            raise DataError(str(exc)) from exc
        raise SourceUnavailable("Price data is temporarily unavailable. Retry the analysis shortly.") from exc


def get_frame(symbol: str, interval: str) -> pd.DataFrame:
    key = f"{symbol.upper()}|{interval}"
    now = time.time()
    with _lock:
        hit = _frames.get(key)
        if hit and now - hit[0] < FRAME_TTL:
            return hit[1].copy(deep=True)
    df = _fetch(symbol, interval)
    with _lock:
        _frames[key] = (now, df)
        if len(_frames) > 60:
            for k in sorted(_frames, key=lambda k: _frames[k][0])[:20]:
                _frames.pop(k, None)
    return df.copy(deep=True)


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


def _run(strategy: str, df: pd.DataFrame, interval: str, params) -> Dict[str, Any]:
    if strategy == "p1":
        return run_p1(df, interval, params)
    if strategy == "p2":
        return run_p2(df, interval, params)
    return run_p3(df, interval, params)


def _validate(strategy: str, symbol: str, interval: str) -> None:
    if strategy not in STRATEGIES:
        raise ValueError(f"Unknown strategy '{strategy}'.")
    if not symbol or len(symbol) > 15 or not all(ch.isalnum() or ch in "^.-=" for ch in symbol):
        raise ValueError("Invalid symbol.")
    if interval not in SUPPORTED:
        raise ValueError(UNSUPPORTED_REASON.get(interval, f"Interval '{interval}' is not supported by premium strategies."))


def _key(strategy, symbol, interval, params, df) -> str:
    raw = json.dumps([ENGINE_VERSION, strategy, symbol.upper(), interval, params.to_dict(), frame_fingerprint(df)], sort_keys=True, default=str)
    return hashlib.sha1(raw.encode()).hexdigest()


def run_cached(strategy: str, symbol: str, interval: str, settings: Optional[Dict[str, Any]]):
    """Returns (df, params, raw engine result). Raises ValueError for bad input, DataError, Busy."""
    _validate(strategy, symbol, interval)
    params = build_params(strategy, interval, settings)
    df = get_frame(symbol, interval)
    minimum = max(params.bx_short_l1, params.bx_short_l2, params.bx_long_l1) + max(params.bx_short_l3, params.bx_long_l2) + 30
    if strategy == "p2":
        minimum = max(minimum, params.bars_back + 2)
    if len(df) < minimum:
        raise DataError(f"Only {len(df)} completed bars; these settings need at least {minimum} for indicator warm-up.")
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


def methodology() -> Dict[str, Any]:
    return {
        "engine_version": ENGINE_VERSION, "validation_status": "exploratory",
        "execution": "Historical OHLC simulation on completed adjusted candles; one position per strategy and symbol. Close signals execute at a later open.",
        "split": "Descriptive chronological split; not an untouched out-of-sample test.",
        "volume_profile": "Estimated by distributing candle volume across its high-low range; not exchange volume-at-price or the proprietary course script.",
        "costs": "Configured fees and slippage; short borrow, locate availability, spread variation and market impact are not modeled.",
        "drawdown": "Equity at closed trades and the terminal mark, not a complete intratrade mark-to-market drawdown.",
        "readiness": "Research use. No strategy is approved for live execution by this report.",
    }


def _diagnostics(df, res) -> Dict[str, Any]:
    trades = res.get("trades", [])
    open_count = sum(t.get("status") == "open" or any(x.get("reason") == "open_at_end" for x in t.get("exits", [])) for t in trades)
    warnings = list(df.attrs.get("data_quality", {}).get("warnings", []))
    if not trades and not res.get("disabled_reason"):
        warnings.append("No setup passed every enabled rule in this history; this is not a data-fetch failure.")
    if res.get("disabled_reason"):
        warnings.append(res["disabled_reason"])
    if res.get("latest_volume_ok") is False:
        warnings.append("The latest rolling volume window is unusable; historical trades remain visible but the current profile is withheld.")
    if len(trades) - open_count < 30:
        warnings.append("Fewer than 30 closed trades; per-symbol estimates have limited evidence.")
    return {"closed_trades": len(trades) - open_count, "open_trades": open_count,
            "overlapping_trades_dropped": res.get("overlapping_trades_dropped", 0), "warnings": warnings}


def win_ratio(strategy: str, symbol: str, interval: str, settings: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    df, params, res = run_cached(strategy, symbol, interval, settings)
    if res.get("disabled_reason"):
        return _clean({"strategy": strategy, "symbol": symbol.upper(), "interval": interval, "available": False,
                       "reason": res["disabled_reason"], "methodology": methodology(),
                       "data_quality": df.attrs.get("data_quality", {}), "diagnostics": _diagnostics(df, res)})
    times = _dates(df.index)
    report = win_ratio_report(res["trades"], len(df), times, 0.7, res["stats"]["buy_hold_pct"] if res.get("stats") else None)
    out = {"strategy": strategy, "name": STRATEGIES[strategy]["name"], "symbol": symbol.upper(), "interval": interval, "available": True,
           "settings": params.to_dict(), "report": report, "account": res.get("stats"),
           "methodology": methodology(), "data_quality": df.attrs.get("data_quality", {}), "diagnostics": _diagnostics(df, res)}
    if res.get("confluence"):
        out["confluence"] = res["confluence"]
    return _clean(out)


def compare(symbol: str, interval: str, strategies: Optional[List[str]] = None) -> Dict[str, Any]:
    """Headline numbers for each strategy at its default settings, so a user can pick the better fit for this symbol."""
    rows = []
    chosen = list(STRATEGIES) if strategies is None else strategies
    if not chosen or len(chosen) > len(STRATEGIES) or len(set(chosen)) != len(chosen):
        raise ValueError("Choose one to three distinct strategies.")
    for sid in chosen:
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
    return _clean({"symbol": symbol.upper(), "interval": interval, "rows": rows, "methodology": methodology()})


def analyze(strategy: str, symbol: str, interval: str, period: str = "1y", settings: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Everything the premium chart draws: zones, trades, structure, indicator series and the volume profile."""
    if period not in PERIOD_DAYS:
        raise ValueError("Unsupported visible period.")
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
        "methodology": methodology(), "data_quality": df.attrs.get("data_quality", {}), "diagnostics": _diagnostics(df, res),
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
                       "decision": tm(t.get("decision_idx")),
                       "exits": [{**x, **tm(x["idx"])} for x in t["exits"]], "info": t.get("info")})
    out["trades"] = trades
    if strategy in ("p1", "p3"):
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
        if res.get("confluence"):
            out["confluence"] = res["confluence"]
    else:
        out["profile"] = res.get("latest")
    return _clean(out)
