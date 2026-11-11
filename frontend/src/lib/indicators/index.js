/**
 * Indicator library: the single source of indicator maths for chart, summary and strategies.
 * API contract: .kiro/specs/chart-accuracy-fullscreen/contracts.md
 *
 * - Outputs are arrays with candles.length entries; `null` during warm-up. No fallbacks, no fake values.
 * - Unknown ids throw (getIndicatorDef returns null so the UI can test for support).
 * - warmupBars(id, params) = leading nulls of the PRIMARY (first) output; outputWarmups() gives every output.
 * - Ichimoku spanA/spanB/chikou arrays are NOT shifted; `displacement` on the output tells the chart where to plot them.
 */
import { TREND_ENTRIES } from './trend.js';
import { VOLATILITY_ENTRIES } from './volatility.js';
import { MOMENTUM_ENTRIES } from './momentum.js';
import { VOLUME_ENTRIES } from './volume.js';
import * as BatchVolume from './batchVolume.js';
import * as BatchTrend from './batchTrend.js';
import * as BatchMomentum from './batchMomentum.js';
import * as BatchDrawing from './batchDrawing.js';

import * as BatchTrendSystems from './batchTrendSystems.js';
const BATCHES = [BatchVolume, BatchTrend, BatchMomentum, BatchDrawing, BatchTrendSystems];
const ENTRIES = [...TREND_ENTRIES, ...VOLATILITY_ENTRIES, ...MOMENTUM_ENTRIES, ...VOLUME_ENTRIES, ...BATCHES.flatMap((b) => b.ENTRIES)];
const seen = new Set();
for (const e of ENTRIES) {
  if (seen.has(e.def.id)) throw new Error(`Duplicate indicator id "${e.def.id}"`);
  seen.add(e.def.id);
}

/** Legacy registry ids that were reviewed and removed because no standard, verifiable definition exists (id -> reason). */
export const HIDDEN_INDICATORS = Object.assign({}, ...BATCHES.map((b) => b.HIDDEN));
export const BATCH_ALIASES = Object.assign({}, ...BATCHES.map((b) => b.ALIASES));
const BY_ID = new Map(ENTRIES.map((e) => [e.def.id, e]));

export const INDICATORS = ENTRIES.map((e) => e.def);

export const getIndicatorDef = (id) => BY_ID.get(id)?.def ?? null;

function entryOrThrow(id) {
  const entry = BY_ID.get(id);
  if (!entry) throw new Error(`Unknown indicator id "${id}"`);
  return entry;
}

export function defaultParams(id) {
  const { def } = entryOrThrow(id);
  return Object.fromEntries(def.params.map((p) => [p.key, p.default]));
}

/** Fills defaults, coerces ints, clamps to min/max. Throws on non-numeric numbers or invalid select values. Unknown keys are dropped. */
export function normalizeParams(id, params = {}) {
  const { def } = entryOrThrow(id);
  const out = {};
  for (const spec of def.params) {
    const raw = params?.[spec.key];
    if (raw === undefined || raw === null || raw === '') {
      out[spec.key] = spec.default;
      continue;
    }
    if (spec.type === 'select') {
      if (!spec.options.includes(raw)) throw new Error(`Invalid value "${raw}" for ${id}.${spec.key}; expected one of ${spec.options.join(', ')}`);
      out[spec.key] = raw;
      continue;
    }
    const num = Number(raw);
    if (!Number.isFinite(num)) throw new Error(`Parameter ${id}.${spec.key} must be a number, got "${raw}"`);
    const v = spec.type === 'int' ? Math.round(num) : num;
    out[spec.key] = Math.min(spec.max, Math.max(spec.min, v));
  }
  return out;
}

function assertCandles(candles) {
  if (!Array.isArray(candles)) throw new Error('candles must be an array');
}

export function computeIndicator(id, candles, params = {}, ctx = {}) {
  const entry = entryOrThrow(id);
  assertCandles(candles);
  const p = normalizeParams(id, params);
  if (entry.def.requiresVolume) {
    const bad = candles.findIndex((c) => typeof c.volume !== 'number' || !Number.isFinite(c.volume));
    if (bad >= 0) throw new Error(`${entry.def.name} needs candle volume; candle ${bad} has none.`);
  }
  const outputs = entry.compute(candles, p, ctx || {});
  for (const o of entry.def.outputs) {
    if (!Array.isArray(outputs[o.key]) || outputs[o.key].length !== candles.length) {
      throw new Error(`Internal error: ${id}.${o.key} must have ${candles.length} entries`);
    }
  }
  return { outputs };
}

export function describeIndicator(id, params = {}) {
  return entryOrThrow(id).describe(normalizeParams(id, params));
}

/** Leading nulls per output key. */
export function outputWarmups(id, params = {}) {
  return entryOrThrow(id).warmup(normalizeParams(id, params));
}

/** Leading nulls of the primary (first) output. */
export function warmupBars(id, params = {}) {
  const entry = entryOrThrow(id);
  return entry.warmup(normalizeParams(id, params))[entry.def.outputs[0].key];
}

import { LEGACY_TO_NEW as BASE_LEGACY_TO_NEW } from './aliases.js';
export { LEGACY_SEED_PARAMS } from './aliases.js';
/** Legacy registry id -> library id (base aliases + migrated batches). */
export const LEGACY_TO_NEW = Object.freeze({ ...BASE_LEGACY_TO_NEW, ...BATCH_ALIASES });
