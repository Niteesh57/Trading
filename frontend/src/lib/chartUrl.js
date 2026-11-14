/**
 * Shareable URL for the full-screen chart: /chart/NVDA?period=6mo&interval=1d&adj=1&strat=ema_cross_9_21&ind=ema:9,rsi:14
 * `ind` lists indicators with their parameter values in the order of the indicator's `params` definition.
 */
import { ALL_INTERVALS, ALL_PERIODS } from './timeframes.js';
import { getIndicatorDef, normalizeParams } from './indicators/index.js';

export const CHART_PATH_RE = /^\/chart\/([^/?#]+)\/?$/;

export function isChartPath(pathname) {
  return CHART_PATH_RE.test(pathname || '');
}

/** @returns {null | {symbol: string, period: string|null, interval: string|null, adjusted: boolean|null, strategyId: string|null, indicators: Array<{id: string, params: object}>|null}} */
export function parseChartUrl(pathname, search = '') {
  const m = CHART_PATH_RE.exec(pathname || '');
  if (!m) return null;
  let symbol;
  try {
    symbol = decodeURIComponent(m[1]).trim().toUpperCase();
  } catch {
    return null;
  }
  if (!symbol) return null;
  const q = new URLSearchParams(search);
  const period = q.get('period')?.toLowerCase();
  const interval = q.get('interval')?.toLowerCase();
  const adj = q.get('adj');
  const strat = q.get('strat');
  const ind = q.get('ind');
  return {
    symbol,
    period: period && ALL_PERIODS.includes(period) ? period : null,
    interval: interval && ALL_INTERVALS.includes(interval) ? interval : null,
    adjusted: adj === null ? null : adj !== '0',
    strategyId: strat && /^[\w-]+$/.test(strat) ? strat : null,
    indicators: ind ? parseIndicatorList(ind) : null,
  };
}

/** 'ema:9,macd:12:26:9' -> [{id, params}] using each indicator's param order. Unknown ids are dropped. */
export function parseIndicatorList(text) {
  const out = [];
  for (const chunk of String(text).split(',')) {
    const [id, ...values] = chunk.split(':');
    const def = id ? getIndicatorDef(id) : null;
    if (!def) continue;
    const raw = {};
    def.params.forEach((spec, i) => {
      if (values[i] !== undefined && values[i] !== '') raw[spec.key] = spec.type === 'select' ? values[i] : Number(values[i]);
    });
    try {
      out.push({ id, params: normalizeParams(id, raw) });
    } catch {
      out.push({ id, params: normalizeParams(id, {}) });
    }
  }
  return out;
}

export function formatIndicatorList(instances = []) {
  const parts = [];
  for (const inst of instances) {
    const def = getIndicatorDef(inst.id);
    if (!def || inst.fromStrategy) continue;
    parts.push([inst.id, ...def.params.map((spec) => inst.params?.[spec.key] ?? spec.default)].join(':'));
  }
  return parts.join(',');
}

/** Builds the path + query for a chart view. Defaults (6mo, 1d) are still written so links are explicit. */
export function buildChartUrl({ symbol, period = '6mo', interval = '1d', adjusted = true, strategyId = null, instances = null }) {
  const q = new URLSearchParams();
  q.set('period', period);
  q.set('interval', interval);
  q.set('adj', adjusted === false ? '0' : '1');
  if (strategyId) q.set('strat', strategyId);
  const ind = instances ? formatIndicatorList(instances) : '';
  if (ind) q.set('ind', ind);
  // Keep ':' and ',' readable in the shared link.
  const qs = q.toString().replace(/%3A/g, ':').replace(/%2C/g, ',');
  return `/chart/${encodeURIComponent(String(symbol).toUpperCase())}?${qs}`;
}
