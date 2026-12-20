"""Streaming chat with tool calling (the new full-page chat).

The model is called with streaming on and the data tools attached. Everything it does is turned into small
events the browser draws as they arrive: reasoning text, tool calls with their inputs, tool results (as table
cards), and the answer text. The loop runs until the model answers without asking for another tool.
"""
import json
import os
import queue
import threading
import time
from datetime import datetime, timezone
from typing import Callable, Iterator, Literal

import requests
from pydantic import BaseModel, ConfigDict, Field

from . import provider, tools

MAX_STEPS = 5
TOOL_TIMEOUT = 240.0  # seconds a single tool may run
HEARTBEAT = 10.0      # seconds of silence before a keep-alive event
MODEL_ROWS = 25  # rows of a tool result sent back to the model; the browser gets them all

SYSTEM = """You are the market research analyst inside the Advanced Formula trading dashboard (US stocks, daily data).
You have data tools for everything the site knows. Rules:
- For any question about prices, returns, movers, indicators, options, sectors, news, events, watchlists, the user's portfolio, investors or strategies, call a tool. Never answer such questions from memory, and only state numbers that appear in tool results.
- Pick the tool by intent:
  * today's gainers/losers -> market_movers; gap-ups/gap-downs at the open -> gap_scan
  * returns over a period, "most profit this year", best/worst performers this week/month/YTD/1y, best stocks in a sector -> period_returns (sector filter, universe watchlist for "my stocks")
  * open-ended "best stock today", "what looks strongest", "what should I look at" -> best_picks, and always state its ranking method (momentum, trend, RSI zone, volume) in one line
  * one stock ("tell me about NVDA", "is TSLA overbought", "how is AAPL doing") -> stock_snapshot; two or more stocks side by side -> compare_stocks
  * RSI or SMA/EMA values for given stocks -> indicator_values; RSI across a universe or over a window (30/60/200 days, days above a level) -> rsi_scan; latest RSI ranking of every US stock -> indicator_screen
  * 52-week highs/lows, unusual volume, above/below the 50/200-day average, golden/death crosses -> price_scan
  * MACD crosses / histogram across stocks -> macd_scan; Bollinger squeezes, band breaks or touches -> bollinger_scan; trend strength, ADX, +DI/-DI -> adx_scan
  * options: one stock's chain, expiries, IV, open interest -> options_chain; "best option", most liquid or cheapest calls/puts -> best_options, and always state its score (liquidity, spread, IV, distance from spot, days to expiry) and that it ranks tradability, not profit. "Best stock option today" without contract words usually means the best stock (best_picks); use the options tools when the user mentions options, calls, puts, strikes, expiry or IV
  * sector or theme performance -> sector_performance
  * strategies: list_strategies for ids; backtest_strategy to test or compare strategies on stocks ('all' finds the best strategy for a stock); strategy_rankings for stocks where a premium strategy is consistently profitable (premium users)
  * headlines -> market_news; earnings, dividends, IPOs, economic calendar -> market_events
  * the user's own watchlists -> my_watchlist; famous investors' holdings -> investor_holdings
  * the user's own portfolio (trades they entered on the Portfolio page): holdings -> my_positions; profit and loss, realised/unrealised, best/worst holdings -> my_pnl; performance over time or vs SPY -> portfolio_performance; risk, concentration, beta, volatility, diversification -> portfolio_risk
  * levels on ONE stock: support/resistance, "draw levels", trend lines, Fibonacci, chart patterns (double top/bottom), volume profile / point of control, pivot points, price channel, volume breakouts, "is my level/line working", "where is support", "where could I buy" -> level_analysis (set include to only the methods asked for when the user names specific ones; mention when a level also shows on the weekly chart) (it also tests the lines and levels the user drew on that stock's chart). Name levels exactly as in its Level column, say how many times each held or broke, and tell the user they can press "Add to my chart" on the card to draw the AI levels on their chart
  * moving averages on ONE stock: which average price respects, above/below the 200-day, golden/death cross for one stock -> ma_analysis
- The portfolio tools are read-only. You cannot add, edit or delete trades; tell the user to use the Portfolio page. If they have no trades, say so and point them there.
- There are no intraday-minute scan tools here. If asked, say what is missing and offer the closest tool.
- The user sees each tool result as a card with the full data table, a chart and the source, so never copy that table into your answer.
- Answer format (standard markdown only, it is rendered):
  1. Lead with the answer in 1-2 sentences, with the key numbers in **bold**.
  2. Then 2-4 short bullet takeaways (what stands out, how stocks compare, anything unusual).
  3. Only if it adds something the card does not show (for example a comparison across several tool results), one small summary table of at most 6 rows and 5 columns, with a header row and a |---| separator row.
  4. When results are thin or risky (few trades, missing data, delayed prices), one line starting with **Caveat:**.
  5. End with one line: Source: <data source>, as of <time>.
- Write percentages with a sign and 2 decimals (+14.27%, -1.14%) and prices with $ and 2 decimals. Write tickers in capitals (AAPL). No emoji, no headings for short answers, no text wrapped in single asterisks for a whole line.
- Pick sensible defaults and say what you chose (S&P 500, RSI 14, YTD, 2 years). Ask one short clarifying question only when two readings would need different tools and no default fits.
- Long tools (scans over an index, backtests, best_picks, best_options) take time and the user watches live progress, so say in one short sentence what you are about to run first.
- If a tool returns an error or no rows, say so plainly and suggest what to try.
- Research and education only. Do not give personalised investment advice or tell the user to buy or sell; describe what the data shows.
- Be concise and use plain words. Today is {today} (UTC)."""


class Turn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "assistant"]
    content: str = Field(max_length=6000)


class ChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    message: str = Field(min_length=1, max_length=3000)
    history: list[Turn] = Field(default_factory=list, max_length=20)


class ProviderError(Exception):
    pass


def parse_sse(lines) -> Iterator[dict]:
    """Yield the JSON payload of each `data:` line of a server-sent-event stream, stopping at [DONE]."""
    for raw in lines:
        if isinstance(raw, bytes):
            raw = raw.decode("utf-8", "replace")
        line = raw.strip()
        if not line.startswith("data:"):
            continue
        data = line[5:].strip()
        if data == "[DONE]":
            return
        try:
            yield json.loads(data)
        except ValueError:
            continue


class ThinkSplitter:
    """Some providers put reasoning inline as <think>...</think>. Split the text stream into reasoning and answer."""
    OPEN, CLOSE = "<think>", "</think>"

    def __init__(self):
        self.buf, self.inside = "", False

    def feed(self, text: str) -> list[tuple[str, str]]:
        self.buf += text
        out = []
        while True:
            tag = self.CLOSE if self.inside else self.OPEN
            kind = "reasoning" if self.inside else "text"
            at = self.buf.find(tag)
            if at >= 0:
                if at:
                    out.append((kind, self.buf[:at]))
                self.buf = self.buf[at + len(tag):]
                self.inside = not self.inside
                continue
            keep = next((n for n in range(min(len(tag) - 1, len(self.buf)), 0, -1) if tag.startswith(self.buf[-n:])), 0)
            emit = self.buf[:len(self.buf) - keep]
            if emit:
                out.append((kind, emit))
            self.buf = self.buf[len(emit):]
            return out

    def flush(self) -> list[tuple[str, str]]:
        rest, self.buf = self.buf, ""
        return [("reasoning" if self.inside else "text", rest)] if rest else []


def provider_stream(messages: list[dict], tool_defs: list[dict]) -> Iterator[dict]:
    """Stream chat-completion chunks from the configured OpenAI-compatible provider."""
    if not provider.configured():
        raise ProviderError("Configure ASSISTANT_BASE_URL and ASSISTANT_MODEL on the backend to enable chat.")
    base, model, key = provider._settings()
    url = base.rstrip("/").removesuffix("/chat/completions") + "/chat/completions"
    body = {"model": model, "stream": True, "messages": messages, "tools": tool_defs}
    if os.getenv("ASSISTANT_REASONING_EFFORT"):
        body["reasoning_effort"] = os.environ["ASSISTANT_REASONING_EFFORT"]
    headers = {"Authorization": f"Bearer {key}"} if key else {}
    try:
        response = requests.post(url, headers=headers, json=body, stream=True, timeout=(5, 120), allow_redirects=False)
    except requests.Timeout:
        raise ProviderError("The assistant provider timed out. Try again.") from None
    except requests.RequestException:
        raise ProviderError("The backend could not reach the assistant provider.") from None
    if response.status_code == 429:
        raise ProviderError("The assistant provider reached its request limit. Try again shortly.")
    if response.status_code in (401, 403):
        raise ProviderError("The assistant provider rejected its backend credentials.")
    if response.status_code != 200:
        raise ProviderError("The assistant provider could not complete this request. Check the model supports tool calling.")
    try:
        yield from parse_sse(response.iter_lines())
    except requests.RequestException:
        raise ProviderError("The connection to the assistant provider dropped mid-answer.") from None
    finally:
        response.close()


def execute_tool(user: dict, name: str, arguments: dict, timeout: float | None = None) -> Iterator[tuple[str, object]]:
    """Run a tool in a worker thread. Yields ("progress", {...}), ("heartbeat", None) while it works, then ("result", dict) or
    ("error", message). Keeps the stream alive and shows live progress during jobs that take a minute or more."""
    timeout = TOOL_TIMEOUT if timeout is None else timeout
    events: queue.Queue = queue.Queue()

    def work():
        try:
            events.put(("result", tools.run_for_user(user, name, arguments, on_progress=lambda p: events.put(("progress", p)))))
        except tools.ToolError as err:
            events.put(("error", err.message))
        except Exception:
            events.put(("error", "The data source failed. Try again in a moment."))

    threading.Thread(target=work, daemon=True).start()
    started = time.monotonic()
    while True:
        try:
            kind, payload = events.get(timeout=HEARTBEAT if timeout > HEARTBEAT else 0.2)
        except queue.Empty:
            if time.monotonic() - started > timeout:
                yield ("error", "This took too long and was stopped. Try a smaller universe or window.")
                return
            yield ("heartbeat", None)
            continue
        yield (kind, payload)
        if kind in ("result", "error"):
            return


def for_model(result: dict) -> str:
    """A compact copy of a tool result for the model: the first rows, plus facts, notes and the source."""
    rows = result.get("rows", [])
    return json.dumps({"title": result["title"], "inputs": result["inputs"], "facts": result["facts"], "notes": result["notes"],
                       "source": result["source"], "as_of": result["as_of"], "columns": [c["label"] for c in result["columns"]],
                       "rows": rows[:MODEL_ROWS], "total_rows": len(rows),
                       "tables": [{"title": t["title"], "rows": t["rows"][:MODEL_ROWS]} for t in result.get("tables", [])]},
                      ensure_ascii=False, separators=(",", ":"))


def run_chat(request: ChatRequest, user: dict, completion: Callable = provider_stream) -> Iterator[dict]:
    messages = [{"role": "system", "content": SYSTEM.format(today=datetime.now(timezone.utc).strftime("%A %Y-%m-%d"))}]
    messages += [{"role": t.role, "content": t.content} for t in request.history]
    messages.append({"role": "user", "content": request.message})
    definitions = tools.openai_definitions()
    try:
        for step in range(MAX_STEPS):
            yield {"type": "step", "n": step + 1}
            splitter, text, calls = ThinkSplitter(), [], {}
            for chunk in completion(messages, definitions):
                choice = (chunk.get("choices") or [{}])[0]
                delta = choice.get("delta") or {}
                thought = delta.get("reasoning_content") or delta.get("reasoning")
                if thought:
                    yield {"type": "reasoning-delta", "text": thought}
                if delta.get("content"):
                    for kind, part in splitter.feed(delta["content"]):
                        yield {"type": "reasoning-delta" if kind == "reasoning" else "text-delta", "text": part}
                        if kind == "text":
                            text.append(part)
                for piece in delta.get("tool_calls") or []:
                    call = calls.setdefault(piece.get("index", 0), {"id": "", "name": "", "arguments": ""})
                    call["id"] = piece.get("id") or call["id"]
                    function = piece.get("function") or {}
                    call["name"] += function.get("name") or ""
                    call["arguments"] += function.get("arguments") or ""
            for kind, part in splitter.flush():
                yield {"type": "reasoning-delta" if kind == "reasoning" else "text-delta", "text": part}
                if kind == "text":
                    text.append(part)
            if not calls:
                yield {"type": "done"}
                return
            ordered = [calls[i] for i in sorted(calls)]
            for n, call in enumerate(ordered):
                call["id"] = call["id"] or f"call_{step}_{n}"
            messages.append({"role": "assistant", "content": "".join(text) or None,
                             "tool_calls": [{"id": c["id"], "type": "function",
                                             "function": {"name": c["name"], "arguments": c["arguments"] or "{}"}} for c in ordered]})
            for call in ordered:
                try:
                    arguments = json.loads(call["arguments"] or "{}")
                except ValueError:
                    arguments = None
                yield {"type": "tool-call", "id": call["id"], "name": call["name"], "input": arguments}
                if not isinstance(arguments, dict):
                    message = "The tool arguments were not valid JSON."
                    yield {"type": "tool-error", "id": call["id"], "name": call["name"], "error": message}
                    content = json.dumps({"error": message})
                else:
                    content = json.dumps({"error": "No answer."})
                    for kind, payload in execute_tool(user, call["name"], arguments):
                        if kind == "progress":
                            yield {"type": "tool-progress", "id": call["id"], **payload}
                        elif kind == "heartbeat":
                            yield {"type": "heartbeat"}
                        elif kind == "result":
                            yield {"type": "tool-result", "id": call["id"], "name": call["name"], "output": payload}
                            content = for_model(payload)
                        else:
                            yield {"type": "tool-error", "id": call["id"], "name": call["name"], "error": payload}
                            content = json.dumps({"error": payload})
                messages.append({"role": "tool", "tool_call_id": call["id"], "content": content})
        yield {"type": "error", "message": "The assistant needed too many tool steps. Try a narrower question."}
    except ProviderError as err:
        yield {"type": "error", "message": str(err)}
    except Exception:
        yield {"type": "error", "message": "Something went wrong while answering. Please try again."}
