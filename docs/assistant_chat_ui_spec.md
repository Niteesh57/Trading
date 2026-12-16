# Analyst chat: UI spec (for the rebuild with shadcn AI Elements)

Goal: a full-page, ChatGPT / Claude-Code-style screen ("Talk to our analyst"). The app sidebar stays. The page opens from the sidebar item "Assistant" and from the floating Assistant button (`app.openChat`). It is closable (X / Esc returns to the previous view).

## Components to use (install with the shadcn CLI, do not hand-roll)
message-scroller, message, bubble, input-group (prompt input), trace (reasoning + tool steps), code-block, collapsible, progress, spinner, empty, item, kbd, badge, table, chart. Patterns: Reasoning, Tool, Task, Queue, Plan, Suggestion, Sources, Inline Citation. Do not overwrite existing `ui/button.jsx` etc. without diffing. Style guard (`npm run lint`): no hex/rgb colours, no `!important`, no inline style except CSS vars.

## Backend contract (unchanged): `POST /api/assistant/chat` (SSE, Bearer token)
Events: step, reasoning-delta, text-delta, tool-call {id,name,input}, tool-progress {id,done,total,message}, tool-result {id,output}, tool-error {id,error}, heartbeat, error, done. `chatEvents.js` already folds these into message parts: reasoning | text | tool(state running/done/error, progress, seconds). Keep that contract and its tests.

ToolResult output: columns[{key,label,unit}], rows[], series[], tables[{title,columns,rows}], facts[], notes[], source, as_of.

## Behaviour
1. Thinking: Reasoning block streams live with a running timer, collapses to "Thought for N s".
2. Tool calling: each tool is a Trace/Tool line: label (see `format.js toolLabel`), one-line input (`describeInput`), status spinner, live elapsed timer, Progress bar from tool-progress (done/total + message), expandable input/output.
3. Long jobs (scans over all stocks, backtests): the timer keeps running, heartbeat keeps the stream alive, a Stop button cancels. Show "Running in the background" state.
4. Results as cards: rows table (sortable, CSV copy), `tables[]` as extra tabs/sections (backtest summary, latest trades), `series` as a chart (equity curves), facts as stat tiles, notes as caption, source + as_of footer.
5. Every symbol anywhere (cards, answer text) is a link calling `onOpenSymbol(sym)` which opens that stock's chart.
6. Backtests happen in chat: "backtest RSI strategy on AAPL, MSFT for 2y" runs `backtest_strategy`, shows summary card + equity chart. No navigation required.
7. Dynamic RSI questions use `rsi_scan` (window_days 1-400, measure latest/average/max/min/days_above/days_below, threshold, comparison).
8. Suggestions on the empty state and as follow-ups; Kbd hints (Enter send, Shift+Enter newline, Esc close).
9. Voice dictation and read-aloud via existing `useVoice` / `voice.js`.
10. Local persistence per user stays until the DB history exists.

## Demo mode
`ASSISTANT_DEMO=1` makes `/chat` emit a scripted conversation (reasoning, tool-call, progress ticks, result, text) with no model, so the UI can be built and tested without a provider.
