import { describeIndicator, getIndicatorDef, normalizeParams } from '../../lib/indicators/index.js';
import { getSource } from '../../lib/indicators/util.js';
import { describeStrategy } from '../../lib/strategies/rules.js';
import { timeToSec } from '../../lib/chartData.js';
import { formatLegendDate } from '../../utils/formatters.js';

const finite = value => Number.isFinite(value) ? value : null;
const selection = (message, choices = []) => ({ kind: 'selection', message, choices });
const label = item => item.def ? describeIndicator(item.inst.id, item.inst.params) : item.legacy?.name || item.inst.id;

export function readIndicatorKnowledge(action, results, candles, hover) {
  const matches = results.filter(({ inst }) => inst.visible !== false && (!action.id || inst.id === action.id) &&
    (!action.instance || inst.uid === action.instance) && (!action.period || inst.params?.period === action.period));
  const item = matches[(action.ordinal || 1) - 1];
  if (matches.length > 1 && !action.ordinal) {
    return selection('Which indicator would you like me to explain?', matches.slice(0, 12).map(label));
  }
  if (!item && (action.instance || action.ordinal || action.period)) return selection('That indicator instance is no longer visible. Which one should I explain?');
  const id = item?.inst.id || action.id;
  const def = item?.def || getIndicatorDef(id);
  if (!item && !def) return selection('There is no matching visible indicator. Which indicator would you like to know about?');
  const params = def ? normalizeParams(id, item?.inst.params) : {};
  const data = { kind: 'indicator', id, name: item ? label(item) : def.name, instance: item?.inst.uid,
    description: (def?.description || item?.legacy?.description || '').slice(0, 1000),
    formula: (def?.formula || '').slice(0, 1600), params, outputs: [], basis: 'catalog', bar: '' };
  if (!item) return data;
  const cursor = action.latest ? null : hover;
  const index = cursor ? candles.findIndex(c => timeToSec(c.time) === timeToSec(cursor.time)) : candles.length - 1;
  const time = cursor?.time ?? candles[index]?.time;
  data.basis = cursor ? 'crosshair' : 'latest';
  data.bar = time != null ? formatLegendDate(time) : '';
  if (def) {
    data.levels = Object.fromEntries((def.levels || []).filter(l => l.label && Number.isFinite(l.value)).slice(0, 16).map(l => [l.label, l.value]));
    if (params.source && candles[index]) data.source_value = finite(getSource([candles[index]], params.source)[0]);
    data.outputs = def.outputs.slice(0, 32).map(o => {
      const series = item.outputs?.[o.key];
      // At the crosshair use the plotted value, including any plot displacement.
      const value = cursor ? cursor.values?.[item.inst.uid]?.[o.key] : series?.[index];
      return { key: o.key, label: o.label, value: finite(value),
        previous: index > 0 && !(cursor && o.displacement) ? finite(series?.[index - 1]) : null };
    });
  } else {
    data.outputs = (item.legacy?.plots || []).slice(0, 32).map((plot, i) => {
      const at = j => j >= 0 ? plot.data.findLast(p => timeToSec(p.time) === timeToSec(candles[j]?.time))?.value : null;
      return { key: String(i), label: plot.title, value: finite(cursor ? cursor.values?.[item.inst.uid]?.[i] : at(index)), previous: finite(at(index - 1)) };
    });
  }
  return data;
}

export function readStrategyKnowledge(action, strategy, simulation, hover, selectedTrade, candles = []) {
  if (!strategy) return selection('There is no strategy applied to this chart. Which strategy would you like me to explain?');
  if (action.id && action.id !== strategy.id) return selection('The applied strategy has changed. The chart now shows ' + strategy.name + '.');
  const rules = strategy.entry && strategy.exit ? describeStrategy(strategy) : { entryText: '', exitText: '', stopText: '', indicatorLines: [] };
  const formulas = Object.fromEntries((strategy.indicators || []).slice(0, 32).flatMap(i => {
    const formula = getIndicatorDef(i.id)?.formula;
    return formula ? [[i.id, formula.slice(0, 1600)]] : [];
  }));
  if (action.scope === 'trade' && !selectedTrade) return selection('Select a trade in the report, or ask about the most recent marker.');
  let basis = 'latest';
  if (action.scope === 'trade') basis = 'selected';
  else if (!action.latest && hover) basis = 'crosshair';
  else if (action.scope === 'bar') basis = 'latest_bar';
  else if (!action.latest && selectedTrade) basis = 'selected';
  const marker = simulation?.signals?.findLast(s => {
    if (action.marker && s.type !== action.marker) return false;
    if (basis === 'crosshair') return timeToSec(s.time) === timeToSec(hover.time);
    if (basis === 'latest_bar') return timeToSec(s.time) === timeToSec(candles.at(-1)?.time);
    if (basis === 'selected') return s.fillIndex != null && s.fillIndex === (s.type === 'entry' ? selectedTrade.entryIndex : selectedTrade.exitIndex);
    return true;
  });
  return { kind: 'strategy', id: strategy.id, name: strategy.name, entry: rules.entryText.replace(/^Buy when /, '').slice(0, 1800),
    exit: rules.exitText.replace(/^Sell when /, '').slice(0, 1800), stop: rules.stopText,
    inputs: rules.indicatorLines.slice(0, 32).map(line => line.slice(0, 180)), formulas, markers_available: Array.isArray(simulation?.signals), basis,
    marker: marker ? { side: marker.type, bar: formatLegendDate(marker.time), reason: marker.reason.slice(0, 1600),
      price: finite(marker.price), fill_price: finite(marker.fillPrice), conditions: simulation.readSignalConditions?.(marker) || [],
      fill: marker.fillIndex == null ? 'pending' : marker.fillIndex === marker.index ? 'stop' : 'next_open' } : null };
}
