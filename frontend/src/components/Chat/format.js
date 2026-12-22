// Number and table formatting for result cards.
const nf = (digits) => new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

export function formatCell(value, column) {
  if (value === null || value === undefined || value === '') return '–';
  if (typeof value !== 'number') return String(value);
  if (column.unit === '%') return `${value > 0 ? '+' : ''}${nf(2).format(value)}%`;
  if (column.unit === 'USD') return Math.abs(value) >= 1e6 ? `$${compact.format(value)}` : `$${nf(2).format(value)}`;
  if (column.unit === 'x') return `${nf(2).format(value)}x`;
  if (Math.abs(value) >= 1e6) return compact.format(value);
  return Number.isInteger(value) ? String(value) : nf(2).format(value);
}

/** Columns whose sign should be coloured. */
// Rates and weights are percentages without a direction: no sign and no gain/loss colour.
const UNSIGNED = new Set(['rsi', 'hold_rate', 'win_rate', 'weight_pct', 'volatility_pct']);
export const isSigned = (column) => column.unit === '%' && !UNSIGNED.has(column.key);

export function toCsv(result) {
  const quote = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = result.columns.map(c => quote(c.unit ? `${c.label} (${c.unit})` : c.label)).join(',');
  const body = result.rows.map(r => result.columns.map(c => quote(r[c.key])).join(','));
  return [head, ...body].join('\n');
}

const NAMES = {
  market_movers: ['Checking market movers', 'Checked market movers'],
  gap_scan: ['Scanning for gaps', 'Scanned for gaps'],
  indicator_values: ['Calculating indicator values', 'Calculated indicator values'],
  indicator_screen: ['Screening stocks by RSI', 'Screened stocks by RSI'],
  rsi_scan: ['Scanning stocks by RSI', 'Scanned stocks by RSI'],
  backtest_strategy: ['Running backtest', 'Ran backtest'],
  list_strategies: ['Listing strategies', 'Listed strategies'],
  period_returns: ['Ranking returns', 'Ranked returns'],
  best_picks: ['Scoring the strongest stocks', 'Scored the strongest stocks'],
  compare_stocks: ['Comparing stocks', 'Compared stocks'],
  price_scan: ['Scanning prices and volume', 'Scanned prices and volume'],
  sector_performance: ['Checking sectors', 'Checked sectors'],
  stock_snapshot: ['Researching the stock', 'Researched the stock'],
  market_news: ['Reading the news', 'Read the news'],
  market_events: ['Checking the calendar', 'Checked the calendar'],
  my_watchlist: ['Reading your watchlists', 'Read your watchlists'],
  investor_holdings: ['Looking up investor holdings', 'Looked up investor holdings'],
  strategy_rankings: ['Reading strategy rankings', 'Read strategy rankings'],
  macd_scan: ['Scanning stocks by MACD', 'Scanned stocks by MACD'],
  bollinger_scan: ['Scanning Bollinger Bands', 'Scanned Bollinger Bands'],
  adx_scan: ['Scanning trend strength (ADX)', 'Scanned trend strength (ADX)'],
  options_chain: ['Loading the option chain', 'Loaded the option chain'],
  best_options: ['Scoring option contracts', 'Scored option contracts'],
  my_positions: ['Reading your positions', 'Read your positions'],
  my_pnl: ['Calculating your P&L', 'Calculated your P&L'],
  portfolio_performance: ['Measuring your portfolio performance', 'Measured your portfolio performance'],
};

const PERIODS = { all: 'all time', today: 'today', '1d': '1 day', '1w': '1 week', '1m': '1 month', '3m': '3 months', '6m': '6 months', ytd: 'YTD', '1y': '1 year', '2y': '2 years', '3y': '3 years', '5y': '5 years' };
const SCANS = {
  near_52w_high: 'near 52w high', near_52w_low: 'near 52w low', new_52w_high: 'new 52w high', new_52w_low: 'new 52w low',
  unusual_volume: 'unusual volume', above_sma: 'above SMA', below_sma: 'below SMA', golden_cross: 'golden cross', death_cross: 'death cross',
};

const CONDITIONS = {
  bullish_cross: 'bullish cross', bearish_cross: 'bearish cross', histogram_positive: 'histogram > 0', histogram_negative: 'histogram < 0',
  histogram_rising: 'histogram rising', histogram_falling: 'histogram falling', squeeze: 'squeeze', above_upper: 'above upper band',
  below_lower: 'below lower band', touch_upper: 'touched upper band', touch_lower: 'touched lower band', strong_trend: 'strong trend',
  uptrend: 'strong uptrend', downtrend: 'strong downtrend', weak_trend: 'weak trend', di_bullish_cross: '+DI cross up',
  di_bearish_cross: '-DI cross up', all: 'all',
};

export function toolLabel(name, state) {
  const [running, done] = NAMES[name] || [`Running ${name}`, `Ran ${name}`];
  return state === 'running' ? running : state === 'error' ? `Could not run ${name.replace(/_/g, ' ')}` : done;
}

/** One line that says what the tool was asked, for example "AAPL, MSFT · RSI(14) · 15 bars". */
export function describeInput(name, input) {
  if (!input || typeof input !== 'object') return '';
  const bits = [];
  if (Array.isArray(input.symbols) && input.symbols.length) bits.push(input.symbols.join(', '));
  if (typeof input.symbol === 'string') bits.push(input.symbol.toUpperCase());
  if (input.investor) bits.push(String(input.investor));
  if (input.condition) bits.push(`${CONDITIONS[input.condition] || input.condition}${/cross|touch|rising|falling/.test(input.condition) && input.within_days ? ` · last ${input.within_days} days` : ''}`);
  if (input.side && input.side !== 'both') bits.push(input.side);
  if (input.expiration) bits.push(`exp ${input.expiration}`);
  else if (input.min_days != null && input.max_days != null) bits.push(`${input.min_days}-${input.max_days} days`);
  else if (input.target_days != null) bits.push(`~${input.target_days} days`);
  if (input.benchmark) bits.push(`vs ${input.benchmark}`);
  if (input.kind) bits.push(`${SCANS[input.kind] || input.kind}${/sma/.test(input.kind) && input.sma ? input.sma : ''}`);
  if (typeof input.period === 'string' && !input.indicator) bits.push(input.period === 'custom' ? `${input.start_date || ''} → ${input.end_date || 'today'}` : PERIODS[input.period] || input.period);
  if (input.sector) bits.push(String(input.sector));
  if (input.universe === 'watchlist') bits.push(input.watchlist ? `watchlist ${input.watchlist}` : 'your watchlists');
  if (input.event_type && input.event_type !== 'all') bits.push(input.event_type);
  if (input.days && !input.symbol) bits.push(`next ${input.days} days`);
  if (input.indicator) bits.push(`${String(input.indicator).toUpperCase()}${input.period ? `(${input.period})` : ''}`);
  if (input.bars) bits.push(`${input.bars} bars`);
  if (input.direction) bits.push(input.direction);
  if (input.sort) bits.push(`${input.sort} first`);
  if (input.threshold != null) bits.push(`threshold ${input.threshold}`);
  if (input.universe && !['all', 'watchlist', 'custom'].includes(input.universe)) bits.push(String(input.universe).toUpperCase());
  if (input.count || input.limit) bits.push(`top ${input.count || input.limit}`);
  if (input.measure) bits.push(`${input.measure}${input.window_days ? ` over ${input.window_days} days` : ''}`);
  if (input.strategy) bits.push(String(input.strategy));
  if (input.min_gap_pct) bits.push(`gap ≥ ${input.min_gap_pct}%`);
  return bits.join(' · ');
}

export const SUGGESTIONS = [
  'What are the biggest gainers and losers today?',
  'Which stocks gapped up this morning?',
  'Show the latest 15 RSI values for AAPL',
  'Which stocks have the lowest RSI right now?',
];

/** Starter prompts on the empty screen, grouped so each card says what kind of work it starts. */
export const STARTERS = [
  { kind: 'picks', title: 'Strongest today', prompt: 'Which S&P 500 stocks look strongest today, and how do you rank them?' },
  { kind: 'returns', title: 'Most profit this year', prompt: 'Which stocks made the most profit this year?' },
  { kind: 'gaps', title: 'Gap scan', prompt: 'Which stocks gapped up more than 3% this morning?' },
  { kind: 'rsi', title: 'Dynamic RSI scan', prompt: 'Which S&P 500 stocks had an average RSI below 40 over the last 60 days?' },
  { kind: 'backtest', title: 'Backtest in chat', prompt: 'Backtest the RSI strategy on AAPL, MSFT and NVDA for 2 years' },
  { kind: 'snapshot', title: 'Explain a stock', prompt: 'Tell me about NVDA: trend, RSI, valuation and news' },
  { kind: 'sectors', title: 'Sector performance', prompt: 'Which sectors are doing best this month?' },
  { kind: 'scan', title: '52-week highs', prompt: 'Which S&P 500 stocks are at new 52-week highs?' },
  { kind: 'watchlist', title: 'My watchlist', prompt: 'How is my watchlist doing this year?' },
  { kind: 'pnl', title: 'My P&L', prompt: 'What is my profit and loss, and which holdings are best and worst?' },
  { kind: 'options', title: 'Options', prompt: 'Which NVDA calls 2 to 8 weeks out are the most liquid?' },
  { kind: 'macd', title: 'MACD crossovers', prompt: 'Which S&P 500 stocks had a bullish MACD cross in the last 5 days?' },
];

const FOLLOW_UPS = {
  market_movers: ['Which of these gapped up at the open?', 'Show RSI for the top gainers'],
  gap_scan: ['Backtest a gap strategy on the top result', 'Which of these have RSI above 70?'],
  indicator_values: ['Compare with the 200-day average RSI', 'Backtest the RSI strategy on this stock'],
  indicator_screen: ['Backtest the RSI strategy on the top 3', 'Show the same scan over 200 days'],
  rsi_scan: ['Backtest the RSI strategy on the top 3', 'Show the same scan over 200 days', 'Which of these are up today?'],
  backtest_strategy: ['Compare with the MACD strategy', 'Run the same test over 5 years', 'Which strategy works best on the winner?'],
  list_strategies: ['Backtest all strategies on AAPL', 'Which strategy works best on NVDA?'],
  period_returns: ['Compare the top 3', 'Which sectors led over the same period?', 'Backtest the RSI strategy on the winner'],
  best_picks: ['Explain the top pick', 'Compare the top 3', 'Show the same ranking for the Nasdaq-100'],
  compare_stocks: ['Backtest the RSI strategy on both', 'Show news for the leader'],
  price_scan: ['Explain the first result', 'Which of these have RSI above 70?'],
  sector_performance: ['Best stocks in the top sector this month', 'Show sectors year to date'],
  stock_snapshot: ['Compare it with its closest peer', 'Which strategy works best on it?', 'Latest news'],
  market_news: ['Explain the most mentioned stock', 'Which sectors are moving today?'],
  market_events: ['Explain the biggest company reporting', 'Show next week too'],
  my_watchlist: ['Which of my stocks is oversold?', 'Compare my top 3 performers'],
  investor_holdings: ['Explain the largest holding', 'Compare the top 3 holdings this year'],
  strategy_rankings: ['Backtest the top stock', 'Explain the top stock'],
  macd_scan: ['Which of these are in a strong uptrend (ADX)?', 'Backtest the MACD strategy on the top 3'],
  bollinger_scan: ['Which of these have RSI below 30?', 'Explain the first result'],
  adx_scan: ['Which of these had a bullish MACD cross?', 'Compare the top 3 this year'],
  options_chain: ['Which of these contracts are most liquid?', 'Show the puts too'],
  best_options: ['Show the full chain for the top contract', 'Compare with puts', 'Explain the stock'],
  my_positions: ['What is my P&L this year?', 'How has my portfolio done vs SPY?'],
  my_pnl: ['How has my portfolio done vs SPY?', 'Explain my worst holding'],
  portfolio_performance: ['What is my P&L by stock?', 'Which of my stocks is oversold?'],
};

/** Follow-up prompts for the tools a finished answer used, at most `limit`. */
export function followUps(toolNames, limit = 3) {
  const seen = new Set();
  for (const name of toolNames) for (const p of FOLLOW_UPS[name] || []) seen.add(p);
  return [...seen].slice(0, limit);
}

/** Every ticker a message touched: tool inputs, result rows and table rows. Used to link symbols in the answer text. */
export function symbolsIn(parts) {
  const found = new Set();
  const add = (v) => { if (typeof v === 'string' && /^[A-Z][A-Z0-9.-]{0,9}$/.test(v)) found.add(v); };
  for (const p of parts) {
    if (p.type !== 'tool') continue;
    if (Array.isArray(p.input?.symbols)) p.input.symbols.forEach(add);
    if (typeof p.input?.symbol === 'string') add(p.input.symbol.toUpperCase());
    for (const r of p.output?.rows || []) add(r.symbol);
    for (const t of p.output?.tables || []) for (const r of t.rows || []) add(r.symbol);
  }
  return found;
}

/** Splits text into plain pieces and {symbol} pieces for the tickers in `symbols` (whole words only). */
export function linkSymbols(text, symbols) {
  if (!symbols || symbols.size === 0) return [text];
  const escaped = [...symbols].sort((a, b) => b.length - a.length).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(?<![A-Za-z0-9$])(${escaped.join('|')})(?![A-Za-z0-9-])`, 'g');
  const out = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push({ symbol: m[1] });
    last = m.index + m[1].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Sorts rows by a column; numbers numerically, blanks last. */
export function sortRows(rows, key, dir) {
  if (!key) return rows;
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = a[key], y = b[key];
    if (x == null || x === '') return 1;
    if (y == null || y === '') return -1;
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * sign;
    return String(x).localeCompare(String(y)) * sign;
  });
}

/** Joins several series on date into chart rows: [{date, s0, s1, ...}]. */
export function mergeSeries(series) {
  const byDate = new Map();
  series.forEach((s, i) => {
    for (const p of s.points || []) {
      const key = p.date ?? p.time ?? p.t;
      if (key == null) continue;
      const row = byDate.get(key) || { date: key };
      row[`s${i}`] = p.value;
      byDate.set(key, row);
    }
  });
  return [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

/** "Best: X on Y, net +34%" -> { label: 'Best', value: 'X on Y, net +34%' }; plain sentences keep label null. */
export function splitFact(fact) {
  const at = fact.indexOf(': ');
  if (at > 0 && at < 28) return { label: fact.slice(0, at), value: fact.slice(at + 2).replace(/\.$/, '') };
  return { label: null, value: fact.replace(/\.$/, '') };
}

/** 75 -> "1m 15s". */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
}

// ---------- answer text → blocks (a small, safe markdown subset) ----------
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
const NUMERIC = /^[+\-−]?\s*\$?\s*[\d,]*\.?\d+\s*(%|x|pts|k|m|b|bn)?$/i;

/** Whether a table cell is a number (right-aligned), and its sign for colouring: 1, -1 or 0. */
export function numericCell(text) {
  const t = String(text).replace(/\*\*/g, '').trim();
  if (!NUMERIC.test(t)) return null;
  return t.startsWith('+') ? 1 : /^[-−]/.test(t) ? -1 : 0;
}

const CALLOUT = /^\*{0,2}(Caveat|Note|Warning|Risk|Disclaimer|Important)\*{0,2}:\*{0,2}\s*/i;
const SOURCE = /^\*?_?\*{0,2}Sources?\*{0,2}:/i;

/** While streaming, drop trailing table lines that cannot render yet: a half-received row, or a header whose
 * separator row has not arrived. They appear once complete instead of flashing as raw pipes. */
function holdBackPartialTable(lines) {
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length && /^\s*\|/.test(lines[lines.length - 1]) && !TABLE_ROW.test(lines[lines.length - 1])) lines.pop();
  let start = lines.length;
  while (start > 0 && /^\s*\|/.test(lines[start - 1])) start--;
  if (start < lines.length && !(start + 1 < lines.length && TABLE_RULE.test(lines[start + 1]))) lines.length = start;
}

/**
 * Parses answer text into blocks: heading, table, list, quote, rule, code, callout, source and paragraph.
 * Line based, so a table or list right under a paragraph (no blank line) still works, and an unfinished
 * table while streaming stays plain text until its separator row arrives.
 */
export function parseBlocks(text, { streaming = false } = {}) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  if (streaming) holdBackPartialTable(lines);
  const blocks = [];
  let para = [];
  const flush = () => {
    const body = para.join('\n').trim();
    para = [];
    if (!body) return;
    if (SOURCE.test(body)) blocks.push({ type: 'source', text: body.replace(/^\*(?!\*)|(?<!\*)\*$/g, '').replace(/^_|_$/g, '') });
    else if (CALLOUT.test(body)) {
      const label = CALLOUT.exec(body)[1];
      blocks.push({ type: 'callout', label: label[0].toUpperCase() + label.slice(1).toLowerCase(), text: body.replace(CALLOUT, '') });
    } else blocks.push({ type: 'paragraph', text: body });
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) { flush(); continue; }
    const fence = /^\s*```(\w*)/.exec(line);
    if (fence) {
      flush();
      const body = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) body.push(lines[i]);
      blocks.push({ type: 'code', lang: fence[1], text: body.join('\n') });
      continue;
    }
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      flush();
      const header = splitRow(line);
      const align = splitRow(lines[i + 1]).map(c => (c.endsWith(':') ? 'right' : null));
      const rows = [];
      for (i += 2; i < lines.length && TABLE_ROW.test(lines[i]); i++) rows.push(splitRow(lines[i]));
      i--;
      blocks.push({ type: 'table', header, align, rows });
      continue;
    }
    const heading = /^\s*(#{1,4})\s+(.*)$/.exec(line);
    if (heading) { flush(); blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].replace(/\s*#+\s*$/, '') }); continue; }
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) { flush(); blocks.push({ type: 'rule' }); continue; }
    const item = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const ordered = Boolean(item[2]);
      const last = blocks[blocks.length - 1];
      if (last?.type === 'list' && last.ordered === ordered && last.open) last.items.push(item[3]);
      else blocks.push({ type: 'list', ordered, items: [item[3]], open: true });
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      flush();
      const last = blocks[blocks.length - 1];
      const body = line.replace(/^\s*>\s?/, '');
      if (last?.type === 'quote' && last.open) last.text += `\n${body}`;
      else blocks.push({ type: 'quote', text: body, open: true });
      continue;
    }
    const last = blocks[blocks.length - 1];
    if (!para.length && last?.type === 'list' && last.open && /^\s{2,}\S/.test(line)) { last.items[last.items.length - 1] += ` ${line.trim()}`; continue; }
    if (last && last.open) last.open = false;
    para.push(line);
  }
  flush();
  return blocks.map(({ open: _open, ...b }) => b);
}

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*|__[^_\n]+?__)|(\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))|((?<![\w*])\*(?!\s)[^*\n]+?(?<!\s)\*(?![\w*])|(?<![\w_])_(?!\s)[^_\n]+?(?<!\s)_(?![\w_]))|((?<![\w$])\$[A-Z][A-Z0-9.]{0,5}\b)/g;

/**
 * Inline markdown → tokens: text, strong, em, code, link and symbol ($AAPL). Nested strong/em text is parsed again.
 * An unclosed marker (for example while streaming) stays plain text.
 */
export function inlineTokens(text) {
  const out = [];
  let last = 0;
  for (const m of String(text).matchAll(INLINE)) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) });
    const [all, code, strong, link, em, dollar] = m;
    if (code) out.push({ type: 'code', text: code.slice(1, -1) });
    else if (strong) out.push({ type: 'strong', children: inlineTokens(strong.slice(2, -2)) });
    else if (link) {
      const [, label, href] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(link);
      out.push({ type: 'link', text: label, href });
    } else if (em) out.push({ type: 'em', children: inlineTokens(em.slice(1, -1)) });
    else if (dollar) out.push({ type: 'symbol', symbol: dollar.slice(1) });
    last = m.index + all.length;
  }
  if (last < String(text).length) out.push({ type: 'text', text: String(text).slice(last) });
  return out;
}
