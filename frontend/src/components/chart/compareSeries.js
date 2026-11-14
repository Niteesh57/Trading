/**
 * Compare mode for the price chart (lightweight-charts v5).
 *  - Normalised % return lines (symbol, peers, benchmark) on the LEFT price scale of pane 0, so the candles keep
 *    their own price axis on the right. All lines start at 0% on the same bar (computed by the backend).
 *  - Relative-strength pane: symbol return minus benchmark return, green above 0 and red below.
 * No React in here; ChartCanvas calls syncCompareSeries() whenever the compare data, palette or chart change.
 */
import { BaselineSeries, LineSeries, LineStyle } from 'lightweight-charts';
import { tokenAlpha } from '@/theme/chartTheme';
import { pruneEmptyPanes, PANE_RATIO } from './indicatorSeries';

export const MAX_PEERS = 4;

const pctFormat = {
  type: 'custom',
  minMove: 0.01,
  formatter: (v) => `${v >= 0 ? '+' : ''}${Number(v).toFixed(2)}%`,
};

/** Colour for a compared symbol: the chart symbol takes slot 0, peers the next slots, the benchmark is neutral/dashed. */
export function compareColor(p, { symbol, benchmark, peers }, sym) {
  if (sym === symbol) return p.series[0];
  if (sym === benchmark) return p.text;
  const i = peers.indexOf(sym);
  return p.series[(i >= 0 ? i + 1 : 1) % p.series.length];
}

export function createCompareStore() {
  return { lines: [], rs: null };
}

function clearStore(chart, store) {
  for (const s of [...store.lines, store.rs]) {
    if (!s) continue;
    try {
      chart.removeSeries(s);
    } catch {
      // chart already disposed
    }
  }
  store.lines = [];
  store.rs = null;
}

function setLeftScale(chart, visible, p) {
  try {
    chart.priceScale('left').applyOptions({ visible, borderColor: p.border, scaleMargins: { top: 0.08, bottom: 0.08 } });
  } catch {
    // chart disposed
  }
}

/**
 * @param compare null | { data, symbol, benchmark, peers: string[], showRelativeStrength: boolean }
 *   data = response of /relative-strength ({ series: {SYM: [{time,value}]}, relative_strength: [{time,value}] })
 */
export function syncCompareSeries({ chart, store, compare, palette: p }) {
  clearStore(chart, store);
  const data = compare?.data;
  const showLines = Boolean(data) && (compare.peers.length > 0 || compare.showBenchmark);
  const showRs = Boolean(data) && compare.showRelativeStrength && data.relative_strength?.length > 0;

  if (showLines) {
    const ctx = { symbol: compare.symbol, benchmark: compare.benchmark, peers: compare.peers };
    // Order: peers, benchmark, then the chart symbol on top.
    const order = [...compare.peers, ...(compare.showBenchmark ? [compare.benchmark] : []), compare.symbol].filter(
      (s, i, a) => a.indexOf(s) === i
    );
    for (const sym of order) {
      const points = data.series?.[sym];
      if (!points?.length) continue;
      const isBench = sym === compare.benchmark && sym !== compare.symbol;
      const line = chart.addSeries(
        LineSeries,
        {
          priceScaleId: 'left',
          color: compareColor(p, ctx, sym),
          lineWidth: sym === compare.symbol ? 2 : 1.5,
          lineStyle: isBench ? LineStyle.Dashed : LineStyle.Solid,
          priceFormat: pctFormat,
          title: sym,
          lastValueVisible: true,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
        },
        0
      );
      line.setData(points);
      store.lines.push(line);
    }
  }
  setLeftScale(chart, store.lines.length > 0, p);

  if (showRs) {
    const pane = chart.addPane();
    const main = chart.panes()[0];
    pane.setStretchFactor((main?.getStretchFactor?.() ?? 1) * PANE_RATIO);
    const rs = chart.addSeries(
      BaselineSeries,
      {
        baseValue: { type: 'price', price: 0 },
        topLineColor: p.up,
        topFillColor1: tokenAlpha('--gain', 0.28),
        topFillColor2: tokenAlpha('--gain', 0.04),
        bottomLineColor: p.down,
        bottomFillColor1: tokenAlpha('--loss', 0.04),
        bottomFillColor2: tokenAlpha('--loss', 0.28),
        lineWidth: 2,
        priceFormat: pctFormat,
        title: `RS vs ${compare.benchmark}`,
        lastValueVisible: true,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
      },
      pane.paneIndex()
    );
    rs.setData(data.relative_strength);
    rs.createPriceLine({ price: 0, color: p.grid, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
    store.rs = rs;
  }
  pruneEmptyPanes(chart);
}
