/**
 * Chart state: indicator instances, applied strategy, persistence/migration and timeframe constraints.
 * Pure functions (no React, no DOM) so they can be unit tested with node --test.
 *
 * Instance: { uid, id, params, visible, fromStrategy? }. `id` is a library id ('ema') or, for indicators the
 * library does not cover yet, a legacy id from indicators/registry.js (rendered by the old engine, "Beta").
 * Strategy: null | { strategyId } | { strategyDef }.
 */
import { getIndicatorDef, normalizeParams, LEGACY_TO_NEW, LEGACY_SEED_PARAMS } from './indicators/index.js';
import { combineSupports, disabledReason, isComboAllowed, nearestValidCombo } from './timeframes.js';
import { getStrategy, strategySupports } from './strategies/index.js';

export const CHART_STORAGE_KEY = 'quantpulse_chart_v2';
export const LEGACY_STORAGE_KEY = 'quantpulse_indicators';
export const CHART_STATE_VERSION = 2;

export const DEFAULT_CHART_STATE = Object.freeze({
  instances: [],
  strategy: null,
  adjusted: true,
  showVolume: true,
  candleStyle: 'candles',
});

const VOLUME_LEGACY_IDS = new Set(['Volume', 'volume', 'volume_sma20', 'Net%1Volume', 'Volume_24h']);

let counter = 0;
export function makeUid() {
  counter += 1;
  return `i${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export const isLibraryId = (id) => Boolean(getIndicatorDef(id));

/** Library id for an id typed anywhere in the app (library id, legacy id or alias), else null. */
export function resolveLibraryId(id) {
  if (!id) return null;
  if (isLibraryId(id)) return id;
  return LEGACY_TO_NEW[id] || null;
}

export function safeParams(id, params) {
  if (!isLibraryId(id)) return { ...(params || {}) };
  try {
    return normalizeParams(id, params || {});
  } catch {
    return normalizeParams(id, {});
  }
}

export function paramsKey(id, params) {
  const p = safeParams(id, params);
  return `${id}|${Object.keys(p).sort().map((k) => `${k}=${p[k]}`).join(',')}`;
}

export function createInstance(id, params, { uid, fromStrategy, visible = true } = {}) {
  const inst = { uid: uid || makeUid(), id, params: safeParams(id, params), visible };
  if (fromStrategy) inst.fromStrategy = fromStrategy;
  return inst;
}

export const strategyKey = (strategy) => (strategy ? strategy.strategyId || strategy.strategyDef?.id || null : null);

/** The StrategyDef for an applied strategy reference, or null if it cannot be resolved. */
export function resolveStrategy(strategy) {
  if (!strategy) return null;
  if (strategy.strategyDef) return strategy.strategyDef;
  return strategy.strategyId ? getStrategy(strategy.strategyId) : null;
}

/* ── Migration from the old { Indicator_Id: true } object ───────────────── */

/**
 * Converts a list of ids (legacy ids, aliases or library ids, with optional params) to instances.
 * Duplicates (same library id and params) are merged. Volume ids are reported via `showVolume`.
 */
export function entriesToInstances(entries, { makeId = makeUid } = {}) {
  const instances = [];
  const seen = new Set();
  let showVolume = false;
  for (const entry of entries) {
    const rawId = typeof entry === 'string' ? entry : entry?.id || entry?.key;
    if (!rawId) continue;
    if (VOLUME_LEGACY_IDS.has(rawId)) {
      showVolume = true;
      continue;
    }
    const libId = resolveLibraryId(rawId);
    const id = libId || rawId;
    const seed = LEGACY_SEED_PARAMS[rawId] || {};
    const explicit = typeof entry === 'object' && entry?.params ? entry.params : {};
    const params = libId ? safeParams(libId, { ...seed, ...explicit }) : { ...explicit };
    const key = paramsKey(id, params);
    if (seen.has(key)) continue;
    seen.add(key);
    instances.push({ uid: makeId(), id, params, visible: true });
  }
  return { instances, showVolume };
}

/** Old storage object -> { instances, showVolume }. Only truthy keys count. */
export function migrateLegacyIndicators(obj, opts) {
  if (!obj || typeof obj !== 'object') return { instances: [], showVolume: false };
  return entriesToInstances(Object.keys(obj).filter((k) => obj[k]), opts);
}

const PRESET_NAMES = {
  classic: ['sma', 'rsi', 'Volume'],
  volatility: ['bollinger', 'atr', 'Volume'],
  momentum: ['rsi', 'macd', 'stochastic', 'Volume'],
  trend: ['supertrend', 'ema', 'sma', 'Volume'],
};

/** Presets from the Strategies page / saved presets / account modal -> instances. */
export function presetToInstances(preset, opts) {
  if (!preset) return { instances: [], showVolume: false };
  if (typeof preset === 'string') return entriesToInstances(PRESET_NAMES[preset] || [], opts);
  if (Array.isArray(preset)) return entriesToInstances(preset, opts);
  if (preset.config) {
    let cfg = preset.config;
    if (typeof cfg === 'string') {
      try {
        cfg = JSON.parse(cfg);
      } catch {
        cfg = {};
      }
    }
    return migrateLegacyIndicators(cfg, opts);
  }
  if (Array.isArray(preset.indicators)) return entriesToInstances(preset.indicators, opts);
  return migrateLegacyIndicators(preset, opts);
}

/** `{ id: true }` view for code that still thinks in the old shape (sidebar counts, saving presets). */
export function instancesToActiveMap(instances) {
  const map = {};
  for (const inst of instances) if (inst.visible !== false) map[inst.id] = true;
  return map;
}

/* ── Persistence ───────────────────────────────────────────────────────── */

export function sanitizeLoadedState(raw) {
  const base = { ...DEFAULT_CHART_STATE, instances: [] };
  if (!raw || typeof raw !== 'object') return base;
  const instances = [];
  if (Array.isArray(raw.instances)) {
    for (const i of raw.instances) {
      if (!i || typeof i.id !== 'string') continue;
      instances.push({
        uid: typeof i.uid === 'string' && i.uid ? i.uid : makeUid(),
        id: i.id,
        params: safeParams(i.id, i.params),
        visible: i.visible !== false,
        ...(i.fromStrategy ? { fromStrategy: String(i.fromStrategy) } : {}),
      });
    }
  }
  let strategy = null;
  if (raw.strategy && typeof raw.strategy === 'object') {
    if (typeof raw.strategy.strategyId === 'string') strategy = { strategyId: raw.strategy.strategyId };
    else if (raw.strategy.strategyDef && typeof raw.strategy.strategyDef === 'object') strategy = { strategyDef: raw.strategy.strategyDef };
  }
  const candleStyle = typeof raw.candleStyle === 'string' ? raw.candleStyle : base.candleStyle;
  return {
    instances,
    strategy,
    adjusted: raw.adjusted !== false,
    showVolume: raw.showVolume !== false,
    candleStyle,
  };
}

/**
 * Loads v2 state from storage; migrates `quantpulse_indicators` once (and removes it) when v2 is absent.
 * `storage` is anything with getItem/setItem/removeItem (localStorage or a test double).
 */
export function loadChartState(storage) {
  try {
    const stored = storage.getItem(CHART_STORAGE_KEY);
    if (stored) return sanitizeLoadedState(JSON.parse(stored));
  } catch {
    // fall through to legacy migration
  }
  const state = { ...DEFAULT_CHART_STATE, instances: [] };
  try {
    const legacy = storage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const { instances } = migrateLegacyIndicators(JSON.parse(legacy));
      state.instances = instances;
      storage.setItem(CHART_STORAGE_KEY, JSON.stringify(serializeChartState(state)));
      storage.removeItem(LEGACY_STORAGE_KEY);
    }
  } catch {
    // ignore corrupt legacy data
  }
  return state;
}

export function serializeChartState(state) {
  return {
    v: CHART_STATE_VERSION,
    instances: state.instances,
    strategy: state.strategy,
    adjusted: state.adjusted,
    showVolume: state.showVolume,
    candleStyle: state.candleStyle,
  };
}

/* ── Reducer ───────────────────────────────────────────────────────────── */

const withoutStrategyInstances = (instances) => instances.filter((i) => !i.fromStrategy);

export function chartReducer(state, action) {
  switch (action.type) {
    case 'add': {
      const inst = createInstance(action.id, action.params, { uid: action.uid, fromStrategy: action.fromStrategy });
      return { ...state, instances: [...state.instances, inst] };
    }
    case 'remove':
      return { ...state, instances: state.instances.filter((i) => i.uid !== action.uid) };
    case 'removeById':
      return { ...state, instances: state.instances.filter((i) => i.id !== action.id) };
    case 'updateParams':
      return {
        ...state,
        instances: state.instances.map((i) => (i.uid === action.uid ? { ...i, params: safeParams(i.id, action.params) } : i)),
      };
    case 'toggleVisible':
      return { ...state, instances: state.instances.map((i) => (i.uid === action.uid ? { ...i, visible: i.visible === false } : i)) };
    case 'replaceInstances':
      return { ...state, instances: action.instances, strategy: null };
    case 'setStrategy': {
      // Replaces the previous strategy: its instances go, the new ones are added unless an identical one is already there.
      const key = strategyKey(action.strategy);
      const kept = withoutStrategyInstances(state.instances);
      const have = new Set(kept.map((i) => paramsKey(i.id, i.params)));
      const added = [];
      for (const spec of action.indicators || []) {
        if (!isLibraryId(spec.id)) continue;
        const k = paramsKey(spec.id, spec.params);
        if (have.has(k)) continue;
        have.add(k);
        added.push(createInstance(spec.id, spec.params, { uid: spec.uid, fromStrategy: key }));
      }
      return { ...state, strategy: action.strategy, instances: [...kept, ...added] };
    }
    case 'removeStrategy':
      return { ...state, strategy: null, instances: withoutStrategyInstances(state.instances) };
    case 'resetAll':
      return { ...state, strategy: null, instances: [] };
    case 'set': {
      const patch = { ...action };
      delete patch.type;
      return { ...state, ...patch };
    }
    default:
      return state;
  }
}

/* ── Timeframe restrictions ────────────────────────────────────────────── */

/** `supports` carriers for everything applied (visible indicators + the strategy). */
export function restrictionItems(instances, strategy) {
  const items = [];
  for (const inst of instances || []) {
    if (inst.visible === false) continue;
    const def = getIndicatorDef(inst.id);
    if (def) items.push({ id: inst.uid, name: def.shortName || def.name, supports: def.supports });
  }
  const strategyDef = resolveStrategy(strategy);
  if (strategyDef) items.push({ id: strategyDef.id, name: strategyDef.name, supports: strategySupports(strategyDef) });
  return items;
}

/** combineSupports() with duplicate notes (same indicator added twice, strategy + its indicators) removed. */
export function getRestrictions(instances, strategy) {
  return dedupeNotes(combineSupports(restrictionItems(instances, strategy)));
}

function dedupeNotes(combined) {
  if (!combined) return combined;
  const seen = new Set();
  const notes = [];
  for (const n of combined.notes) {
    const k = n.text;
    if (seen.has(k)) continue;
    seen.add(k);
    notes.push(n);
  }
  return { ...combined, notes };
}

/** Short chip text, e.g. "VWAP resets every trading day, so it only works on intraday intervals." */
export function restrictionSummary(combined) {
  if (!combined?.notes?.length) return '';
  return combined.notes.map((n) => n.text.replace(/\.$/, '')).join('; ');
}

/**
 * Can `newItems` be added while keeping the timeframe? Returns
 *  { ok: true, combo, changed }  - combo is the (possibly adjusted) period/interval to use
 *  { ok: false, reason }         - restrictions conflict, nothing can satisfy them
 */
export function planAddition(existingItems, newItems, combo) {
  const combined = dedupeNotes(combineSupports([...existingItems, ...newItems]));
  if (isComboAllowed(combined, combo.period, combo.interval)) return { ok: true, combo, changed: false, combined };
  const next = nearestValidCombo(combined, combo);
  if (!next) return { ok: false, reason: disabledReason(combined), combined };
  return { ok: true, combo: next, changed: next.period !== combo.period || next.interval !== combo.interval, combined };
}

/** Reason an indicator cannot be added at the current timeframe, or null if it can. */
export function indicatorBlockReason(id, instances, strategy, combo) {
  const def = getIndicatorDef(id);
  if (!def || !def.supports) return null;
  const items = restrictionItems(instances, strategy);
  const withNew = dedupeNotes(combineSupports([...items, { id: `new:${id}`, name: def.shortName || def.name, supports: def.supports }]));
  if (isComboAllowed(withNew, combo.period, combo.interval)) return null;
  return def.supports.note || disabledReason(withNew);
}

/** Which indicators a strategy needs, as { id, params } (legacy ids from saved presets are mapped to the library). */
export function strategyIndicatorSpecs(strategyDef) {
  const specs = [];
  for (const i of strategyDef?.indicators || []) {
    const id = resolveLibraryId(i.id);
    if (!id) continue;
    specs.push({ id, params: safeParams(id, { ...(LEGACY_SEED_PARAMS[i.id] || {}), ...(i.params || {}) }) });
  }
  return specs;
}
/** "Showing 1D / 5m" style text for toasts. */
export function describeCombo(combo) {
  return `${String(combo.period).toUpperCase()} / ${combo.interval}`;
}
