import { BUILTIN_STRATEGIES } from './builtin.js';

export { evaluate, evaluateAll, describeRule, describeStrategy, validateStrategy, validateRule, OPERATORS, PRICE_FIELDS } from './rules.js';
export { runStrategy, resolveStrategySeries, strategySupports, FALLBACK_DEFAULTS } from './backtest.js';
export { presetToStrategy, strategyToPresetPayload } from './userStrategies.js';

export const STRATEGIES = BUILTIN_STRATEGIES;
export const getStrategy = (id) => STRATEGIES.find((s) => s.id === id) || null;
