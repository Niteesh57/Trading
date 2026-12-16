"""Backtesting from chat. Runs the site's own JavaScript backtester (frontend/src/lib/strategies) through Node,
so the numbers match the strategy page exactly."""
import json
import os
import shutil
import subprocess
from pathlib import Path
from typing import Literal

from pydantic import Field

from . import live
from .base import Column, Series, Table, ToolError, ToolInput, ToolResult, now_iso, register, report

RUNNER = Path(__file__).with_name("backtest_runner.mjs")
CHUNK = 5            # stocks per Node run, so progress updates while a long job works
MAX_ROWS = 50
_STRATEGIES: list[dict] | None = None


def _lib_dir() -> Path:
    configured = os.getenv("BACKTEST_LIB_DIR")
    return Path(configured) if configured else Path(__file__).resolve().parents[4] / "frontend" / "src" / "lib"


def _call(request: dict, timeout: int = 120) -> dict:
    node = os.getenv("NODE_BIN") or shutil.which("node")
    lib = _lib_dir()
    if not node:
        raise ToolError("Backtesting needs Node.js on the server, and it was not found.", 503)
    if not (lib / "strategies" / "index.js").exists():
        raise ToolError("The strategy library was not found next to the backend. Set BACKTEST_LIB_DIR to frontend/src/lib.", 503)
    try:
        done = subprocess.run([node, str(RUNNER)], input=json.dumps(request), capture_output=True, text=True, timeout=timeout,
                              env={**os.environ, "BACKTEST_LIB_DIR": str(lib)})
        answer = json.loads(done.stdout or "{}")
    except subprocess.TimeoutExpired:
        raise ToolError("The backtest took too long. Try fewer stocks or one strategy.", 504) from None
    except ValueError:
        raise ToolError("The backtester returned an unreadable answer.", 502) from None
    if answer.get("error"):
        raise ToolError(f"The backtester failed: {answer['error']}", 502)
    return answer


def strategy_catalog() -> list[dict]:
    global _STRATEGIES
    if _STRATEGIES is None:
        _STRATEGIES = _call({"action": "list"})["strategies"]
    return _STRATEGIES


def _pct(value):
    return None if value is None else round(value, 2)


# ------------------------------------------------------------------ list_strategies
class NoInput(ToolInput):
    pass


@register("list_strategies", "Available strategies",
          "The built-in strategies that backtest_strategy can run, with ids, categories and descriptions.", NoInput)
def list_strategies(p: NoInput) -> ToolResult:
    items = strategy_catalog()
    return ToolResult(
        tool="list_strategies", title="Strategy library", inputs={}, rows=items,
        columns=[Column(key="id", label="Id"), Column(key="name", label="Strategy"), Column(key="category", label="Category"),
                 Column(key="description", label="How it works")],
        facts=[f"{len(items)} built-in strategies."], source="Site strategy library", as_of=now_iso())


# ---------------------------------------------------------------- backtest_strategy
class BacktestInput(ToolInput):
    strategy: str = Field(default="all", max_length=60)
    symbols: list[live.Symbol] = Field(min_length=1, max_length=25)
    period: Literal["1y", "2y", "5y"] = "2y"


@register("backtest_strategy", "Backtest strategies on stocks",
          "Backtest one strategy (by id) or all strategies on 1 to 25 stocks over 1, 2 or 5 years of daily bars, using the same engine "
          "as the strategy page (long-only, next-bar-open fills, fees and slippage). Use 'all' to find which strategy works best for a "
          "stock, or give a strategy id to see how it does across stocks. Call list_strategies first if unsure of an id. "
          "Takes a few seconds per stock; progress is shown.",
          BacktestInput)
def backtest_strategy(p: BacktestInput) -> ToolResult:
    catalog = {s["id"]: s for s in strategy_catalog()}
    if p.strategy != "all" and p.strategy not in catalog:
        raise ToolError(f"Unknown strategy '{p.strategy}'. Valid ids: {', '.join(catalog)}.")
    wanted = "all" if p.strategy == "all" else [p.strategy]
    history = live._history()
    symbols = list(dict.fromkeys(p.symbols))
    results, skipped = [], []
    report(0, len(symbols), "Loading price history")
    for start in range(0, len(symbols), CHUNK):
        items = []
        for symbol in symbols[start:start + CHUNK]:
            try:
                candles = history(symbol, period=p.period, interval="1d", adjusted=True).get("candles", [])
            except Exception:
                candles = []
            if len(candles) >= 60:
                items.append({"symbol": symbol, "candles": candles})
            else:
                skipped.append(symbol)
        if items:
            results += _call({"action": "run", "strategies": wanted, "items": items})["results"]
        report(min(start + CHUNK, len(symbols)), len(symbols), f"Backtested {min(start + CHUNK, len(symbols))} of {len(symbols)} stocks")

    good = [r for r in results if r.get("stats")]
    if not good:
        raise ToolError("No backtest could run: " + ("no price history for " + ", ".join(skipped) if skipped else "the strategies returned no results") + ".", 422)
    rows_all = []
    for r in good:
        s = r["stats"]
        net, hold = s.get("netProfitPct"), s.get("buyHoldPct")
        rows_all.append({"symbol": r["symbol"], "strategy": r["name"], "trades": s["trades"], "win_rate": _pct(s.get("winRate")),
                         "net_pct": _pct(net), "buy_hold_pct": _pct(hold), "vs_hold_pct": _pct(net - hold) if net is not None and hold is not None else None,
                         "max_dd_pct": _pct(s.get("maxDrawdownPct")), "profit_factor": _pct(s.get("profitFactor")), "_r": r})
    rows_all.sort(key=lambda r: (r["net_pct"] is None, -(r["net_pct"] or 0)))
    best = rows_all[0]
    rows = [{k: v for k, v in r.items() if k != "_r"} for r in rows_all[:MAX_ROWS]]

    tables = []
    if len(symbols) > 1 and len({r["strategy"] for r in rows_all}) > 1:
        by = {}
        for r in rows_all:
            by.setdefault(r["strategy"], []).append(r)
        summary = []
        for name, group in by.items():
            nets = [g["net_pct"] for g in group if g["net_pct"] is not None]
            wins = [g["win_rate"] for g in group if g["win_rate"] is not None]
            summary.append({"strategy": name, "stocks": len(group), "avg_net_pct": round(sum(nets) / len(nets), 2) if nets else None,
                            "profitable": sum(1 for n in nets if n > 0), "beat_hold": sum(1 for g in group if (g["vs_hold_pct"] or 0) > 0),
                            "avg_win_rate": round(sum(wins) / len(wins), 1) if wins else None})
        summary.sort(key=lambda r: (r["avg_net_pct"] is None, -(r["avg_net_pct"] or 0)))
        tables.append(Table(title="Strategies compared across these stocks", rows=summary, columns=[
            Column(key="strategy", label="Strategy"), Column(key="stocks", label="Stocks"), Column(key="avg_net_pct", label="Avg net return", unit="%"),
            Column(key="profitable", label="Profitable on"), Column(key="beat_hold", label="Beat buy & hold on"), Column(key="avg_win_rate", label="Avg win rate", unit="%")]))
    trades = best["_r"].get("trades") or []
    if trades:
        tables.append(Table(title=f"Latest trades: {best['symbol']} · {best['strategy']}", rows=[
            {"entry": live._day(t["entryTime"]), "exit": live._day(t["exitTime"]), "entry_price": round(t["entryPrice"], 2), "exit_price": round(t["exitPrice"], 2),
             "return_pct": round(t["pnlPct"], 2), "reason": t.get("exitReason", "")} for t in reversed(trades)],
            columns=[Column(key="entry", label="Entered"), Column(key="exit", label="Exited"), Column(key="entry_price", label="Entry price", unit="USD"),
                     Column(key="exit_price", label="Exit price", unit="USD"), Column(key="return_pct", label="Return", unit="%"), Column(key="reason", label="Exit reason")]))
    series = [Series(name=f"{r['symbol']} · {r['strategy']}", points=[{"date": live._day(t), "value": round(v)} for t, v in r["_r"]["equity"]])
              for r in rows_all[:3] if r["_r"].get("equity")]

    profitable = sum(1 for r in rows_all if (r["net_pct"] or 0) > 0)
    beat = sum(1 for r in rows_all if (r["vs_hold_pct"] or 0) > 0)
    facts = [f"Best: {best['strategy']} on {best['symbol']}, net {best['net_pct']:+.2f}% over {p.period} "
             f"(buy and hold {best['buy_hold_pct']:+.2f}%, {best['trades']} trades, win rate {best['win_rate'] if best['win_rate'] is not None else 'n/a'}%).",
             f"{profitable} of {len(rows_all)} runs were profitable; {beat} beat buy and hold."]
    notes = ["Same engine as the strategy page: long-only, fills at the next bar's open, with the strategy's default fee and slippage. Past results do not predict future results."]
    thin = sum(1 for r in rows_all if r["trades"] < 10)
    if thin:
        notes.append(f"{thin} runs had fewer than 10 trades, which is too few to trust.")
    if skipped:
        notes.append(f"No usable history for: {', '.join(skipped)}.")
    if len(rows_all) > MAX_ROWS:
        notes.append(f"Showing the best {MAX_ROWS} of {len(rows_all)} runs.")
    return ToolResult(
        tool="backtest_strategy", title="Backtest results", inputs=p.model_dump(), rows=rows, series=series, tables=tables, facts=facts, notes=notes,
        columns=[Column(key="symbol", label="Symbol"), Column(key="strategy", label="Strategy"), Column(key="trades", label="Trades"),
                 Column(key="win_rate", label="Win rate", unit="%"), Column(key="net_pct", label="Net return", unit="%"),
                 Column(key="buy_hold_pct", label="Buy & hold", unit="%"), Column(key="vs_hold_pct", label="Vs hold", unit="%"),
                 Column(key="max_dd_pct", label="Max drawdown", unit="%"), Column(key="profit_factor", label="Profit factor")],
        source="Yahoo Finance adjusted daily bars; site backtest engine", as_of=now_iso())
