import { getFinancialMetricTrend } from '../../utils/financialMetricsUtils.js';
import { lineItemHint } from '../Tabs/parts/lineItemHints.js';
import { buildStrikeRows } from '../Tabs/options/analytics.js';

const num = v => (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v)) ? Number(v) : null;
const count = v => Number.isSafeInteger(num(v)) && num(v) >= 0 ? num(v) : null;
const text = v => String(v ?? '').trim().slice(0, 180);
export const slug = v => text(v).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 64);
function day(value) {
  const raw = typeof value === 'number' && Number.isFinite(value)
    ? new Date(value < 1e11 ? value * 1000 : value).toISOString() : String(value ?? '');
  return /^\d{4}-\d\d-\d\d/.exec(raw)?.[0] || null;
}
export const holderTarget = (row, i, insider = false) => (insider ? 'insider_' : 'holder_') + i + '_' + slug(insider ? row.Insider ?? row.insider ?? row.name : row.Holder ?? row.holder ?? row.name);
export const financialTarget = (statement, name, period) => 'fin_' + statement + '_' + slug(name) + '_' + period;
export const estimateTarget = (kind, period) => 'est_' + kind + '_' + (String(period).startsWith('+') ? 'next_' : '') + slug(period);
export const strikeTarget = strike => 'strike_' + String(strike).replace('.', '_');
export const statTarget = hint => hint === 'open' ? 'opening' : 'stat_' + hint;

export function holdingsReport(data, query) {
  const insider = /insider/i.test(query.metric);
  const rows = (insider ? data?.insider_transactions : data?.institutional_holders) || [];
  let items = rows.slice(0, insider ? 15 : rows.length).map((r, i) => ({
    target: holderTarget(r, i, insider), name: text(insider ? r.Insider ?? r.insider ?? r.name : r.Holder ?? r.holder ?? r.name),
    shares: num(r.Shares ?? r.shares), fraction: num(r['% Out'] ?? r.pctHeld), change: num(r.pctChange ?? r['% Change']),
    reported: day(insider ? r['Start Date'] ?? r.startDate ?? r.date : r['Date Reported'] ?? r.dateReported),
    transaction: insider ? text(r.Text ?? r.text ?? r.transactionType) : '',
  })).filter(r => r.name);
  if (query.metric && !insider && !['ownership', 'change'].includes(query.metric)) {
    items = items.filter(r => r.name.toLowerCase().includes(query.metric.toLowerCase()));
  }
  if (!insider) items.sort((a,b) => (b.shares ?? -1) - (a.shares ?? -1));
  return { kind: 'holders', rows: items.slice(0, 20) };
}

const statements = ['income_statement', 'balance_sheet', 'cash_flow'];
const priority = ['Total Revenue', 'Net Income', 'Operating Income', 'Operating Expense', 'Free Cash Flow', 'Total Debt',
  'Gross Profit', 'Cost Of Revenue', 'Operating Revenue', 'Net Income Common Stockholders', 'Operating Cash Flow',
  'Cash And Cash Equivalents', 'Stockholders Equity', 'Diluted EPS', 'Basic EPS', 'Total Assets', 'Total Expenses'];
const rank = name => { const i = priority.findIndex(n => n.toLowerCase() === name.toLowerCase()); return i < 0 ? 100 : i; };
const datesFor = statement => (statement?.periods || []).filter(p => /^\d{4}-\d\d-\d\d$/.test(p)).slice().sort().reverse();

export function financialReport(data, query) {
  const tables = query.statement ? [query.statement] : statements;
  const dates = tables.flatMap(k => datesFor(data?.[k]?.annual));
  const years = [...new Set(dates.map(p => Number(p.slice(0, 4))))].sort((a,b) => b - a);
  const year = query.year ?? years[0] ?? null;
  const base = query.base_year ?? (year ? year - 1 : null);
  const rows = [];
  const wanted = slug(query.metric);
  const marginInput = { net_margin: 'net_income', gross_margin: 'gross_profit', operating_margin: 'operating_income' }[wanted];
  for (const statement of tables) {
    const table = data?.[statement]?.annual;
    const dates = datesFor(table);
    const at = y => dates.find(p => Number(p.slice(0, 4)) === y);
    const period = at(year), prior = at(base), older = query.history ? at(base - 1) : null;
    if (!period || !prior) continue;
    for (const m of table.metrics || []) {
      const hint = lineItemHint(m.name);
      if (marginInput ? hint !== marginInput && hint !== 'revenue' : wanted && !slug(m.name).includes(wanted) && hint !== wanted) continue;
      if (!wanted && !hint) continue;
      const value = num(m.values?.[period]), previous = num(m.values?.[prior]);
      if (value == null || previous == null) continue;
      const trend = getFinancialMetricTrend(m.name, value, previous, statement);
      rows.push({ target: financialTarget(statement, m.name, period), name: text(m.name), statement, period, base: prior, value, previous,
        older: older ? num(m.values?.[older]) : null, older_period: older || null,
        sentiment: value === previous ? 'flat' : !hint || ['capex','financing_cash_flow','investing_cash_flow','buybacks','rnd_expense','tax_provision','tax_rate'].includes(hint) ? 'neutral' : trend?.sentiment || 'neutral' });
    }
  }
  rows.sort((a,b) => rank(a.name) - rank(b.name));
  return { kind: 'financials', year, base_year: base, years: years.slice(0, 30), rows: rows.slice(0, 80) };
}

export function estimatesReport(data) {
  const groups = [['eps', 'earnings_estimate'], ['revenue', 'revenue_estimate'], ['revisions', 'eps_revisions'],
    ['trend', 'eps_trend'], ['growth', 'growth_estimates']];
  const rows = groups.flatMap(([category, key]) => (data?.[key] || []).map(r => ({
    category, period: text(r.period), target: estimateTarget(category, r.period),
    mean: num(r.avg ?? r.current ?? r.stockTrend), low: num(r.low), high: num(r.high), growth: num(r.growth),
    prior: num(r.yearAgoEps ?? r.yearAgoRevenue ?? r['90daysAgo'] ?? r.indexTrend), count: count(r.numberOfAnalysts),
    up: count(r.upLast30days), down: count(r.downLast30days ?? r.downLast30Days),
  })));
  return { kind: 'estimates', rows: rows.slice(0, 40) };
}

export function analystsReport(data, price) {
  const rating = data?.recommendations?.find(r => r.period === '0m');
  const ratings = ['strongBuy','buy','hold','sell','strongSell'].map(k => count(rating?.[k]));
  const targets = data?.price_targets || {};
  const change = data?.upgrades_downgrades?.[0] || {};
  return { kind: 'analysts', ratings: ratings.every(n => n != null) ? ratings : null, spot: num(targets.current ?? price),
    mean: num(targets.mean), low: num(targets.low), high: num(targets.high), firm: text(change.Firm), grade: text(change.ToGrade),
    prior_grade: text(change.FromGrade), reported: day(change.Date ?? change.index ?? change.gradeDate) };
}

export function optionsReport(data, price, query) {
  const side = query.side || 'both';
  const expiration = day(data?.selected_expiration);
  const report = { kind: 'options', spot: num(data?.underlying_price) ?? num(price), expiration, has_chain: !!data?.has_options, rows: [], tied: 0 };
  if (query.expiration && query.expiration !== expiration) return report;
  const ranked = buildStrikeRows(data?.calls, data?.puts).filter(r => !query.strike || r.strike === query.strike).map(r => {
    const calls = count(r.call?.volume), puts = count(r.put?.volume);
    // An absent contract contributes zero. A listed contract with unknown volume has an unknown total.
    const size = side === 'calls' ? calls : side === 'puts' ? puts :
      (r.call && calls == null) || (r.put && puts == null) ? null : (calls ?? 0) + (puts ?? 0);
    return { strike: r.strike, target: strikeTarget(r.strike), calls, puts, size };
  }).filter(r => query.strike || (r.size != null && r.size > 0)).sort((a,b) => (b.size ?? -1) - (a.size ?? -1) || a.strike - b.strike);
  report.tied = ranked.filter(r => r.size != null && r.size === ranked[0]?.size).length;
  report.rows = ranked.slice(0, 3).map(({ strike, target, calls, puts }) => ({ strike, target, calls, puts }));
  return report;
}

export function statisticsReport(groups) {
  return { kind: 'statistics', rows: groups.flatMap(g => g.rows.map(r =>
    ({ target: statTarget(r.hint), label: r.label, value: text(r.value), hint: text(r.hint) }))).filter(r => r.value && r.value !== '—') };
}
