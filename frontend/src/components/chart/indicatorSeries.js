/**
 * Draws indicator results on one lightweight-charts v5 chart.
 * Overlay indicators go to pane 0 (price scale shared with the candles); each pane-kind indicator
 * instance gets its own native pane. No React in here: TradingChart/ChartCanvas call syncIndicatorSeries()
 * whenever results, theme or the chart instance change.
 */
import { HistogramSeries, LineSeries, LineStyle } from 'lightweight-charts';
import { buildPlotPoints } from '@/lib/chartData';
import { seriesColor, slotFor } from './chartSeries';

/** New pane height relative to the main pane (stretch factor ratio). */
export const PANE_RATIO = 0.2;

const lineStyleFor = (name) => (name === 'dashed' ? LineStyle.Dashed : name === 'dotted' ? LineStyle.Dotted : LineStyle.Solid);

/**
 * What to draw for one result record:
 *  { kind: 'overlay'|'pane', plots: [{ key, label, type: 'line'|'histogram'|'dots', slot, lineStyle, displacement, values?, data?, direction? }] }
 * `values` = library output array aligned with the candles; `data` = ready {time,value} points (legacy engine).
 */
export function planFor(r) {
  if (r.legacy) {
    return {
      kind: r.legacy.kind,
      plots: r.legacy.plots.map((plot, i) => ({
        key: String(i),
        label: plot.title || r.legacy.name,
        type: 'line',
        slot: slotFor(plot.colorIdx ?? 0, 0),
        lineStyle: plot.lineStyle,
        lineWidth: plot.lineWidth,
        displacement: 0,
        data: plot.data,
      })),
    };
  }
  const { def, outputs } = r;
  const hasDirection = def.outputs.some((o) => o.key === 'direction') && def.outputs.some((o) => o.key === 'line');
  const plots = [];
  for (const o of def.outputs) {
    if (hasDirection && o.key === 'direction') continue;
    plots.push({
      key: o.key,
      label: o.label,
      type: o.plot === 'histogram' ? 'histogram' : o.plot === 'dots' ? 'dots' : 'line',
      slot: slotFor(o.colorSlot, r.variant),
      lineStyle: o.lineStyle,
      displacement: o.displacement || 0,
      values: outputs[o.key],
      direction: hasDirection && o.key === 'line' ? outputs.direction : null,
    });
  }
  return { kind: def.kind, plots };
}

const signatureOf = (r) => `${planFor(r).kind}|${r.inst.id}|${r.variant}`;

function pointsFor(plot, candles, p) {
  if (plot.data) return plot.data;
  let pointColor;
  if (plot.type === 'histogram') pointColor = (_i, v) => (v >= 0 ? p.upSoft : p.downSoft);
  else if (plot.direction) pointColor = (i) => (plot.direction[i] === -1 ? p.down : p.up);
  return buildPlotPoints(candles, plot.values, { displacement: plot.displacement, pointColor });
}

function colorOptionsFor(plot, p) {
  return { color: seriesColor(p, plot.slot) };
}

function addPlotSeries(chart, plot, kind, paneIndex, p) {
  const color = seriesColor(p, plot.slot);
  const common = { priceLineVisible: false, lastValueVisible: kind === 'pane', crosshairMarkerVisible: false };
  const priceFormat = kind === 'pane' ? { priceFormat: { type: 'price', precision: 3, minMove: 0.001 } } : {};
  if (plot.type === 'histogram') {
    return chart.addSeries(HistogramSeries, { ...common, ...priceFormat, color, lastValueVisible: false }, paneIndex);
  }
  if (plot.type === 'dots') {
    return chart.addSeries(
      LineSeries,
      { ...common, ...priceFormat, color, lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2 },
      paneIndex
    );
  }
  return chart.addSeries(
    LineSeries,
    { ...common, ...priceFormat, color, lineWidth: plot.lineWidth || 1.5, lineStyle: lineStyleFor(plot.lineStyle) },
    paneIndex
  );
}

/** Fixed range / reference levels from the indicator definition (RSI 0-100 with 30/70 lines). */
function decoratePane(first, def, p) {
  if (!first || !def) return;
  const { min, max } = def.scale || {};
  if (min !== undefined || max !== undefined) {
    first.applyOptions({
      autoscaleInfoProvider: (base) => {
        const b = base();
        if (!b) return min !== undefined && max !== undefined ? { priceRange: { minValue: min, maxValue: max } } : null;
        return {
          priceRange: { minValue: min !== undefined ? min : b.priceRange.minValue, maxValue: max !== undefined ? max : b.priceRange.maxValue },
          margins: b.margins,
        };
      },
    });
  }
  for (const level of def.levels || []) {
    first.createPriceLine({
      price: level.value,
      color: p.grid,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: false,
      title: '',
    });
  }
}

function createEntry(chart, r, p) {
  const plan = planFor(r);
  let paneIndex = 0;
  if (plan.kind === 'pane') {
    const pane = chart.addPane();
    paneIndex = pane.paneIndex();
    const main = chart.panes()[0];
    pane.setStretchFactor((main?.getStretchFactor?.() ?? 1) * PANE_RATIO);
  }
  const series = plan.plots.map((plot) => ({ plot, series: addPlotSeries(chart, plot, plan.kind, paneIndex, p) }));
  if (plan.kind === 'pane') decoratePane(series[0]?.series, r.def, p);
  return { uid: r.inst.uid, sig: signatureOf(r), kind: plan.kind, series, source: null, stamp: null };
}

function fillEntry(entry, r, candles, p, stamp) {
  const plan = planFor(r);
  entry.series.forEach((s, i) => {
    const plot = plan.plots[i];
    if (!plot) return;
    s.plot = plot;
    s.series.applyOptions(colorOptionsFor(plot, p));
    s.series.setData(pointsFor(plot, candles, p));
  });
  entry.source = r.source;
  entry.stamp = stamp;
}

function removeEntry(chart, entry) {
  for (const s of entry.series) {
    try {
      chart.removeSeries(s.series);
    } catch {
      // chart already disposed
    }
  }
}

/** Panes whose last series was removed disappear on their own; this catches leftovers. */
export function pruneEmptyPanes(chart) {
  try {
    const panes = chart.panes();
    for (let i = panes.length - 1; i >= 1; i--) {
      if (panes[i].getSeries().length === 0) chart.removePane(i);
    }
  } catch {
    // chart disposed
  }
}

/**
 * Reconciles `store` (uid -> entry) with `results`.
 * - removed / hidden / structurally changed instances: series removed (and their pane)
 * - new instances: series (and pane) created
 * - new results or a theme change: data and colours refreshed in place (panes keep their size)
 */
export function syncIndicatorSeries({ chart, store, results, candles, palette, stamp }) {
  const wanted = new Map();
  for (const r of results) {
    if (r.inst.visible === false || r.error) continue;
    wanted.set(r.inst.uid, r);
  }
  for (const [uid, entry] of store) {
    const r = wanted.get(uid);
    if (!r || entry.sig !== signatureOf(r)) {
      removeEntry(chart, entry);
      store.delete(uid);
    }
  }
  pruneEmptyPanes(chart);
  for (const [uid, r] of wanted) {
    let entry = store.get(uid);
    if (!entry) {
      entry = createEntry(chart, r, palette);
      store.set(uid, entry);
    }
    if (entry.source !== r.source || entry.stamp !== stamp) fillEntry(entry, r, candles, palette, stamp);
  }
}

/** Per-instance crosshair values: { [uid]: { [plotKey]: number } } read from the crosshair event's seriesData. */
export function readCrosshairValues(store, param) {
  const out = {};
  for (const [uid, entry] of store) {
    const values = {};
    for (const s of entry.series) {
      const d = param.seriesData.get(s.series);
      if (d && typeof d.value === 'number') values[s.plot.key] = d.value;
    }
    out[uid] = values;
  }
  return out;
}

/** Top/height of each indicator pane relative to `hostEl`, for positioning headers. */
export function measurePanes(store, hostEl) {
  if (!hostEl) return [];
  const host = hostEl.getBoundingClientRect();
  const boxes = [];
  for (const [uid, entry] of store) {
    if (entry.kind !== 'pane') continue;
    try {
      const pane = entry.series[0].series.getPane();
      const el = pane.getHTMLElement();
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      boxes.push({ uid, top: Math.round(rect.top - host.top), height: Math.round(rect.height) });
    } catch {
      // series removed while measuring
    }
  }
  return boxes;
}
