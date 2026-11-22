"""Deterministic OHLCV validation and conservative US completed-bar selection.

This is not an exchange calendar: early-close sessions are deliberately withheld
until the regular scheduled close, and holiday weeks until Friday's close.
"""
from __future__ import annotations

import hashlib

import numpy as np
import pandas as pd

OHLCV = ["Open", "High", "Low", "Close", "Volume"]
EXCHANGE_TZ = "America/New_York"
COMPLETION_POLICY = (
    "US regular-session bars only; 1h/4h buckets close no later than 16:00 Eastern, "
    "daily bars at 16:00, weekly bars Friday at 16:00, with a 15-minute publication buffer. "
    "Early-close sessions and holiday weeks are conservatively delayed; no exchange calendar is applied."
)


def completed_mask(index: pd.DatetimeIndex, interval: str, now=None) -> np.ndarray:
    if interval not in ("1h", "4h", "1d", "1wk"):
        raise ValueError("Unsupported premium bar interval.")
    local = index.tz_localize(EXCHANGE_TZ) if index.tz is None else index.tz_convert(EXCHANGE_TZ)
    now = pd.Timestamp.now(tz="UTC") if now is None else pd.Timestamp(now)
    if now.tzinfo is None:
        raise ValueError("The analysis clock must include a timezone.")
    # Local wall-clock arithmetic keeps 09:30/16:00 stable through DST changes.
    wall = local.tz_localize(None)
    day = wall.normalize()
    close = day + pd.Timedelta(hours=16)
    regular = np.asarray(wall.weekday < 5)
    if interval in ("1h", "4h"):
        regular &= np.asarray((wall >= day + pd.Timedelta(hours=9, minutes=30)) & (wall < close))
        end = wall + pd.Timedelta(hours=1 if interval == "1h" else 4)
        end = pd.DatetimeIndex(np.minimum(end.values, close.values))
    elif interval == "1wk":
        end = day + pd.to_timedelta(4 - wall.weekday, unit="D") + pd.Timedelta(hours=16)
    else:
        end = close
    available = end.tz_localize(EXCHANGE_TZ).tz_convert("UTC") + pd.Timedelta(minutes=15)
    return regular & np.asarray(available <= now.tz_convert("UTC"))


def prepare_frame(raw: pd.DataFrame, interval: str, now=None) -> pd.DataFrame:
    """Fail on corrupt prices instead of silently joining price gaps into new signals."""
    if raw.empty:
        raise ValueError("The price source returned no bars.")
    if not isinstance(raw.index, pd.DatetimeIndex) or raw.index.hasnans:
        raise ValueError("Price data needs valid timestamped bars.")
    if any(k not in raw.columns for k in OHLCV):
        raise ValueError("Price data is missing required OHLCV columns.")
    df = raw[OHLCV].copy()
    input_bars = len(df)
    duplicates = int(df.index.duplicated(keep="last").sum())
    df = df[~df.index.duplicated(keep="last")].sort_index()
    if df.index.tz is None:
        df.index = df.index.tz_localize(EXCHANGE_TZ)
    else:
        df.index = df.index.tz_convert(EXCHANGE_TZ)
    for col in OHLCV:
        df[col] = pd.to_numeric(df[col], errors="coerce").astype(float)
    prices = df[OHLCV[:4]]
    valid = np.isfinite(prices).all(axis=1) & (prices > 0).all(axis=1)
    ceiling = prices.max(axis=1)
    floor = prices.min(axis=1)
    # Dividend/split adjustment can differ by a few IEEE-754 units between
    # Close and an identical High/Low. Normalize only machine roundoff, never
    # a real price discrepancy or a missing bar.
    tolerance = ceiling.abs() * np.finfo(float).eps * 8
    valid &= (ceiling - df.High <= tolerance) & (df.Low - floor <= tolerance)
    invalid = int((~valid).sum())
    if invalid:
        raise ValueError(f"Price source contains {invalid} invalid OHLC bar(s); analysis withheld.")
    rounded = int(((df.High < ceiling) | (df.Low > floor)).sum())
    df["High"], df["Low"] = ceiling, floor
    bad_volume = ~np.isfinite(df.Volume) | (df.Volume < 0)
    missing_volume = int(bad_volume.sum())
    # Missing volume never becomes invented trading activity. Volume engines
    # apply their own trailing eligibility rule; P1 can still use valid prices.
    df.loc[bad_volume, "Volume"] = 0.0
    mask = completed_mask(df.index, interval, now)
    excluded = int((~mask).sum())
    df = df.loc[mask].copy()
    warnings = []
    if duplicates:
        warnings.append(f"{duplicates} duplicate timestamp(s) resolved using the last source value.")
    if rounded:
        warnings.append(f"Machine-precision adjustment roundoff normalized in {rounded} OHLC bar(s).")
    if missing_volume:
        warnings.append(f"{missing_volume} invalid or missing volume value(s) treated as unavailable (zero).")
    if excluded:
        warnings.append(f"{excluded} unfinished or out-of-session bar(s) excluded.")
    if df.empty:
        raise ValueError("No completed regular-session bars are available yet.")
    fetched_at = pd.Timestamp.now(tz="UTC") if now is None else pd.Timestamp(now).tz_convert("UTC")
    df.attrs["data_quality"] = {
        "source": "Yahoo Finance via yfinance", "adjusted": True,
        "fetched_at": fetched_at.isoformat(), "last_completed_bar": df.index[-1].isoformat(),
        "input_bars": input_bars, "analyzed_bars": len(df), "invalid_bars": invalid,
        "duplicate_bars": duplicates, "missing_volume_bars": missing_volume,
        "roundoff_adjusted_bars": rounded,
        "excluded_incomplete_bars": excluded, "bar_completion_policy": COMPLETION_POLICY,
        "warnings": warnings,
    }
    return df


def aggregate_four_hour(hourly: pd.DataFrame, now=None) -> pd.DataFrame:
    """Aggregate completed source bars, then exclude the still-forming 4h bucket."""
    wall = hourly.copy()
    wall.index = wall.index.tz_convert(EXCHANGE_TZ).tz_localize(None)
    buckets = wall.resample("4h", origin="start_day", offset="9h30min")
    aggregated = buckets.agg(
        {"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"}
    ).dropna(subset=["Open", "Close"])
    counts = buckets["Close"].count().reindex(aggregated.index).to_numpy()
    expected = np.where(aggregated.index.hour == 9, 4, 3)
    aggregated.index = aggregated.index.tz_localize(EXCHANGE_TZ)
    complete = completed_mask(aggregated.index, "4h", now)
    if np.any(complete & (counts != expected)):
        raise ValueError("A completed 4h bucket is missing source hourly bars; analysis withheld.")
    df = prepare_frame(aggregated, "4h", now)
    source = hourly.attrs.get("data_quality", {})
    quality = df.attrs["data_quality"]
    quality["source_interval"] = "1h"
    quality["source_bars"] = len(hourly)
    quality["warnings"] = list(source.get("warnings", [])) + quality["warnings"]
    quality["warnings"].append("4h bars are session-anchored hourly aggregates; the final regular-session bucket is 2.5 hours.")
    return df


def frame_fingerprint(df: pd.DataFrame) -> str:
    """A revision of any candle, even at the same last timestamp, invalidates results."""
    values = pd.util.hash_pandas_object(df[OHLCV], index=True).to_numpy(dtype="uint64")
    return hashlib.sha256(values.tobytes()).hexdigest()
