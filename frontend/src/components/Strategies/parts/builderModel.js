/**
 * Pure helpers behind the strategy builder (no React, no DOM).
 *
 * Builder state  <->  StrategyDef (see .kiro/specs/chart-accuracy-fullscreen/contracts.md)
 *   - alias generation for indicator instances (fast, slow, ma1.., rsi, rsi2..)
 *   - timeframe constraints: which intervals/periods an indicator set allows and which indicators a
 *     timeframe allows (disabled with a reason, never hidden)
 *   - validation messages mapped from validateStrategy() onto builder rows
 */
import { INDICATORS, defaultParams, describeIndicator, getIndicatorDef, LEGACY_TO_NEW, LEGACY_SEED_PARAMS } from '../../../lib/indicators/index.js';
import { FALLBACK_DEFAULTS, strategySupports } from '../../../lib/strategies/backtest.js';
import { presetToStrategy, strategyToPresetPayload } from '../../../lib/strategies/userStrategies.js';
import { describeRule, describeStrategy, validateStrategy } from '../../../lib/strategies/rules.js';
import { ALL_PERIODS, DAILY_PLUS_INTERVALS, combineSupports, isComboAllowed, isIntervalAllowed, isIntradayInterval, isPeriodAllowed, nearestValidCombo } from '../../../lib/timeframes.js';
import { PERIODS, getDisplayLabel } from '../../../lib/chartIntervals.js';

/* ------------------------------------------------------------------ constants */

/** Seconds intervals are live-only and cannot be backtested, so the builder does not offer them. */
export const BUILDER_INTERVALS = ['1m', '2m', '3m', '5m', '15m', '30m', '1h', '4h', '1d', '1wk', '1mo'];
export const BUILDER_PERIODS = ALL_PERIODS;

export const OPERATOR_OPTIONS = [
  { value: 'crossover', label: 'crosses above' },
  { value: 'crossunder', label: 'crosses below' },
  { value: 'gt', label: 'is above' },
  { value: 'lt', label: 'is below' },
  { value: 'gte', label: 'is at or above (>=)' },
  { value: 'lte', label: 'is at or below (<=)' },
];

export const PRICE_OPTIONS = [
  { value: 'close', label: 'Close' },
  { value: 'open', label: 'Open' },
  { value: 'high', label: 'High' },
  { value: 'low', label: 'Low' },
  { value: 'volume', label: 'Volume' },
];

const DEFAULT_PERIOD_FOR = {
  '1m': '1d', '2m': '1d', '3m': '1d', '5m': '5d', '15m': '1mo', '30m': '1mo',
  '1h': '3mo', '4h': '3mo', '1d': '1y', '1wk': '5y', '1mo': 'max',
};
/** A period that gives a useful number of bars for the interval and that the data provider serves. */
export const defaultPeriodFor = (interval) => DEFAULT_PERIOD_FOR[String(interval).toLowerCase()] || '1y';

export const periodLabel = (id) => PERIODS.find((p) => p.id === id)?.label || String(id);
export const intervalLabel = (id) => getDisplayLabel(id);

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
/** Number from an input value; '' and non-numeric text become NaN so validation reports them. */
export function toNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string' || v.trim() === '') return NaN;
  return Number(v);
}

/* ------------------------------------------------------------------ aliases */

const MA_IDS = new Set(['sma', 'ema', 'wma']);

/** Next free alias: moving averages get fast, slow, ma1, ma2..; everything else uses its id (rsi, rsi2..). */
export function nextAlias(existing, id) {
  const used = new Set((existing || []).map((i) => i.alias));
  const free = (base) => {
    if (!used.has(base)) return base;
    for (let n = 2; ; n++) if (!used.has(`${base}${n}`)) return `${base}${n}`;
  };
  if (MA_IDS.has(id)) {
    for (const a of ['fast', 'slow']) if (!used.has(a)) return a;
    for (let n = 1; ; n++) if (!used.has(`ma${n}`)) return `ma${n}`;
  }
  return free(String(id).replace(/[^A-Za-z0-9_]/g, '_'));
}

/* ------------------------------------------------------------------ state */

export const newOperand = (patch = {}) => ({ kind: 'price', series: '', price: 'close', value: '', offset: 0, ...patch });
export const newGroup = () => ({ mode: 'all', rows: [] });

export function newBuilderState(patch = {}) {
  return {
    name: '',
    description: '',
    interval: '1d',
    period: '1y',
    indicators: [],
    entry: newGroup(),
    exit: newGroup(),
    stopEnabled: false,
    stop: { type: 'pct', value: 8 },
    defaults: { ...FALLBACK_DEFAULTS },
    ...patch,
  };
}

/** Series choices for the operand picker: every output of every indicator instance. */
export function seriesOptions(indicators) {
  const out = [];
  for (const inst of indicators || []) {
    const def = getIndicatorDef(inst.id);
    if (!def) continue;
    let label;
    try { label = String(describeIndicator(inst.id, inst.params || {})).replace(/ (of|on) close$/i, ''); } catch { label = def.shortName || def.name; }
    for (const o of def.outputs) {
      out.push({
        value: `${inst.alias}.${o.key}`,
        label: def.outputs.length > 1 ? `${inst.alias}: ${label} ${o.label.toLowerCase()}` : `${inst.alias}: ${label}`,
      });
    }
  }
  return out;
}

/** A new condition row, pre-filled with something that already validates. */
export function newRow(indicators) {
  const first = seriesOptions(indicators)[0];
  return first
    ? { left: newOperand({ kind: 'series', series: first.value }), op: 'gt', right: newOperand({ kind: 'value', value: 0 }) }
    : { left: newOperand({ kind: 'price', price: 'close' }), op: 'gt', right: newOperand({ kind: 'value', value: 0 }) };
}

/* ------------------------------------------------------------------ state <-> rule objects */

function operandToDef(o) {
  const off = Number(o.offset || 0);
  const offset = off !== 0 ? { offset: off } : {};
  if (o.kind === 'series') return { series: o.series, ...offset };
  if (o.kind === 'price') return { price: o.price, ...offset };
  return { value: toNumber(o.value) };
}

function operandFromDef(d) {
  if (d.series !== undefined) return newOperand({ kind: 'series', series: d.series, offset: d.offset || 0 });
  if (d.price !== undefined) return newOperand({ kind: 'price', price: d.price, offset: d.offset || 0 });
  return newOperand({ kind: 'value', value: d.value });
}

const isComparison = (r) => r && typeof r === 'object' && r.op !== undefined && r.all === undefined && r.any === undefined;
const rowToDef = (row) => ({ op: row.op, left: operandToDef(row.left), right: operandToDef(row.right) });
const rowFromDef = (r) => ({ left: operandFromDef(r.left), op: r.op, right: operandFromDef(r.right) });

/** Rule object -> editable group. Nested groups cannot be edited row by row; they are kept in `raw`. */
export function groupFromRule(rule) {
  if (!rule) return newGroup();
  if (isComparison(rule)) return { mode: 'all', rows: [rowFromDef(rule)] };
  const key = Array.isArray(rule.all) ? 'all' : 'any';
  const kids = rule[key] || [];
  if (kids.every(isComparison)) return { mode: key, rows: kids.map(rowFromDef) };
  return { mode: key, rows: [], raw: rule };
}

/** Editable group -> rule object (null when there is no condition yet). */
export function groupToRule(group) {
  if (group.raw) return group.raw;
  if (!group.rows.length) return null;
  if (group.rows.length === 1) return rowToDef(group.rows[0]);
  return { [group.mode]: group.rows.map(rowToDef) };
}

/** Builder state -> StrategyDef. Fields are NOT cleaned: validation reports bad numbers. */
export function stateToStrategy(state) {
  const strategy = {
    id: 'builder_draft',
    name: (state.name || '').trim(),
    category: 'Custom',
    description: (state.description || '').trim(),
    author: 'User',
    timeframe: state.interval,
    period: state.period,
    supports: null,
    indicators: state.indicators.map((i) => ({ alias: i.alias, id: i.id, params: toParamObject(i) })),
    entry: groupToRule(state.entry),
    exit: groupToRule(state.exit),
    defaults: {
      initialCapital: toNumber(state.defaults.initialCapital),
      positionPct: toNumber(state.defaults.positionPct),
      feePct: toNumber(state.defaults.feePct),
      slippagePct: toNumber(state.defaults.slippagePct),
    },
  };
  if (state.stopEnabled) strategy.stop = { type: state.stop.type, value: toNumber(state.stop.value) };
  return strategy;
}

/** Param values as numbers (select params keep their value). */
function toParamObject(inst) {
  const def = getIndicatorDef(inst.id);
  const out = {};
  for (const [key, value] of Object.entries(inst.params || {})) {
    const spec = def?.params.find((p) => p.key === key);
    out[key] = spec && spec.type === 'select' ? value : toNumber(value);
  }
  return out;
}

/** Old presets stored legacy ids (ema20, sma50, rsi...). Map what the library supports; report the rest. */
export function legacyIndicatorsToInstances(list) {
  const out = [];
  const dropped = [];
  for (const item of Array.isArray(list) ? list : []) {
    const raw = typeof item === 'string' ? { id: item } : item || {};
    const id = getIndicatorDef(raw.id) ? raw.id : LEGACY_TO_NEW[raw.id];
    const def = id ? getIndicatorDef(id) : null;
    if (!def) { dropped.push(raw.name || raw.id || 'unknown'); continue; }
    const params = { ...defaultParams(id), ...(LEGACY_SEED_PARAMS[raw.id] || {}) };
    for (const spec of def.params) {
      const v = raw.params?.[spec.key];
      if (v === undefined) continue;
      if (spec.type === 'select') {
        const opts = (spec.options || []).map((o) => (o && typeof o === 'object' ? o.value : o));
        if (opts.includes(v)) params[spec.key] = v;
      } else if (isNum(v) && v >= spec.min && v <= spec.max && (spec.type !== 'int' || Number.isInteger(v))) params[spec.key] = v;
    }
    out.push({ alias: raw.alias && !out.some((i) => i.alias === raw.alias) ? raw.alias : nextAlias(out, id), id, params });
  }
  return { indicators: out, dropped };
}

/**
 * Saved preset or built-in StrategyDef -> builder state.
 * Presets without rules come back with their indicators and empty conditions.
 * @returns {{ state: object, dropped: string[], notice: string }}
 */
export function stateFromStrategy(source, { copy = false } = {}) {
  const isPreset = source && source.entry === undefined;
  const strategy = isPreset ? presetToStrategy(source) : source;
  let indicators;
  let dropped = [];
  if (strategy.signalsAvailable === false) {
    ({ indicators, dropped } = legacyIndicatorsToInstances(source.indicators));
  } else {
    indicators = (strategy.indicators || []).map((i) => ({ alias: i.alias, id: i.id, params: { ...defaultParams(i.id), ...(i.params || {}) } }));
  }
  const rawInterval = BUILDER_INTERVALS.includes(strategy.timeframe) ? strategy.timeframe : '1d';
  const rawPeriod = ALL_PERIODS.includes(source?.rules?.period) ? source.rules.period : strategy.period && ALL_PERIODS.includes(strategy.period) ? strategy.period : defaultPeriodFor(rawInterval);
  const tf = resolveTimeframe(indicators, { period: rawPeriod, interval: rawInterval }, 'interval');
  const interval = tf.interval;
  const period = tf.period;
  const state = newBuilderState({
    name: copy ? `${strategy.name} (copy)` : strategy.name || '',
    description: strategy.description || '',
    interval,
    period,
    indicators,
    entry: groupFromRule(strategy.entry),
    exit: groupFromRule(strategy.exit),
    stopEnabled: Boolean(strategy.stop),
    stop: strategy.stop ? { type: strategy.stop.type, value: strategy.stop.value } : { type: 'pct', value: 8 },
    defaults: { ...FALLBACK_DEFAULTS, ...(strategy.defaults || {}) },
  });
  return { state, dropped, notice: tf.notice };
}

/** Payload for createStrategyPreset / updateStrategyPreset: indicators list, timeframe and `rules`. */
export function buildPayload(state) {
  const payload = strategyToPresetPayload(stateToStrategy(state));
  payload.timeframe = state.interval;
  // No conditions at all = an indicator-only preset: stored without rules.
  payload.rules = hasNoRules(state) ? null : { ...payload.rules, period: state.period };
  return payload;
}

/** True when neither the entry nor the exit rule has any condition. */
export function hasNoRules(state) {
  return !state.entry.raw && !state.exit.raw && state.entry.rows.length === 0 && state.exit.rows.length === 0;
}

/* ------------------------------------------------------------------ editing helpers */

export function addIndicatorToState(state, id) {
  const def = getIndicatorDef(id);
  if (!def) return state;
  const inst = { alias: nextAlias(state.indicators, id), id, params: defaultParams(id) };
  return { ...state, indicators: [...state.indicators, inst] };
}

/** Removes an indicator and resets every operand that used it to the close price. Returns the number of reset operands. */
export function removeIndicatorFromState(state, alias) {
  let reset = 0;
  const fix = (o) => {
    if (o.kind === 'series' && o.series.split('.')[0] === alias) { reset++; return newOperand({ kind: 'price', price: 'close' }); }
    return o;
  };
  const fixGroup = (g) => (g.raw ? g : { ...g, rows: g.rows.map((r) => ({ ...r, left: fix(r.left), right: fix(r.right) })) });
  const next = { ...state, indicators: state.indicators.filter((i) => i.alias !== alias), entry: fixGroup(state.entry), exit: fixGroup(state.exit) };
  if (state.stopEnabled && state.stop.type === 'atr' && !next.indicators.some((i) => i.id === 'atr')) next.stopEnabled = false;
  return { state: next, reset };
}

const ALIAS_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function renameInRule(rule, from, to) {
  if (!rule || typeof rule !== 'object') return rule;
  if (Array.isArray(rule.all)) return { all: rule.all.map((r) => renameInRule(r, from, to)) };
  if (Array.isArray(rule.any)) return { any: rule.any.map((r) => renameInRule(r, from, to)) };
  const fix = (o) => (typeof o?.series === 'string' && o.series.startsWith(`${from}.`) ? { ...o, series: `${to}.${o.series.slice(from.length + 1)}` } : o);
  return { ...rule, left: fix(rule.left), right: fix(rule.right) };
}

/** Renames an indicator alias everywhere it is used. Returns { state } or { error }. */
export function renameAlias(state, from, to) {
  const next = String(to || '').trim();
  if (next === from) return { state };
  if (!ALIAS_RE.test(next)) return { error: 'Use letters, digits and underscores, starting with a letter or underscore.' };
  if (state.indicators.some((i) => i.alias === next)) return { error: `"${next}" is already used by another indicator.` };
  const fixOperand = (o) => (o.kind === 'series' && o.series.startsWith(`${from}.`) ? { ...o, series: `${next}.${o.series.slice(from.length + 1)}` } : o);
  const fixGroup = (g) => (g.raw
    ? { ...g, raw: renameInRule(g.raw, from, next) }
    : { ...g, rows: g.rows.map((r) => ({ ...r, left: fixOperand(r.left), right: fixOperand(r.right) })) });
  return {
    state: {
      ...state,
      indicators: state.indicators.map((i) => (i.alias === from ? { ...i, alias: next } : i)),
      entry: fixGroup(state.entry),
      exit: fixGroup(state.exit),
    },
  };
}

/** An ATR stop needs an ATR indicator; add one when missing. */
export function ensureAtrIndicator(state) {
  return state.indicators.some((i) => i.id === 'atr') ? state : addIndicatorToState(state, 'atr');
}

/* ------------------------------------------------------------------ timeframe constraints */

const itemFor = (inst) => {
  const def = getIndicatorDef(inst.id);
  return def ? { id: def.id, name: def.shortName || def.name, supports: def.supports || null } : null;
};

/** Combined supports of the indicator instances in the builder (null = no restriction). */
export function combinedFor(indicators) {
  return combineSupports((indicators || []).map(itemFor).filter(Boolean));
}

/** Plain-language reason, e.g. "VWAP resets every trading day, so it only works on intraday intervals." */
export function reasonFor(combined) {
  if (!combined?.notes?.length) return 'Not supported by one of the selected indicators';
  return combined.notes.map((n) => n.text).join(' ');
}

export function intervalOptions(indicators) {
  const c = combinedFor(indicators);
  return BUILDER_INTERVALS.map((id) => {
    const allowed = isIntervalAllowed(c, id);
    return { id, label: intervalLabel(id), disabled: !allowed, reason: allowed ? '' : reasonFor(c) };
  });
}

export function periodOptions(indicators) {
  const c = combinedFor(indicators);
  return BUILDER_PERIODS.map((id) => {
    const allowed = isPeriodAllowed(c, id);
    return { id, label: periodLabel(id), disabled: !allowed, reason: allowed ? '' : reasonFor(c) };
  });
}

/** Can this indicator be added with the chosen timeframe? { ok, reason }. */
export function indicatorAvailability(def, timeframe) {
  const c = combineSupports([{ id: def.id, name: def.shortName || def.name, supports: def.supports || null }]);
  if (!c) return { ok: true, reason: '' };
  const ok = isIntervalAllowed(c, timeframe.interval) && isPeriodAllowed(c, timeframe.period);
  return { ok, reason: ok ? '' : reasonFor(c) };
}

/** Indicator catalogue grouped by category with availability for the current timeframe. */
export function indicatorCatalog(timeframe, query = '') {
  const q = query.trim().toLowerCase();
  const groups = new Map();
  for (const def of INDICATORS) {
    if (q && !`${def.name} ${def.shortName} ${def.id} ${def.category}`.toLowerCase().includes(q)) continue;
    const { ok, reason } = indicatorAvailability(def, timeframe);
    if (!groups.has(def.category)) groups.set(def.category, []);
    groups.get(def.category).push({ def, disabled: !ok, reason });
  }
  return [...groups.entries()].map(([category, items]) => ({ category, items }));
}

/**
 * Makes {period, interval} valid for the indicator set.
 * `changed` says which control the user just touched, so we keep THAT choice and adjust the other one.
 */
export function resolveTimeframe(indicators, current, changed = 'interval') {
  const c = combinedFor(indicators);
  if (isComboAllowed(c, current.period, current.interval)) return { ...current, adjusted: false, notice: '' };

  let next = null;
  if (changed === 'interval' && isIntervalAllowed(c, current.interval)) {
    const idx = Math.max(0, ALL_PERIODS.indexOf(current.period));
    for (let d = 0; d < ALL_PERIODS.length && !next; d++) {
      for (const j of [idx + d, idx - d]) {
        const p = ALL_PERIODS[j];
        if (p && isComboAllowed(c, p, current.interval)) { next = { period: p, interval: current.interval }; break; }
      }
    }
  }
  if (!next) next = nearestValidCombo(c, current);
  if (!next) return { ...current, adjusted: false, impossible: true, notice: 'No timeframe works for all selected indicators.' };

  const why = !isIntervalAllowed(c, current.interval) || !isPeriodAllowed(c, current.period)
    ? reasonFor(c)
    : `${intervalLabel(current.interval)} data is not available for the ${periodLabel(current.period)} range.`;
  return { ...next, adjusted: true, notice: `Timeframe changed to ${intervalLabel(next.interval)} over ${periodLabel(next.period)}. ${why}` };
}

/** Short label for a combined restriction: "Any timeframe", "Intraday only", "Daily and longer" or the exact list. */
export function describeSupports(combined) {
  const parts = [];
  if (!combined || !combined.intervals) parts.push('Any timeframe');
  else {
    const list = ALL_INTERVALS_ORDER.filter((i) => combined.intervals.has(i));
    const coversAll = (set) => set.every((i) => combined.intervals.has(i));
    if (list.length && list.every(isIntradayInterval) && coversAll(BUILDER_INTERVALS.filter(isIntradayInterval))) parts.push('Intraday only');
    else if (list.length && list.every((i) => DAILY_PLUS_INTERVALS.includes(i)) && coversAll(DAILY_PLUS_INTERVALS)) parts.push('Daily and longer');
    else parts.push(list.map(intervalLabel).join(', ') || 'No timeframe');
  }
  return parts[0];
}
const ALL_INTERVALS_ORDER = ['1s', '2s', '3s', '5s', '15s', '30s', ...BUILDER_INTERVALS];

/** Everything the card badge needs: { label, note, minBars, restricted }. */
export function supportsSummary(strategy) {
  const c = strategySupports(strategy);
  return {
    label: describeSupports(c),
    note: c?.notes?.map((n) => n.text).join(' ') || '',
    minBars: c?.minBars || 0,
    restricted: Boolean(c && (c.intervals || c.periods)),
  };
}

/** Chips for the active restrictions in the builder: [{ key, text }]. Empty when nothing is restricted. */
export function restrictionChips(indicators) {
  const c = combinedFor(indicators);
  if (!c) return [];
  const chips = [];
  if (c.intervals) chips.push({ key: 'intervals', text: describeSupports(c) });
  if (c.periods) chips.push({ key: 'periods', text: `Ranges: ${[...c.periods].map(periodLabel).join(', ')}` });
  if (c.minBars) chips.push({ key: 'minBars', text: `Needs ${c.minBars}+ bars` });
  return chips;
}

/**
 * Which symbol data a quick backtest should load: the strategy's own timeframe when it has one that
 * suits it, otherwise a daily range (or an intraday range for intraday-only strategies).
 */
export function backtestRequestFor(strategy) {
  const c = strategySupports(strategy);
  const own = strategy?.timeframe && BUILDER_INTERVALS.includes(strategy.timeframe) ? strategy.timeframe : null;
  if (own) {
    const period = ALL_PERIODS.includes(strategy.period) ? strategy.period : defaultPeriodFor(own);
    if (isComboAllowed(c, period, own)) return { period, interval: own };
  }
  const long = (c?.minBars || 0) >= 100;
  const candidates = [
    ...(long ? [['2y', '1d']] : []),
    ['1y', '1d'],
    ['5d', '5m'],
    ['5d', '15m'],
    ['1mo', '1h'],
  ];
  for (const [period, interval] of candidates) if (isComboAllowed(c, period, interval)) return { period, interval };
  return nearestValidCombo(c, { period: '1y', interval: '1d' }) || { period: '1y', interval: '1d' };
}

/* ------------------------------------------------------------------ cards and apply-to-chart */

const safeDescribe = (strategy) => {
  try {
    return describeStrategy(strategy);
  } catch {
    return { entryText: '', exitText: '', stopText: '', indicatorLines: [] };
  }
};

/**
 * Everything a strategy card shows, for a built-in StrategyDef or a saved preset (with or without rules).
 * @returns {{ id: string, name: string, description: string, category: string, strategy: object, hasRules: boolean,
 *             text: object, supports: object, dropped: string[], timeframe: string|null }}
 */
export function cardModel(item) {
  const isPreset = item && item.entry === undefined;
  let strategy = isPreset ? presetToStrategy(item) : item;
  let dropped = [];
  if (isPreset && item.rules?.period && ALL_PERIODS.includes(item.rules.period)) strategy = { ...strategy, period: item.rules.period };
  if (strategy.signalsAvailable === false) {
    const legacy = legacyIndicatorsToInstances(item.indicators);
    dropped = legacy.dropped;
    strategy = { ...strategy, indicators: legacy.indicators };
  }
  const hasRules = Boolean(strategy.entry && strategy.exit) && strategy.signalsAvailable !== false;
  return {
    id: isPreset ? String(item.id) : strategy.id,
    name: strategy.name,
    description: strategy.description || '',
    category: hasRules ? strategy.category || 'Custom' : 'Indicator preset',
    strategy,
    hasRules,
    text: safeDescribe(strategy),
    supports: supportsSummary(strategy),
    dropped,
    timeframe: strategy.timeframe || null,
  };
}

/**
 * Arguments for onApplyToChart(indicatorMap, timeframe, strategyDef).
 * The first two keep the original call shape working; the third is the StrategyDef when the item has rules.
 */
export function applyArgsFor(item) {
  const model = cardModel(item);
  const source = item && item.entry === undefined ? item : null;
  const legacyList = source && !model.hasRules ? source.indicators : null;
  const indicatorMap = {};
  if (legacyList) {
    for (const ind of legacyList) {
      const id = typeof ind === 'string' ? ind : ind?.id;
      if (id) indicatorMap[id] = true;
    }
  } else {
    for (const inst of model.strategy.indicators || []) indicatorMap[inst.id] = true;
  }
  let timeframe = model.timeframe;
  if (!timeframe && model.supports.restricted) timeframe = backtestRequestFor(model.strategy).interval;
  return { indicatorMap, timeframe: timeframe || null, strategyDef: model.hasRules ? model.strategy : undefined };
}

/* ------------------------------------------------------------------ validation */

const ROW_RE = /^(entry|exit)(?:\.(?:all|any)\[(\d+)\])?(?:\.(left|right))?: (.*)$/;

/** Maps one validateStrategy() message to { scope, index?, side?, message }. */
export function parseValidationError(msg) {
  if (msg === 'entry rule is missing') return { scope: 'entry', message: 'Add at least one entry condition.' };
  if (msg === 'exit rule is missing') return { scope: 'exit', message: 'Add at least one exit condition.' };
  let m = /^indicators\[(\d+)\]: (.*)$/.exec(msg);
  if (m) return { scope: 'indicator', index: Number(m[1]), message: m[2] };
  m = ROW_RE.exec(msg);
  if (m) {
    const index = m[2] === undefined ? 0 : Number(m[2]);
    return { scope: m[1], index, side: m[3] || null, message: m[4] };
  }
  m = /^stop: (.*)$/.exec(msg);
  if (m) return { scope: 'stop', message: m[1] };
  m = /^defaults\.(\w+) (.*)$/.exec(msg);
  if (m) return { scope: 'defaults', field: m[1], message: `${m[1]} ${m[2]}` };
  return { scope: 'general', message: msg };
}

/**
 * Validates builder state.
 * llowIndicatorOnly accepts a strategy without any condition (an old indicator preset being edited).
 * @returns {{ ok: boolean, errors: Array<{scope, index?, side?, message}>, strategy: object, messages: string[], indicatorOnly: boolean }}
 */
export function validateBuilderState(state, { allowIndicatorOnly = false } = {}) {
  const indicatorOnly = allowIndicatorOnly && hasNoRules(state);
  const strategy = stateToStrategy(state);
  const errors = [];
  if (!strategy.name) errors.push({ scope: 'name', message: 'Name is required.' });
  else if (strategy.name.length > 100) errors.push({ scope: 'name', message: 'Name must be 100 characters or fewer.' });
  if (strategy.description.length > 500) errors.push({ scope: 'description', message: 'Description must be 500 characters or fewer.' });

  const result = validateStrategy(strategy);
  for (const msg of result.errors) {
    if (indicatorOnly && (msg === 'entry rule is missing' || msg === 'exit rule is missing')) continue;
    errors.push(parseValidationError(msg));
  }

  const c = combinedFor(state.indicators);
  if (!isComboAllowed(c, state.period, state.interval)) {
    errors.push({ scope: 'timeframe', message: `${intervalLabel(state.interval)} over ${periodLabel(state.period)} is not valid for the selected indicators. ${reasonFor(c)}`.trim() });
  }
  const messages = errors.map(formatError);
  return { ok: errors.length === 0, errors, strategy, messages, indicatorOnly };
}

export function formatError(e) {
  if (e.scope === 'entry' || e.scope === 'exit') {
    if (e.index === undefined) return e.message;
    return `${e.scope === 'entry' ? 'Entry' : 'Exit'} condition ${e.index + 1}${e.side ? ` (${e.side} side)` : ''}: ${e.message}`;
  }
  if (e.scope === 'indicator') return `Indicator ${e.index + 1}: ${e.message}`;
  if (e.scope === 'stop') return `Stop: ${e.message}`;
  if (e.scope === 'defaults') return `Backtest settings: ${e.message}`;
  return e.message;
}

/** Errors for one scope (and optionally one row/indicator index). */
export const errorsFor = (errors, scope, index) => errors.filter((e) => e.scope === scope && (index === undefined || e.index === index));

/** Plain-English preview of a group, generated from the same rule object that will run. "" when empty. */
export function previewGroup(state, which) {
  const strategy = stateToStrategy(state);
  const rule = strategy[which];
  if (!rule) return '';
  try {
    const text = describeRule(rule, strategy);
    return text ? `${which === 'entry' ? 'Buy' : 'Sell'} when ${text}` : '';
  } catch {
    return '';
  }
}
