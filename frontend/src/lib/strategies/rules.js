/**
 * Strategy rule engine: evaluation, English description and validation.
 * Pure functions, no DOM/React. Indicator access goes through `resolveLib(ctx)` so tests (and the
 * builder) can inject their own functions; the default is the shared indicator library.
 */
import * as indicatorLib from '../indicators/index.js';

export const OPERATORS = ['gt', 'gte', 'lt', 'lte', 'crossover', 'crossunder'];
export const PRICE_FIELDS = ['open', 'high', 'low', 'close', 'volume'];
export const MAX_OFFSET = 500;
const ALIAS_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Indicator functions, overridable via ctx (`compute`, `getIndicatorDef`, `describeIndicator`, ...). */
export function resolveLib(ctx = {}) {
  return {
    getIndicatorDef: ctx.getIndicatorDef || indicatorLib.getIndicatorDef,
    describeIndicator: ctx.describeIndicator || indicatorLib.describeIndicator,
    warmupBars: ctx.warmupBars || indicatorLib.warmupBars,
    defaultParams: ctx.defaultParams || indicatorLib.defaultParams,
    compute: ctx.compute || indicatorLib.computeIndicator,
  };
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

/* ------------------------------------------------------------------ evaluation */

/** Value of an operand at bar `i` (looking back `offset` bars). null while undefined / warming up. */
export function operandAt(operand, i, env) {
  const j = i - (operand.offset || 0);
  if (j < 0) return null;
  if (operand.series !== undefined) {
    const dot = operand.series.indexOf('.');
    const v = env.series?.[operand.series.slice(0, dot)]?.[operand.series.slice(dot + 1)]?.[j];
    return isNum(v) ? v : null;
  }
  if (operand.price !== undefined) {
    const v = env.candles?.[j]?.[operand.price];
    return isNum(v) ? v : null;
  }
  return isNum(operand.value) ? operand.value : null;
}

/**
 * Evaluates `rule` on the close of bar `i`.
 * env = { candles, series: { alias: { outputKey: (number|null)[] } } }.
 * A comparison involving a null (warm-up) value is false.
 */
export function evaluate(rule, env, i) {
  if (!rule) return false;
  if (Array.isArray(rule.all)) return rule.all.length > 0 && rule.all.every((r) => evaluate(r, env, i));
  if (Array.isArray(rule.any)) return rule.any.some((r) => evaluate(r, env, i));
  const a = operandAt(rule.left, i, env);
  const b = operandAt(rule.right, i, env);
  if (a === null || b === null) return false;
  switch (rule.op) {
    case 'gt': return a > b;
    case 'gte': return a >= b;
    case 'lt': return a < b;
    case 'lte': return a <= b;
    case 'crossover':
    case 'crossunder': {
      if (i < 1) return false;
      const pa = operandAt(rule.left, i - 1, env);
      const pb = operandAt(rule.right, i - 1, env);
      if (pa === null || pb === null) return false;
      return rule.op === 'crossover' ? pa <= pb && a > b : pa >= pb && a < b;
    }
    default: return false;
  }
}

/** boolean[] with the rule result for every bar. */
export function evaluateAll(rule, env) {
  const n = env.candles.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = evaluate(rule, env, i);
  return out;
}

/* ------------------------------------------------------------------ description */

const OP_TEXT = {
  gt: 'is above',
  gte: 'is at or above',
  lt: 'is below',
  lte: 'is at or below',
  crossover: 'crosses above',
  crossunder: 'crosses below',
};

/** "EMA(9) of close" -> "EMA(9)"; other sources keep their suffix. */
export function indicatorLabel(inst, lib) {
  return String(lib.describeIndicator(inst.id, inst.params || {})).replace(/ (of|on) close$/i, '');
}

function operandText(op, ctx) {
  let text;
  if (op.series !== undefined) {
    const [alias, key] = op.series.split('.');
    const inst = ctx.instances[alias];
    if (!inst) text = op.series;
    else {
      text = indicatorLabel(inst, ctx.lib);
      const def = ctx.lib.getIndicatorDef(inst.id);
      if (def && def.outputs.length > 1) {
        const out = def.outputs.find((o) => o.key === key);
        text += ` ${String(out?.label || key).toLowerCase()}`;
      }
    }
  } else if (op.price !== undefined) text = op.price;
  else text = String(op.value);
  const off = op.offset || 0;
  return off > 0 ? `${text} ${off} bar${off > 1 ? 's' : ''} ago` : text;
}

function ruleText(rule, ctx, nested = false) {
  if (Array.isArray(rule.all) || Array.isArray(rule.any)) {
    const isAll = Array.isArray(rule.all);
    const parts = (isAll ? rule.all : rule.any).map((r) => ruleText(r, ctx, true));
    const joined = parts.join(isAll ? ' and ' : ' or ');
    return nested && parts.length > 1 ? `(${joined})` : joined;
  }
  return `${operandText(rule.left, ctx)} ${OP_TEXT[rule.op] || rule.op} ${operandText(rule.right, ctx)}`;
}

/** English text of a rule, generated from the rule object that is executed. */
export function describeRule(rule, strategy, ctx = {}) {
  if (!rule) return '';
  const lib = resolveLib(ctx);
  const instances = {};
  for (const inst of strategy?.indicators || []) instances[inst.alias] = inst;
  return ruleText(rule, { lib, instances });
}

export function describeStop(stop) {
  if (!stop) return '';
  return stop.type === 'atr'
    ? `Protective stop ${stop.value} × ATR below the entry price`
    : `Protective stop ${stop.value}% below the entry price`;
}

/** Read the operands that actually satisfied the rule on this signal bar, including both sides of a cross. */
export function signalConditions(rule, strategy, env, index, ctx) {
  const names = { lib: resolveLib(ctx), instances: Object.fromEntries(strategy.indicators.map(i => [i.alias, i])) };
  const rows = [];
  function visit(node) {
    if (rows.length >= 6 || !evaluate(node, env, index)) return;
    const children = node.all || node.any;
    if (children) { children.forEach(visit); return; }
    const row = { op: node.op, left: operandText(node.left, names).slice(0, 180), right: operandText(node.right, names).slice(0, 180),
      left_value: operandAt(node.left, index, env), right_value: operandAt(node.right, index, env) };
    if (node.op === 'crossover' || node.op === 'crossunder') {
      row.previous_left = operandAt(node.left, index - 1, env);
      row.previous_right = operandAt(node.right, index - 1, env);
    }
    rows.push(row);
  }
  visit(rule);
  return rows;
}

/* ------------------------------------------------------------------ validation */

function paramErrors(inst, def, prefix) {
  const errors = [];
  const params = inst.params || {};
  for (const [key, value] of Object.entries(params)) {
    const p = def.params.find((x) => x.key === key);
    if (!p) { errors.push(`${prefix}: unknown parameter "${key}" for ${def.id}`); continue; }
    if (p.type === 'select') {
      const opts = (p.options || []).map((o) => (o && typeof o === 'object' ? o.value : o));
      if (!opts.includes(value)) errors.push(`${prefix}: "${key}" must be one of ${opts.join(', ')}`);
      continue;
    }
    if (!isNum(value)) { errors.push(`${prefix}: "${key}" must be a number`); continue; }
    if (p.type === 'int' && !Number.isInteger(value)) errors.push(`${prefix}: "${key}" must be a whole number`);
    if (isNum(p.min) && value < p.min) errors.push(`${prefix}: "${key}" must be at least ${p.min}`);
    if (isNum(p.max) && value > p.max) errors.push(`${prefix}: "${key}" must be at most ${p.max}`);
  }
  return errors;
}

function operandErrors(op, where, aliases, lib) {
  if (!op || typeof op !== 'object') return [`${where}: operand missing`];
  const kinds = ['series', 'price', 'value'].filter((k) => op[k] !== undefined);
  if (kinds.length !== 1) return [`${where}: operand needs exactly one of series, price or value`];
  const errors = [];
  if (op.offset !== undefined && (!Number.isInteger(op.offset) || op.offset < 0 || op.offset > MAX_OFFSET)) {
    errors.push(`${where}: offset must be a whole number between 0 and ${MAX_OFFSET}`);
  }
  if (op.series !== undefined) {
    const m = typeof op.series === 'string' ? op.series.split('.') : [];
    if (m.length !== 2) return [...errors, `${where}: series must look like "alias.output"`];
    const inst = aliases[m[0]];
    if (!inst) return [...errors, `${where}: unknown indicator alias "${m[0]}"`];
    const def = lib.getIndicatorDef(inst.id);
    if (def && !def.outputs.some((o) => o.key === m[1])) errors.push(`${where}: ${inst.id} has no output "${m[1]}"`);
  } else if (op.price !== undefined) {
    if (!PRICE_FIELDS.includes(op.price)) errors.push(`${where}: unknown price field "${op.price}"`);
  } else if (!isNum(op.value)) errors.push(`${where}: value must be a finite number`);
  return errors;
}

/** Validates one rule tree; `aliases` maps alias -> indicator instance. */
export function validateRule(rule, where, aliases, lib, depth = 0) {
  if (!rule || typeof rule !== 'object') return [`${where}: rule missing`];
  if (depth > 8) return [`${where}: rules are nested too deeply`];
  if (rule.all !== undefined || rule.any !== undefined) {
    const key = rule.all !== undefined ? 'all' : 'any';
    if (rule.all !== undefined && rule.any !== undefined) return [`${where}: use either all or any, not both`];
    if (!Array.isArray(rule[key]) || rule[key].length === 0) return [`${where}: "${key}" needs at least one condition`];
    return rule[key].flatMap((r, k) => validateRule(r, `${where}.${key}[${k}]`, aliases, lib, depth + 1));
  }
  if (!OPERATORS.includes(rule.op)) return [`${where}: unknown operator "${rule.op}"`];
  return [
    ...operandErrors(rule.left, `${where}.left`, aliases, lib),
    ...operandErrors(rule.right, `${where}.right`, aliases, lib),
  ];
}

/** Validates a full strategy definition. Used by the builder and before every backtest. */
export function validateStrategy(strategy, ctx = {}) {
  const lib = resolveLib(ctx);
  const errors = [];
  if (!strategy || typeof strategy !== 'object') return { ok: false, errors: ['Strategy is missing'] };

  const aliases = {};
  const list = Array.isArray(strategy.indicators) ? strategy.indicators : [];
  if (!Array.isArray(strategy.indicators)) errors.push('indicators must be a list');
  list.forEach((inst, k) => {
    const prefix = `indicators[${k}]`;
    if (!inst || typeof inst.alias !== 'string' || !ALIAS_RE.test(inst.alias)) {
      errors.push(`${prefix}: alias must be a name made of letters, digits and underscores`);
      return;
    }
    if (aliases[inst.alias]) errors.push(`${prefix}: duplicate alias "${inst.alias}"`);
    aliases[inst.alias] = inst;
    const def = lib.getIndicatorDef(inst.id);
    if (!def) { errors.push(`${prefix}: unknown indicator "${inst.id}"`); return; }
    errors.push(...paramErrors(inst, def, prefix));
  });

  if (!strategy.entry) errors.push('entry rule is missing');
  else errors.push(...validateRule(strategy.entry, 'entry', aliases, lib));
  if (!strategy.exit) errors.push('exit rule is missing');
  else errors.push(...validateRule(strategy.exit, 'exit', aliases, lib));

  if (strategy.stop) {
    const { type, value } = strategy.stop;
    if (type !== 'pct' && type !== 'atr') errors.push(`stop: unknown type "${type}"`);
    else if (!isNum(value) || value <= 0) errors.push('stop: value must be a positive number');
    else if (type === 'pct' && value >= 100) errors.push('stop: percentage must be below 100');
    else if (type === 'atr' && !list.some((i) => i?.id === 'atr')) errors.push('stop: an ATR stop needs an "atr" indicator in the strategy');
  }

  const d = strategy.defaults;
  if (d) {
    for (const key of ['initialCapital', 'positionPct', 'feePct', 'slippagePct']) {
      if (d[key] !== undefined && (!isNum(d[key]) || d[key] < 0)) errors.push(`defaults.${key} must be a number >= 0`);
    }
    if (d.initialCapital !== undefined && d.initialCapital <= 0) errors.push('defaults.initialCapital must be above 0');
    if (d.positionPct !== undefined && (d.positionPct <= 0 || d.positionPct > 100)) errors.push('defaults.positionPct must be in (0, 100]');
  }
  return { ok: errors.length === 0, errors };
}

/** { entryText, exitText, stopText, indicatorLines } generated from the executed rule objects. */
export function describeStrategy(strategy, ctx = {}) {
  const lib = resolveLib(ctx);
  const entry = strategy?.entry ? describeRule(strategy.entry, strategy, ctx) : '';
  const exit = strategy?.exit ? describeRule(strategy.exit, strategy, ctx) : '';
  return {
    entryText: entry ? `Buy when ${entry}` : '',
    exitText: exit ? `Sell when ${exit}` : '',
    stopText: describeStop(strategy?.stop),
    indicatorLines: (strategy?.indicators || []).map((inst) => `${inst.alias} = ${lib.describeIndicator(inst.id, inst.params || {})}`),
  };
}
