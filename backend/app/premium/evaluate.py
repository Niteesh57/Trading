"""Reproducible, expanding-window research of the existing default candidates.

Run from repository root:
python -m backend.app.premium.evaluate --symbol AAPL --interval 1d --output artifacts/premium/aapl.json
This writes evidence only. It does not change defaults, place orders, or approve a strategy.
"""
from __future__ import annotations

import argparse
from dataclasses import replace
import hashlib
import json
from pathlib import Path
from typing import Callable

import pandas as pd

from .data import OHLCV, frame_fingerprint, prepare_frame
from .registry import STRATEGIES, SUPPORTED, build_params
from .service import ENGINE_VERSION, _clean, _run, _validate, get_frame, methodology
from .stats import win_ratio_report


def closed_between(trades, start: int, end: int):
    """Keep only positions opened and fully closed inside this half-open window."""
    return [t for t in trades if start <= t["entry_idx"] <= t["exit_idx"] < end
            and t.get("status") != "open"
            and not any(x.get("reason") == "open_at_end" for x in t.get("exits", []))]


def metrics(trades, n_bars):
    return win_ratio_report(trades, n_bars)["overall"]


def select_candidate(candidates, minimum_trades):
    """A declared research screen, not a claim of statistically validated selection."""
    eligible = []
    for row in candidates:
        m = row["metrics"]
        ci = m.get("expectancy_ci95")
        if m.get("trades", 0) >= minimum_trades and ci and ci[0] > 0:
            eligible.append(row)
    # Ties are deterministic; never consult evaluation-period results here.
    eligible.sort(key=lambda row: (-row["metrics"]["expectancy_r"], row["strategy"]))
    return eligible[0]["strategy"] if eligible else None


def walk_forward(df: pd.DataFrame, symbol: str, interval: str, *, folds: int = 3,
                 minimum_trades: int = 30, runner: Callable = _run):
    if folds < 1 or folds > 10 or minimum_trades < 1:
        raise ValueError("Use 1-10 folds and a positive training trade threshold.")
    if len(df) < 200:
        raise ValueError("At least 200 completed bars are required for this research protocol.")
    n = len(df)
    first_test = n // 2
    boundaries = [first_test + (n - first_test) * i // folds for i in range(folds + 1)]
    params = {sid: build_params(sid, interval, None) for sid in STRATEGIES}
    results, evaluation_ledger = [], []
    for start, end in zip(boundaries[:-1], boundaries[1:]):
        train = df.iloc[:start].copy()
        candidates = []
        for sid, p in params.items():
            raw = runner(sid, train, interval, p)
            closed = closed_between(raw.get("trades", []), 0, start)
            candidates.append({"strategy": sid, "settings": p.to_dict(), "metrics": metrics(closed, start),
                               "reason": raw.get("disabled_reason"), "training_ledger": closed})
        selected = select_candidate(candidates, minimum_trades)
        fold = {"train_from": df.index[0].isoformat(), "train_to": df.index[start - 1].isoformat(),
                "test_from": df.index[start].isoformat(), "test_to": df.index[end - 1].isoformat(),
                "train_end_index": start, "test_end_index": end, "candidates": candidates,
                "selected": selected, "selection_status": "candidate_selected" if selected else "insufficient_evidence",
                "test_metrics": {"trades": 0}, "test_ledger": [], "cost_stress_metrics": {"trades": 0}}
        if selected:
            # Include the training prefix for indicator/position continuity. Never
            # score positions crossing the boundary or terminal marked-open ones.
            prefix = df.iloc[:end].copy()
            raw = runner(selected, prefix, interval, params[selected])
            ledger = closed_between(raw.get("trades", []), start, end)
            stressed_params = replace(params[selected], fee_pct=params[selected].fee_pct * 2,
                                      slippage_pct=params[selected].slippage_pct * 2)
            stressed = runner(selected, prefix, interval, stressed_params)
            stress_ledger = closed_between(stressed.get("trades", []), start, end)
            fold.update({"test_metrics": metrics(ledger, end), "test_ledger": ledger,
                         "cost_stress_metrics": metrics(stress_ledger, end), "cost_stress_ledger": stress_ledger,
                         "crossing_trades_excluded": sum(t["entry_idx"] < start <= t["exit_idx"] for t in raw.get("trades", [])),
                         "excluded_positions": [t for t in raw.get("trades", [])
                                                if t["exit_idx"] >= start and t not in ledger]})
            evaluation_ledger.extend(ledger)
        results.append(fold)
    source_hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest()
                     for p in sorted(Path(__file__).parent.glob("*.py"))}
    return _clean({
        "symbol": symbol.upper(), "interval": interval, "engine_version": ENGINE_VERSION,
        "created_at": pd.Timestamp.now(tz="UTC").isoformat(), "data_fingerprint": frame_fingerprint(df),
        "data_quality": df.attrs.get("data_quality", {}), "source_hashes": source_hashes,
        "protocol": {"training": "Expanding prefix; first half reserved for initial training.",
                     "candidates": "Only existing default P1/P2/P3 configurations; no parameter search.",
                     "selection": "Highest training expectancy among candidates meeting the declared sample and positive approximate CI screen.",
                     "minimum_training_trades": minimum_trades, "folds": folds,
                     "cost_stress": "Double fees and slippage on the selected candidate without reselection.",
                     "boundaries": "Exclude trades crossing each test boundary and positions still open at fold end."},
        "folds": results, "selected_test_metrics": metrics(evaluation_ledger, n), "methodology": methodology(),
        "limitations": [
            "A reproducible walk-forward research run, not a fresh prospective holdout or deployment approval.",
            "Legacy defaults were previously selected on historical data; this replay cannot erase that selection bias.",
            "The approximate trade-level confidence screen assumes independence and is not corrected for testing multiple candidates.",
            "Current adjusted Yahoo history is not a point-in-time, survivorship-free dataset.",
            "P3 shares P1's core logic; candidates are correlated. Per-trade R is not portfolio return.",
            "Crossing positions are purged; the ledger is a fold-level research comparison, not one continuous account simulation.",
        ],
    })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--symbol", required=True)
    parser.add_argument("--interval", choices=sorted(SUPPORTED), default="1d")
    parser.add_argument("--folds", type=int, default=3)
    parser.add_argument("--minimum-trades", type=int, default=30)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--input-csv", type=Path, help="Replay a saved snapshot instead of fetching current history.")
    args = parser.parse_args()
    if args.output.suffix.lower() != ".json":
        parser.error("The output path must end in .json; a separate .csv snapshot is saved beside it.")
    _validate("p1", args.symbol, args.interval)
    snapshot = args.output.with_suffix(".csv")
    if args.output.exists() or snapshot.exists():
        parser.error("Choose a new output path; existing evidence is never overwritten.")
    if args.input_csv:
        raw = pd.read_csv(args.input_csv, dtype={key: float for key in OHLCV}, float_precision="round_trip")
        raw.index = pd.DatetimeIndex(pd.to_datetime(raw.pop("Date"), utc=True))
        df = prepare_frame(raw, args.interval)
        df.attrs["data_quality"].update({"source": "Local research snapshot", "snapshot_path": str(args.input_csv.resolve()),
                                       "source_identity_verified": False})
        manifest_path = args.input_csv.with_suffix(".json")
        if manifest_path.exists():
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            if (manifest.get("symbol") != args.symbol.upper() or manifest.get("interval") != args.interval
                    or manifest.get("data_fingerprint") != frame_fingerprint(df)):
                parser.error("Snapshot does not match its manifest's symbol, interval or content fingerprint.")
            df.attrs["data_quality"] = {**manifest.get("data_quality", {}),
                                        "replayed_from": str(manifest_path.resolve())}
    else:
        df = get_frame(args.symbol, args.interval)
    report = walk_forward(df, args.symbol, args.interval, folds=args.folds, minimum_trades=args.minimum_trades)
    report["snapshot_file"] = snapshot.name
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with snapshot.open("x", encoding="utf-8", newline="") as handle:
        df.to_csv(handle, index_label="Date", float_format="%.17g")
    with args.output.open("x", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2, allow_nan=False)
        handle.write("\n")
    print(json.dumps({"output": str(args.output.resolve()), "snapshot": str(snapshot.resolve()),
                      "folds": len(report["folds"]), "selected_test_metrics": report["selected_test_metrics"]}))


if __name__ == "__main__":
    main()
