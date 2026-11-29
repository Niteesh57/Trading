import test from 'node:test';
import assert from 'node:assert/strict';
import { computeIndicator, getIndicatorDef, normalizeParams } from '../src/lib/indicators/index.js';
import { getStrategy, presetToStrategy, runStrategy } from '../src/lib/strategies/index.js';
import { readIndicatorKnowledge, readStrategyKnowledge } from '../src/components/Assistant/chartKnowledge.js';

const bars = Array.from({ length: 160 }, (_, i) => {
  const price = 100 + Math.sin(i / 6) * 15;
  return { time: 1700000000 + i * 86400, open: price + .1, high: price + 1, low: price - 1, close: price, volume: 5000 };
});
function instance(id, uid, params = {}) {
  const settings = normalizeParams(id, params);
  return { inst: { id, uid, params: settings, visible: true }, def: getIndicatorDef(id), outputs: computeIndicator(id, bars, settings).outputs };
}

test('lookup uses the configured indicator and the exact two bars without advancing through missing observations', () => {
  const item = instance('macd', 'm1', { fast: 6, slow: 18, signal: 5, source: 'open' });
  let facts = readIndicatorKnowledge({ id: 'macd' }, [item], bars, null);
  assert.deepEqual(facts.params, item.inst.params);
  assert.equal(facts.formula, item.def.formula);
  assert.equal(facts.outputs[0].value, item.outputs.macd.at(-1));
  assert.equal(facts.outputs[1].previous, item.outputs.signal.at(-2));
  const crosshair = { time: bars[30].time, values: { m1: Object.fromEntries(Object.entries(item.outputs).map(([key, v]) => [key, v[30]])) } };
  facts = readIndicatorKnowledge({ id: 'macd' }, [item], bars, crosshair);
  assert.equal(facts.basis, 'crosshair');
  assert.equal(facts.outputs[2].value, item.outputs.histogram[30]);
  assert.equal(facts.outputs[2].previous, item.outputs.histogram[29]);
  facts = readIndicatorKnowledge({}, [item], bars, { time: bars[1].time, values: {} });
  assert.ok(facts.outputs.every(o => o.value === null && o.previous === null));
});

test('multiple visible instances need a choice and hidden indicators supply definitions only', () => {
  const fast = instance('ema', 'fast', { period: 9 });
  const slow = instance('ema', 'slow', { period: 21 });
  const rsi = instance('rsi', 'rsi');
  rsi.inst.visible = false;
  const items = [fast, slow, rsi];
  assert.equal(readIndicatorKnowledge({}, items, bars, null).choices.length, 2);
  assert.equal(readIndicatorKnowledge({ id: 'ema', period: 21 }, items, bars, null).instance, 'slow');
  assert.equal(readIndicatorKnowledge({ id: 'ema', ordinal: 1 }, items, bars, null).instance, 'fast');
  assert.equal(readIndicatorKnowledge({ instance: 'removed' }, items, bars, null).kind, 'selection');
  const library = readIndicatorKnowledge({ id: 'rsi' }, items, bars, null);
  assert.equal(library.basis, 'catalog');
  assert.deepEqual(library.outputs, []);
  assert.equal(library.formula, getIndicatorDef('rsi').formula);
  assert.equal(readIndicatorKnowledge({ id: 'ema' }, [fast], bars, null).source_value, bars.at(-1).close);
});

test('the explanation reads the same rules and signal records as the rendered strategy', () => {
  const strategy = getStrategy('macd_signal_cross');
  const result = runStrategy(strategy, bars, {}, { inspectSignals: true });
  const exit = result.signals.findLast(s => s.type === 'exit');
  assert.ok(exit);
  const facts = readStrategyKnowledge({ marker: 'exit' }, strategy, result, { time: exit.time }, null);
  assert.equal(facts.basis, 'crosshair');
  assert.equal(facts.marker.reason, exit.reason);
  const cross = facts.marker.conditions[0];
  assert.equal(cross.op, 'crossunder');
  assert.ok(cross.previous_left >= cross.previous_right && cross.left_value < cross.right_value);
  assert.equal(facts.marker.fill_price, exit.fillPrice);
  assert.equal(facts.marker.fill, exit.fillIndex === null ? 'pending' : 'next_open');
  assert.match(facts.entry, /crosses above.*below 0/);
  assert.match(facts.exit, /crosses below/);
  assert.equal(facts.formulas.macd, getIndicatorDef('macd').formula);
  const empty = readStrategyKnowledge({}, strategy, result, { time: bars[0].time }, null);
  assert.equal(empty.marker, null);
  const latestBar = readStrategyKnowledge({ scope: 'bar', latest: true }, strategy, result, { time: exit.time }, null,
    [{ ...bars.at(-1), time: bars.at(-1).time + 86400 }]);
  assert.equal(latestBar.basis, 'latest_bar');
  assert.equal(latestBar.marker, null);
  assert.equal(readStrategyKnowledge({ id: 'different' }, strategy, result, null, null).kind, 'selection');
  const preset = presetToStrategy({ id: 'custom', name: 'An overlay', indicators: ['ema'] });
  const legacy = readStrategyKnowledge({}, preset, { noRules: true }, null, null);
  assert.equal(legacy.entry, '');
  assert.equal(legacy.markers_available, false);
  assert.equal(readStrategyKnowledge({}, null, null, null, null).kind, 'selection');
});
