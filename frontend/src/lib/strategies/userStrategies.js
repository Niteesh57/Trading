/** Conversion between saved user presets and StrategyDef objects. */
import { FALLBACK_DEFAULTS } from './backtest.js';

const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));

function normalizeIndicators(list) {
  const used = new Set();
  return (Array.isArray(list) ? list : []).map((item, k) => {
    const raw = typeof item === 'string' ? { id: item } : item || {};
    let alias = typeof raw.alias === 'string' && raw.alias ? raw.alias : `${String(raw.id).replace(/[^A-Za-z0-9_]/g, '_')}_${k + 1}`;
    while (used.has(alias)) alias += '_';
    used.add(alias);
    return { alias, id: raw.id, params: clone(raw.params) || {} };
  });
}

/** Saved preset -> StrategyDef. Presets without rules cannot produce signals. */
export function presetToStrategy(preset) {
  const rules = preset?.rules;
  const base = {
    id: String(preset?.id ?? '').startsWith('user_') ? String(preset.id) : `user_${preset?.id}`,
    name: preset?.name || 'Untitled strategy',
    category: 'Custom',
    description: preset?.description || '',
    author: 'User',
    timeframe: preset?.timeframe || null,
    supports: clone(rules?.supports) || null,
    defaults: { ...FALLBACK_DEFAULTS, ...(clone(rules?.defaults) || {}) },
  };
  if (rules && rules.entry && rules.exit) {
    return {
      ...base,
      indicators: clone(rules.indicators) || normalizeIndicators(preset.indicators),
      entry: clone(rules.entry),
      exit: clone(rules.exit),
      ...(rules.stop ? { stop: clone(rules.stop) } : {}),
    };
  }
  return { ...base, indicators: normalizeIndicators(preset?.indicators), entry: null, exit: null, signalsAvailable: false };
}

/** StrategyDef (from the builder) -> payload to persist as a preset. */
export function strategyToPresetPayload(strategy) {
  return {
    name: strategy.name,
    description: strategy.description || '',
    timeframe: strategy.timeframe || null,
    indicators: (strategy.indicators || []).map((i) => ({ alias: i.alias, id: i.id, params: clone(i.params) || {} })),
    rules: {
      indicators: clone(strategy.indicators) || [],
      entry: clone(strategy.entry),
      exit: clone(strategy.exit),
      ...(strategy.stop ? { stop: clone(strategy.stop) } : {}),
      ...(strategy.defaults ? { defaults: clone(strategy.defaults) } : {}),
      ...(strategy.supports ? { supports: clone(strategy.supports) } : {}),
    },
  };
}
