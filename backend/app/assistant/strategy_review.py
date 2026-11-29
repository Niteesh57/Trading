"""Compare completed backtests on matching candles and simulation assumptions."""
from datetime import datetime, timezone


def assessment(s):
    if s["trades"] < 3:
        return "This window produced too few trades to judge how consistently the strategy worked."
    if s["net"] <= 0:
        return "The strategy did not produce a positive net return in this window."
    if s["net"] <= s["hold"]:
        return "It produced a positive simulated return, but holding the same asset matched or exceeded it."
    return "It beat holding the asset in this window. Its maximum drawdown shows the loss from peak equity that came with that result."


def compare(actions, results, *, spoken=False):
    tests = [(a, r) for a, r in zip(actions, results) if a.get("kind") == "strategy" and a.get("mode") == "backtest"]
    if len(tests) < 2:
        return "", None
    samples = [(a, r["sample"]) for a, r in tests if r.get("ok") and r.get("sample")]
    if len(samples) < 2:
        return "There are too few comparable backtest results to single out a strategy on this chart.", None
    identity = ("symbol", "source_symbol", "interval", "period", "start", "end", "bars", "hold", "fee", "slippage", "position_pct", "capital", "adjusted")
    if len({tuple(s[k] for k in identity) for _, s in samples}) != 1:
        return "These backtests used different samples or settings. They cannot establish which strategy held up better on the same chart.", None
    sample = samples[0][1]
    first, last = [datetime.fromtimestamp(sample[k], timezone.utc).date() for k in ("start", "end")]
    asset = sample['symbol']
    if sample['source_symbol'] != asset:
        asset += f" (using {sample['source_symbol']} as a proxy)"
    lines = [f"On {asset}, I compared {len(samples)} strategies using {sample['bars']} {sample['interval']} bars from {first} to {last}. "
             f"Holding the same asset returned {sample['hold']:.2f}%."]
    if any(s.get("stale") for _, s in samples):
        lines[0] += " The feed supplied cached history."
    names = {a["id"]: s["name"] for a, s in samples}

    def name(a):
        return names[a["id"]]
    for a, s in samples:
        lines.append(f"{name(a)} returned {s['net']:+.2f}%, with a {s['drawdown']:.2f}% maximum drawdown across {s['trades']} trades.")
    eligible = [(a, s) for a, s in samples if s["trades"] >= 3]
    winner = None
    if len(eligible) < 2:
        verdict = "Fewer than two strategies produced three trades each. There is too little activity to identify a candidate from this window."
    else:
        ranked = sorted(eligible, key=lambda pair: (-pair[1]["net"], pair[1]["drawdown"]))
        a, s = ranked[0]
        lowest, low_sample = min(eligible, key=lambda pair: pair[1]["drawdown"])
        if s["net"] <= 0:
            verdict = "None of the strategies with at least three trades had a positive simulated return."
        elif (s["net"], s["drawdown"]) == (ranked[1][1]["net"], ranked[1][1]["drawdown"]):
            verdict = "The leading results tied on return and drawdown, so this window does not distinguish a single candidate."
        else:
            winner = {**a, "mode": "apply", "symbol": s["symbol"], "period": s["period"], "interval": s["interval"]}
            verdict = f"{name(a)} is a candidate to study on this chart because it had the highest simulated return among strategies with at least three trades. "
            if s["drawdown"] > low_sample["drawdown"]:
                verdict += f"{name(lowest)} had a smaller peak-to-trough loss."
            else:
                verdict += "It also had the smallest peak-to-trough loss in that comparison."
            if s["net"] <= s["hold"]:
                verdict += " Holding the asset matched or beat its return."
    if spoken:
        if winner:
            measured = (f"I’d look more closely at {name(a)} on {asset}. It had the highest simulated return among the strategies "
                        f"with at least three trades, gaining {s['net']:.2f}% with a {s['drawdown']:.2f}% peak-to-trough loss.")
            if s["net"] <= s["hold"]:
                measured += " Holding the asset matched or exceeded that return."
            elif s["drawdown"] > low_sample["drawdown"]:
                measured += f"{name(lowest)} had a smaller drawdown."
        else:
            measured = f"I compared the historical results on {asset}. " + verdict
        return measured + " This covers one historical window.", winner
    return "\n\n".join([lines[0], " ".join(lines[1:]), verdict + " These results cover one historical window."]), winner
