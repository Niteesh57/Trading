import { memo, useEffect, useMemo, useRef } from 'react';
import { HistogramSeries, LineSeries, LineStyle } from 'lightweight-charts';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/shared';
import { chartPalette } from '@/theme/chartTheme';
import { getIndicatorChartSeries } from '@/utils/indicatorsEngine';
import { sanitizeSeriesData } from '@/utils/candleTransformers';
import { cn } from '@/lib/utils';
import { SERIES_DOT_CLASSES, colorIndexFor, histogramColor, lineStyleOf, seriesColor } from './chartSeries';
import { useLwChart, useTimeSync } from './useLwChart';

const PANE_MARGINS = { top: 0.1, bottom: 0.1 };

/** Frame shared by every sub-pane: hairline top border, label row, chart canvas. */
function PaneFrame({ containerRef, heightClass, label, onRemove, removeLabel }) {
  return (
    <div className="relative border-t">
      <div className="pointer-events-none absolute inset-x-3 top-1.5 z-10 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 rounded-md bg-card/90 px-1.5 py-0.5 text-[11px]">{label}</div>
        {onRemove && (
          <Hint label={removeLabel}>
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={onRemove}
              aria-label={removeLabel}
              className="pointer-events-auto size-6 bg-card/90"
            >
              <X className="size-3.5" />
            </Button>
          </Hint>
        )}
      </div>
      <div ref={containerRef} className={cn('w-full', heightClass)} />
    </div>
  );
}

function fmt(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : v;
}

/** Removes all series tracked in `ref` from `chart`. */
function clearSeries(chart, ref) {
  for (const s of ref.current) {
    try {
      chart.removeSeries(s);
    } catch {
      // chart already disposed
    }
  }
  ref.current = [];
}

/* ── Generic oscillator (Chaikin Osc, ATR, AO, CCI, …) ─────────────────── */
export const OscillatorSubPane = memo(function OscillatorSubPane({ indicator, candles, mainChart, onRemove }) {
  const containerRef = useRef(null);
  const seriesRef = useRef([]);
  const fittedFor = useRef(null);
  const { chart, resolvedTheme } = useLwChart(containerRef, { height: 125, scaleMargins: { top: 0.12, bottom: 0.12 } });
  useTimeSync(mainChart, chart);

  const plots = useMemo(() => {
    if (!candles?.length) return [];
    try {
      return getIndicatorChartSeries(indicator.id, candles)?.plots || [];
    } catch {
      return [];
    }
  }, [indicator.id, candles]);

  const latest = useMemo(() => {
    let value = null;
    for (const plot of plots) {
      const clean = sanitizeSeriesData(plot.data);
      if (clean.length) value = clean[clean.length - 1].value;
    }
    return value;
  }, [plots]);

  // Series are rebuilt on data or theme change; the chart instance is kept.
  useEffect(() => {
    if (!chart) return;
    const p = chartPalette();
    clearSeries(chart, seriesRef);
    const base = colorIndexFor(indicator.id);
    plots.forEach((plot, i) => {
      const title = plot.title || indicator.shortName;
      if (plot.isHistogram) {
        const s = chart.addSeries(HistogramSeries, { title });
        s.setData(sanitizeSeriesData(plot.data.map((d) => ({ time: d.time, value: d.value, color: histogramColor(d.value, p) }))));
        seriesRef.current.push(s);
      } else {
        const s = chart.addSeries(LineSeries, {
          color: seriesColor(p, base + i),
          lineWidth: 1.5,
          lineStyle: lineStyleOf(plot),
          title,
        });
        s.setData(sanitizeSeriesData(plot.data));
        seriesRef.current.push(s);
      }
    });
    if (fittedFor.current !== plots) {
      chart.timeScale().fitContent();
      fittedFor.current = plots;
    }
  }, [chart, plots, indicator.id, indicator.shortName, resolvedTheme]);

  return (
    <PaneFrame
      containerRef={containerRef}
      heightClass="h-[125px]"
      onRemove={onRemove}
      removeLabel={`Remove ${indicator.name}`}
      label={
        <>
          <span className={cn('size-2 shrink-0 rounded-full', SERIES_DOT_CLASSES[colorIndexFor(indicator.id)])} />
          <span className="truncate text-muted-foreground">
            {indicator.name} <span className="font-mono">({indicator.shortName})</span>
          </span>
          {latest != null && <span className="font-mono font-medium tabular-nums text-foreground">{fmt(latest)}</span>}
        </>
      }
    />
  );
});

/* ── RSI (14) ──────────────────────────────────────────────────────────── */
export const RsiPane = memo(function RsiPane({ rsi, mainChart, value, status }) {
  const containerRef = useRef(null);
  const seriesRef = useRef([]);
  const fittedFor = useRef(null);
  const { chart, resolvedTheme } = useLwChart(containerRef, { height: 130, showTimeScale: false, scaleMargins: PANE_MARGINS });
  useTimeSync(mainChart, chart);
  const idx = colorIndexFor('Relative_Strength_Index');

  useEffect(() => {
    if (!chart) return;
    clearSeries(chart, seriesRef);
    const clean = sanitizeSeriesData(rsi);
    if (!clean.length) return;
    const p = chartPalette();
    const s = chart.addSeries(LineSeries, { color: seriesColor(p, idx), lineWidth: 1.5, title: 'RSI (14)' });
    s.setData(clean);
    s.createPriceLine({ price: 70, color: p.down, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OB 70' });
    s.createPriceLine({ price: 30, color: p.up, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OS 30' });
    s.createPriceLine({ price: 50, color: p.text, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false });
    seriesRef.current.push(s);
    if (fittedFor.current !== rsi) {
      chart.timeScale().fitContent();
      fittedFor.current = rsi;
    }
  }, [chart, rsi, idx, resolvedTheme]);

  return (
    <PaneFrame
      containerRef={containerRef}
      heightClass="h-[130px]"
      label={
        <>
          <span className={cn('size-2 shrink-0 rounded-full', SERIES_DOT_CLASSES[idx])} />
          <Hint id="rsi">RSI 14</Hint>
          {value != null && (
            <span className="font-mono font-medium tabular-nums text-foreground">
              {Number(value).toFixed(1)}
              {status ? <span className="ml-1 font-sans font-normal text-muted-foreground">{status}</span> : null}
            </span>
          )}
        </>
      }
    />
  );
});

/* ── MACD (12, 26, 9) ──────────────────────────────────────────────────── */
export const MacdPane = memo(function MacdPane({ macd, mainChart, status }) {
  const containerRef = useRef(null);
  const seriesRef = useRef([]);
  const fittedFor = useRef(null);
  const { chart, resolvedTheme } = useLwChart(containerRef, { height: 130, scaleMargins: PANE_MARGINS });
  useTimeSync(mainChart, chart);

  useEffect(() => {
    if (!chart) return;
    clearSeries(chart, seriesRef);
    if (!macd?.length) return;
    const p = chartPalette();

    const hist = sanitizeSeriesData(macd.map((m) => ({ time: m.time, value: m.histogram, color: histogramColor(m.histogram, p) })));
    if (hist.length) {
      const s = chart.addSeries(HistogramSeries, { title: 'Hist' });
      s.setData(hist);
      seriesRef.current.push(s);
    }
    const line = sanitizeSeriesData(macd.map((m) => ({ time: m.time, value: m.macd })));
    if (line.length) {
      const s = chart.addSeries(LineSeries, { color: seriesColor(p, 0), lineWidth: 1.5, title: 'MACD' });
      s.setData(line);
      seriesRef.current.push(s);
    }
    const signal = sanitizeSeriesData(macd.map((m) => ({ time: m.time, value: m.signal })));
    if (signal.length) {
      const s = chart.addSeries(LineSeries, { color: seriesColor(p, 1), lineWidth: 1.5, title: 'Signal' });
      s.setData(signal);
      seriesRef.current.push(s);
    }
    if (fittedFor.current !== macd) {
      chart.timeScale().fitContent();
      fittedFor.current = macd;
    }
  }, [chart, macd, resolvedTheme]);

  return (
    <PaneFrame
      containerRef={containerRef}
      heightClass="h-[130px]"
      label={
        <>
          <Hint id="macd">MACD 12, 26, 9</Hint>
          {status && <span className="text-foreground">{status}</span>}
        </>
      }
    />
  );
});
