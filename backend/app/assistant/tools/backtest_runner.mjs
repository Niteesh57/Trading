// Runs the site's own JavaScript backtester for the assistant, so chat results match the strategy page exactly.
// Reads one JSON request on stdin, writes one JSON answer on stdout.
//   {"action":"list"}
//   {"action":"run","strategies":"all"|["ema_cross_9_21"],"items":[{"symbol":"AAPL","candles":[...]}],"options":{}}
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const lib = process.env.BACKTEST_LIB_DIR;
if (!lib) { console.log(JSON.stringify({ error: 'BACKTEST_LIB_DIR is not set' })); process.exit(0); }
const { STRATEGIES, runStrategy } = await import(pathToFileURL(path.join(lib, 'strategies', 'index.js')).href);

let input = '';
for await (const chunk of process.stdin) input += chunk;
const request = JSON.parse(input || '{}');

const sample = (equity, n = 60) => {
  if (equity.length <= n) return equity.map((e) => [e.time, e.value]);
  const out = [];
  for (let i = 0; i < n; i++) { const e = equity[Math.round((i * (equity.length - 1)) / (n - 1))]; out.push([e.time, e.value]); }
  return out;
};

if (request.action === 'list') {
  console.log(JSON.stringify({ strategies: STRATEGIES.map((s) => ({ id: s.id, name: s.name, category: s.category, description: s.description })) }));
} else if (request.action === 'run') {
  const wanted = request.strategies === 'all' ? STRATEGIES : STRATEGIES.filter((s) => request.strategies.includes(s.id));
  const results = [];
  for (const item of request.items) {
    for (const strategy of wanted) {
      try {
        const r = runStrategy(strategy, item.candles, request.options || {});
        results.push({ symbol: item.symbol, strategy: strategy.id, name: strategy.name, stats: r.stats, warnings: r.warnings,
          equity: sample(r.equity), trades: r.trades.slice(-10) });
      } catch (err) {
        results.push({ symbol: item.symbol, strategy: strategy.id, name: strategy.name, error: String(err && err.message || err) });
      }
    }
  }
  console.log(JSON.stringify({ results }));
} else {
  console.log(JSON.stringify({ error: 'unknown action' }));
}
