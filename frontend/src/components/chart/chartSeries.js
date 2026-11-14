/**
 * Helpers shared by TradingChart and its sub-panes: themed series options and
 * data builders that replace the hard-coded colours from utils/candleTransformers.
 */
import {
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  BaselineSeries,
  CrosshairMode,
  LineStyle,
} from 'lightweight-charts';
import { INDICATORS_REGISTRY } from '@/data/indicatorsRegistry';
import { chartLayoutOptions, tokenAlpha } from '@/theme/chartTheme';
import {
  computeHeikinAshi,
  computeHollowCandles,
  computeOHLCBars,
  computeLineSeries,
  computeAreaSeries,
  computeBaselineSeries,
  sanitizeSeriesData,
} from '@/utils/candleTransformers';

/** Tailwind classes matching p.series[i]; used for legend/chip colour dots. */
export const SERIES_DOT_CLASSES = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5'];
export const SERIES_TEXT_CLASSES = ['text-chart-1', 'text-chart-2', 'text-chart-3', 'text-chart-4', 'text-chart-5'];

const REGISTRY_INDEX = new Map(INDICATORS_REGISTRY.map((ind, i) => [ind.id, i]));

/** Stable palette slot for an indicator so chips, legends and series agree. */
export function colorIndexFor(id, offset = 0) {
  const base = REGISTRY_INDEX.get(id) ?? 0;
  return (base + offset) % SERIES_DOT_CLASSES.length;
}

/** Palette slot for output slot of the n-th instance of the same indicator (so EMA 9 and EMA 21 differ). */
export function slotFor(slot, variant = 0) {
  return (((slot || 0) + variant) % 5 + 5) % 5;
}

export function seriesColor(p, idx) {
  return p.series[((idx % p.series.length) + p.series.length) % p.series.length];
}

export function lineStyleOf(plot) {
  if (plot?.lineStyle === 'dashed') return LineStyle.Dashed;
  if (plot?.lineStyle === 'dotted') return LineStyle.Dotted;
  return LineStyle.Solid;
}

/** Separators between native panes (draggable). */
export function paneOptions(p) {
  return { enableResize: true, separatorColor: p.border, separatorHoverColor: p.grid };
}

/** createChart / applyOptions options for the main and sub-pane charts. */
export function baseChartOptions(p, { timeVisible = true, showTimeScale = true, scaleMargins } = {}) {
  const base = chartLayoutOptions(p);
  return {
    ...base,
    layout: { ...base.layout, panes: paneOptions(p) },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: { ...base.crosshair.vertLine, width: 1, style: LineStyle.Dashed },
      horzLine: { ...base.crosshair.horzLine, width: 1, style: LineStyle.Dashed },
    },
    rightPriceScale: { ...base.rightPriceScale, ...(scaleMargins ? { scaleMargins } : {}) },
    timeScale: { ...base.timeScale, visible: showTimeScale, timeVisible, secondsVisible: false },
  };
}

/** Theme-only subset, safe to pass to applyOptions on a live chart. */
export function themeChartOptions(p) {
  const base = chartLayoutOptions(p);
  return {
    layout: { ...base.layout, panes: paneOptions(p) },
    grid: base.grid,
    crosshair: base.crosshair,
    rightPriceScale: base.rightPriceScale,
    timeScale: base.timeScale,
  };
}

export function mainSeriesType(style) {
  switch (style) {
    case 'bars':
      return BarSeries;
    case 'line':
      return LineSeries;
    case 'area':
      return AreaSeries;
    case 'baseline':
      return BaselineSeries;
    default:
      return CandlestickSeries;
  }
}

/** Colour options for the main price series (without baseValue). */
export function mainSeriesColors(style, p) {
  switch (style) {
    case 'bars':
      return { upColor: p.up, downColor: p.down };
    case 'line':
      return { color: p.line };
    case 'area':
      return { topColor: p.lineFill, bottomColor: p.lineFillEnd, lineColor: p.line };
    case 'baseline':
      return {
        topFillColor1: p.upFill,
        topFillColor2: tokenAlpha('--gain', 0.04),
        topLineColor: p.up,
        bottomFillColor1: tokenAlpha('--loss', 0.04),
        bottomFillColor2: p.downFill,
        bottomLineColor: p.down,
      };
    default:
      return {
        upColor: p.up,
        downColor: p.down,
        borderUpColor: p.up,
        borderDownColor: p.down,
        wickUpColor: p.up,
        wickDownColor: p.down,
      };
  }
}

export function mainSeriesOptions(style, p) {
  const colors = mainSeriesColors(style, p);
  if (style === 'line' || style === 'area') return { ...colors, lineWidth: 2, priceLineVisible: true };
  if (style === 'baseline') return { ...colors, priceLineVisible: true };
  return colors;
}

const stripColors = ({ time, open, high, low, close }) => ({ time, open, high, low, close });

/** Hollow candle bar: border by close vs previous close, body hollow when close >= open. */
export function hollowBar(bar, prevClose, p) {
  const stroke = bar.close >= prevClose ? p.up : p.down;
  return {
    time: bar.time,
    open: bar.open,
    high: bar.high,
    low: bar.low,
    close: bar.close,
    color: bar.close >= bar.open ? p.background : stroke,
    borderColor: stroke,
    wickColor: stroke,
  };
}

/** Builds main series data for a style. Returns { data, baseValue? }. */
export function buildMainData(style, cleanCandles, p) {
  switch (style) {
    case 'hollow': {
      const raw = computeHollowCandles(cleanCandles);
      return {
        data: raw.map((c, i) => hollowBar(c, i > 0 ? raw[i - 1].close : c.open, p)),
      };
    }
    case 'heikin_ashi':
      return { data: computeHeikinAshi(cleanCandles).map(stripColors) };
    case 'bars':
      return { data: computeOHLCBars(cleanCandles).map(stripColors) };
    case 'area':
      return { data: computeAreaSeries(cleanCandles) };
    case 'baseline': {
      const res = computeBaselineSeries(cleanCandles);
      return { data: res.data, baseValue: res.baseValue };
    }
    case 'line':
      return { data: computeLineSeries(cleanCandles) };
    default:
      return { data: cleanCandles.map(stripColors) };
  }
}

/** Volume bars coloured by candle direction using soft gain/loss tokens. */
export function buildVolumeData(volumes, cleanCandles, p) {
  const clean = sanitizeSeriesData(volumes);
  if (!clean.length) return [];
  const dir = new Map();
  for (const c of cleanCandles) dir.set(c.time, c.close >= c.open);
  return clean.map((v) => ({
    time: v.time,
    value: v.value,
    color: dir.get(v.time) === false ? p.downSoft : p.upSoft,
  }));
}

export function histogramColor(value, p) {
  return (value || 0) >= 0 ? p.upSoft : p.downSoft;
}
