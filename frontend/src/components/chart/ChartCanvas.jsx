import { forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { HistogramSeries, createSeriesMarkers, LineStyle } from 'lightweight-charts';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/misc';
import { Hint } from '@/components/shared';
import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/ThemeProvider';
import { chartPalette } from '@/theme/chartTheme';
import { buildStrategyMarkers, formatIndicatorValue, hasVolumeData, timeKey, timeToSec } from '@/lib/chartData';
import { formatCurrency, formatVolume, formatLegendDate } from '@/utils/formatters';
import { buildMainData, hollowBar, mainSeriesColors, mainSeriesOptions, mainSeriesType } from './chartSeries';
import { measurePanes, readCrosshairValues, syncIndicatorSeries } from './indicatorSeries';
import { createCompareStore, syncCompareSeries } from './compareSeries';
import RangeReturn from './RangeReturn';
import { IndicatorLegendRow, instanceLabel, legendValues } from './IndicatorLegend';
import { AssistantView, useAssistantSurface } from '@/components/Assistant/surfaces';
import { readIndicatorKnowledge, readStrategyKnowledge } from '@/components/Assistant/chartKnowledge';
import { useLwChart } from './useLwChart';
import { candleSeconds } from '@/lib/drawings';
import { DrawingsPrimitive } from './drawings/DrawingsPrimitive';
import { useDrawingInteraction } from './drawings/useDrawingInteraction';

/** Volume histogram rows; colour follows the candle direction (close >= open = up). */
const volumeRow = (c, p) => ({ time: c.time, value: c.volume || 0, color: c.close >= c.open ? p.upSoft : p.downSoft });
const volumeData = (rows, p) => rows.map((c) => volumeRow(c, p));

const itemKind = (item) => (item.def ? item.def.kind : item.legacy ? item.legacy.kind : 'overlay');

function LegendItem({ label, hint, children, className }) {
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className="text-muted-foreground">{hint ? <Hint id={hint}>{label}</Hint> : label}</span>
      <span className={cn('font-mono tabular-nums text-foreground', className)}>{children}</span>
    </span>
  );
}

const sameBoxes = (a, b) =>
  a.length === b.length && a.every((box, i) => box.uid === b[i].uid && box.top === b[i].top && box.height === b[i].height);

/**
 * One lightweight-charts v5 chart: pane 0 = candles + volume (overlay at the bottom) + overlay indicators,
 * one native pane per pane-kind indicator instance (separators are draggable). Pane headers are DOM overlays
 * positioned from the panes' measured boxes.
 *
 * Ref API: updateBar(bar) applies a live bar to the price series without a React render.
 *
 * Drawings (levels, trend lines, Fibonacci, zones) are painted when `drawings` is an array; with `drawingsEditable`
 * the chart also creates, selects, moves and deletes them (see drawings/useDrawingInteraction).
 */
const ChartCanvas = forwardRef(function ChartCanvas(
  {
    candles,
    historyCandles,
    liveOnly = false,
    candleStyle = 'candles',
    showVolume = true,
    results = [],
    strategyDef = null,
    strategyResult = null,
    highlightTrade = null,
    focusRequest = null,
    compare = null,
    period = null,
    interval,
    loading = false,
    overlay = null,
    className,
    heightClass = 'h-[320px] sm:h-[450px]',
    onToggleIndicator,
    onRemoveIndicator,
    onChangeParams,
    onCrosshair,
    drawings = null,
    drawingsEditable = false,
    drawingTool = 'cursor',
    magnet = false,
    selectedDrawingId = null,
    highlightDrawingId = null,
    onSelectDrawing,
    onDrawingsChange,
    onDrawingToolDone,
    onDrawingsUndo,
  },
  ref
) {
  const hostRef = useRef(null);
  const containerRef = useRef(null);
  const mainRef = useRef(null);
  const volumeRef = useRef(null);
  const markersRef = useRef(null);
  const storeRef = useRef(new Map());
  const compareStoreRef = useRef(createCompareStore());
  const baseRef = useRef([]);
  const styleRef = useRef(candleStyle);
  const onCrosshairRef = useRef(onCrosshair);
  const candleMapRef = useRef(new Map());
  const candlesRef = useRef(candles);
  const lastMainSecRef = useRef(-Infinity); // newest time on the price series (older updates throw in lightweight-charts)
  const lastVolumeSecRef = useRef(-Infinity);

  const [seriesVersion, setSeriesVersion] = useState(0);
  const [hover, setHover] = useState(null);
  const [paneBoxes, setPaneBoxes] = useState([]);
  const [legendOpen, setLegendOpen] = useState(null); // null = automatic: open for up to 3 rows
  const assistantView = useContext(AssistantView);
  useAssistantSurface(assistantView + '.legend', { readChartKnowledge: action => {
    const knowledge = action.subject === 'strategy' ? readStrategyKnowledge(action, strategyDef, strategyResult, hover, highlightTrade, candles)
      : readIndicatorKnowledge(action, results, candles, hover);
    if (knowledge.instance) setLegendOpen(true);
    return knowledge.kind === 'selection' ? knowledge : { ...knowledge, interval };
  }, readIndicators: (limit, indicator) => {
    setLegendOpen(true);
    const visible = results.filter(item => item.inst.visible !== false);
    const matching = visible.filter(item => !indicator || (indicator === 'ma' ? ['sma', 'ema'].includes(item.inst.id) : item.inst.id === indicator));
    return { visible_count: visible.length, crosshair: Boolean(hover), legend: matching.slice(0, limit).map(item => {
      const values = item.error ? [] : legendValues(item, hover ? hover.values[item.inst.uid] || {} : null);
      return { target: 'indicator_' + item.inst.uid, name: instanceLabel(item).slice(0, 180),
        reading: values.filter(v => Number.isFinite(v.value)).slice(0, 3).map(v => v.label + ' ' + formatIndicatorValue(v.value)).join(', ').slice(0, 180) };
    }) };
  } });

  const { resolvedTheme } = useTheme();
  const { chart } = useLwChart(containerRef, { height: 400, timeVisible: true, scaleMargins: { top: 0.08, bottom: 0.08 } });
  // Palette is read once per theme/chart; imperative paths (live bars) use the ref.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chart identity matters: CSS tokens are re-read for a new chart
  const palette = useMemo(() => chartPalette(), [resolvedTheme, chart]);
  const paletteRef = useRef(palette);

  useEffect(() => {
    onCrosshairRef.current = onCrosshair;
    styleRef.current = candleStyle;
    paletteRef.current = palette;
    baseRef.current = candles; // history + live bars of this session (never bars of a previous symbol/interval)
    candlesRef.current = candles;
  });

  const candleMap = useMemo(() => new Map(candles.map((c) => [timeKey(c.time), c])), [candles]);
  useEffect(() => {
    candleMapRef.current = candleMap;
  }, [candleMap]);

  // A new chart instance starts with empty bookkeeping.
  useEffect(() => {
    const store = storeRef.current;
    const compareStore = compareStoreRef.current;
    return () => {
      store.clear();
      compareStore.lines = [];
      compareStore.rs = null;
      mainRef.current = null;
      volumeRef.current = null;
      markersRef.current = null;
    };
  }, [chart]);

  /* ── pane header positions ───────────────────────────────────────── */
  const measure = useCallback(() => {
    const boxes = measurePanes(storeRef.current, hostRef.current);
    setPaneBoxes((prev) => (sameBoxes(prev, boxes) ? prev : boxes));
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    let frame = null;
    let dragging = false;
    const loop = () => {
      measure();
      frame = dragging ? requestAnimationFrame(loop) : null;
    };
    const down = () => {
      dragging = true;
      if (!frame) frame = requestAnimationFrame(loop);
    };
    const up = () => {
      dragging = false;
      requestAnimationFrame(measure);
    };
    host.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
      measure();
      requestAnimationFrame(() => requestAnimationFrame(measure));
    }) : null;
    ro?.observe(host);
    return () => {
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      ro?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [measure]);

  /* ── price series (rebuilt on new history or chart type) ─────────── */
  useEffect(() => {
    if (!chart) return undefined;
    const p = paletteRef.current;
    const { data, baseValue } = buildMainData(candleStyle, baseRef.current, p);
    const options = mainSeriesOptions(candleStyle, p);
    if (candleStyle === 'baseline') options.baseValue = { type: 'price', price: baseValue };
    const series = chart.addSeries(mainSeriesType(candleStyle), options, 0);
    series.setData(data);
    try {
      series.setSeriesOrder(0); // candles behind indicator lines
    } catch {
      // ordering is cosmetic
    }
    mainRef.current = series;
    lastMainSecRef.current = data.length ? timeToSec(data[data.length - 1].time) : -Infinity;
    if (data.length) chart.timeScale().fitContent();
    setSeriesVersion((v) => v + 1);
    return () => {
      try {
        markersRef.current?.detach?.();
      } catch {
        // series already gone
      }
      markersRef.current = null;
      try {
        chart.removeSeries(series);
      } catch {
        // chart disposed
      }
      if (mainRef.current === series) mainRef.current = null;
    };
  }, [chart, candleStyle, historyCandles, liveOnly]);

  /* ── volume histogram: overlay at the bottom of pane 0 ───────────── */
  // Seconds mode has no history volume: the histogram is built from live bars once they carry volume.
  const hasVolume = hasVolumeData(liveOnly ? candles : historyCandles);
  useEffect(() => {
    if (!chart) return undefined;
    const resetMargins = () => chart.priceScale('right', 0).applyOptions({ scaleMargins: { top: 0.08, bottom: 0.08 } });
    if (!showVolume || !hasVolume) {
      resetMargins();
      return undefined;
    }
    // Leave the bottom ~22% of the price pane to the histogram (its own overlay scale uses the lower 20%).
    chart.priceScale('right', 0).applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });
    const p = paletteRef.current;
    const series = chart.addSeries(
      HistogramSeries,
      { priceFormat: { type: 'volume' }, priceScaleId: '', lastValueVisible: false, priceLineVisible: false },
      0
    );
    series.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    const rows = liveOnly ? candlesRef.current : historyCandles;
    series.setData(volumeData(rows, p));
    lastVolumeSecRef.current = rows.length ? timeToSec(rows[rows.length - 1].time) : -Infinity;
    try {
      series.setSeriesOrder(0); // behind the candles
    } catch {
      // ordering is cosmetic
    }
    volumeRef.current = series;
    return () => {
      try {
        chart.removeSeries(series);
      } catch {
        // chart disposed
      }
      if (volumeRef.current === series) volumeRef.current = null;
      try {
        resetMargins();
      } catch {
        // chart disposed
      }
    };
  }, [chart, showVolume, hasVolume, historyCandles, liveOnly]);

  // Seconds are only meaningful on the time axis in live-only mode.
  useEffect(() => {
    chart?.applyOptions({ timeScale: { secondsVisible: liveOnly } });
  }, [chart, liveOnly]);

  /* ── theme change: recolour in place, keep zoom and pane sizes ───── */
  const themeSeen = useRef(resolvedTheme);
  useEffect(() => {
    if (!chart || themeSeen.current === resolvedTheme) return;
    themeSeen.current = resolvedTheme;
    const p = palette;
    const main = mainRef.current;
    if (main) {
      main.applyOptions(mainSeriesColors(styleRef.current, p));
      if (styleRef.current === 'hollow') main.setData(buildMainData('hollow', baseRef.current, p).data);
    }
    volumeRef.current?.setData(volumeData(liveOnly ? candlesRef.current : historyCandles, p));
  }, [chart, resolvedTheme, palette, historyCandles, liveOnly]);

  /* ── indicators: overlays in pane 0, one native pane per pane-kind instance ── */
  useEffect(() => {
    if (!chart) return;
    syncIndicatorSeries({ chart, store: storeRef.current, results, candles, palette, stamp: resolvedTheme });
    // Panes are laid out by the library a frame or two after they are added; measure a few times.
    const frame = requestAnimationFrame(() => requestAnimationFrame(measure));
    const late = [150, 500].map((ms) => setTimeout(measure, ms));
    return () => {
      cancelAnimationFrame(frame);
      late.forEach(clearTimeout);
    };
  }, [chart, results, candles, palette, resolvedTheme, measure]);

  /* ── compare mode: % return lines on the left scale + relative-strength pane ── */
  useEffect(() => {
    if (!chart) return undefined;
    syncCompareSeries({ chart, store: compareStoreRef.current, compare, palette });
    const frame = requestAnimationFrame(() => requestAnimationFrame(measure));
    return () => cancelAnimationFrame(frame);
  }, [chart, compare, palette, measure]);

  /* ── strategy signals ────────────────────────────────────────────── */
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const markers = strategyResult?.signals ? buildStrategyMarkers(strategyResult, { gain: palette.up, loss: palette.down }, highlightTrade?.id ?? null) : [];
    try {
      if (!markersRef.current) markersRef.current = createSeriesMarkers(main, markers);
      else markersRef.current.setMarkers(markers);
    } catch (e) {
      console.debug('Marker update failed:', e);
    }
  }, [seriesVersion, strategyResult, highlightTrade, palette]);

  // Entry / exit price lines for the selected trade.
  useEffect(() => {
    const main = mainRef.current;
    if (!main || !highlightTrade) return undefined;
    const lines = [];
    const add = (price, title, color) => {
      if (typeof price !== 'number') return;
      lines.push(main.createPriceLine({ price, color, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title }));
    };
    add(highlightTrade.entryPrice, 'Entry', palette.up);
    add(highlightTrade.exitPrice, 'Exit', palette.down);
    return () => {
      for (const line of lines) {
        try {
          main.removePriceLine(line);
        } catch {
          // series replaced
        }
      }
    };
  }, [seriesVersion, highlightTrade, palette]);

  /* ── drawings: one primitive on the price series ─────────────────── */
  const primitiveRef = useRef(null);
  const drawingsOn = Array.isArray(drawings);
  const secs = useMemo(() => candleSeconds(candles), [candles]);
  useEffect(() => {
    const main = mainRef.current;
    if (!main || !drawingsOn) return undefined;
    const primitive = new DrawingsPrimitive();
    main.attachPrimitive(primitive);
    primitiveRef.current = primitive;
    return () => {
      try {
        main.detachPrimitive(primitive);
      } catch {
        // series already removed
      }
      if (primitiveRef.current === primitive) primitiveRef.current = null;
    };
  }, [seriesVersion, drawingsOn]);
  useEffect(() => {
    primitiveRef.current?.setState({ drawings: drawings || [], secs, selectedId: selectedDrawingId, highlightId: highlightDrawingId, palette });
  }, [seriesVersion, drawings, secs, selectedDrawingId, highlightDrawingId, palette]);
  useDrawingInteraction({
    chart,
    seriesRef: mainRef,
    primitiveRef,
    elementRef: containerRef,
    secs,
    candles,
    drawings: drawings || [],
    tool: drawingTool,
    magnet,
    selectedId: selectedDrawingId,
    editable: drawingsOn && drawingsEditable,
    onSelect: (id) => onSelectDrawing?.(id),
    onChange: (next) => onDrawingsChange?.(next),
    onToolDone: () => onDrawingToolDone?.(),
    onUndo: () => onDrawingsUndo?.(),
  });

  /* ── zoom to a trade ─────────────────────────────────────────────── */
  useEffect(() => {
    if (!chart || !focusRequest) return;
    try {
      chart.timeScale().setVisibleLogicalRange({ from: focusRequest.from, to: focusRequest.to });
    } catch {
      // range outside the data
    }
  }, [chart, focusRequest]);

  /* ── crosshair legend (rAF-throttled) ────────────────────────────── */
  useEffect(() => {
    if (!chart) return undefined;
    let frame = null;
    const onMove = (param) => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        const main = mainRef.current;
        if (!param.time || !param.seriesData || param.seriesData.size === 0 || !main) {
          setHover(null);
          onCrosshairRef.current?.(null);
          return;
        }
        const raw = candleMapRef.current.get(timeKey(param.time));
        const d = param.seriesData.get(main);
        const ohlc = raw
          ? { open: raw.open, high: raw.high, low: raw.low, close: raw.close }
          : d
            ? { open: d.open ?? d.value, high: d.high ?? d.value, low: d.low ?? d.value, close: d.close ?? d.value }
            : null;
        const volume = raw ? raw.volume : (volumeRef.current ? param.seriesData.get(volumeRef.current)?.value : null) ?? null;
        const snapshot = { time: param.time, ohlc, volume, values: readCrosshairValues(storeRef.current, param) };
        setHover(snapshot);
        onCrosshairRef.current?.(snapshot);
      });
    };
    chart.subscribeCrosshairMove(onMove);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      try {
        chart.unsubscribeCrosshairMove(onMove);
      } catch {
        // chart removed
      }
    };
  }, [chart]);

  /* ── live bar → price series (called per tick by the parent) ─────── */
  useImperativeHandle(
    ref,
    () => ({
      updateBar(bar) {
        const series = mainRef.current;
        if (!series || !bar) return;
        const p = paletteRef.current;
        const style = styleRef.current;
        // series.update() throws "Cannot update oldest data" for a time before the newest bar: drop such bars.
        const sec = timeToSec(bar.time);
        if (!Number.isFinite(sec) || sec < lastMainSecRef.current) return;
        lastMainSecRef.current = sec;
        const volume = volumeRef.current;
        if (volume && sec >= lastVolumeSecRef.current) {
          try {
            volume.update(volumeRow(bar, p));
            lastVolumeSecRef.current = sec;
          } catch (e) {
            console.debug('Live volume update skipped:', e);
          }
        }
        try {
          if (style === 'candles' || style === 'bars') {
            series.update({ time: bar.time, open: bar.open, high: bar.high, low: bar.low, close: bar.close });
          } else if (style === 'line' || style === 'area' || style === 'baseline') {
            series.update({ time: bar.time, value: bar.close });
          } else if (style === 'hollow') {
            series.update(hollowBar(bar, bar.open, p));
          } else if (style === 'heikin_ashi') {
            const haClose = (bar.open + bar.high + bar.low + bar.close) / 4;
            series.update({
              time: bar.time,
              open: bar.open,
              high: Math.max(bar.high, bar.open, haClose),
              low: Math.min(bar.low, bar.open, haClose),
              close: haClose,
            });
          }
        } catch (e) {
          console.debug('Live bar update skipped:', e);
        }
      },
    }),
    []
  );

  /* ── legend content ──────────────────────────────────────────────── */
  const last = candles[candles.length - 1] || null;
  const shown = hover?.ohlc ? { ...hover.ohlc, volume: hover.volume, time: hover.time } : last ? { ...last } : null;
  const up = shown ? shown.close >= shown.open : true;
  const boxByUid = new Map(paneBoxes.map((b) => [b.uid, b]));
  const topRows = results.filter((r) => !(itemKind(r) === 'pane' && boxByUid.has(r.inst.uid)));
  const paneRows = results.filter((r) => itemKind(r) === 'pane' && boxByUid.has(r.inst.uid));
  const collapsible = topRows.length > 3;
  const rowsVisible = !collapsible || (legendOpen ?? false);

  const renderRow = (item) => (
    <IndicatorLegendRow
      key={item.inst.uid}
      item={item}
      hover={hover ? (hover.values[item.inst.uid] ?? {}) : null}
      onToggle={() => onToggleIndicator?.(item.inst.uid)}
      onRemove={() => onRemoveIndicator?.(item.inst.uid)}
      onChangeParams={onChangeParams ? (params) => onChangeParams(item.inst.uid, params) : undefined}
    />
  );

  return (
    <div ref={hostRef} aria-busy={loading} data-assistant-target="chart_indicators" className={cn('relative min-w-0 w-full overflow-hidden', className)}>
      <div ref={containerRef} className={cn('min-w-0 w-full', heightClass, !candles.length && 'invisible')} />

      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        <div className="absolute top-2 left-3 flex max-w-[calc(100%-5rem)] flex-col items-start gap-1">
          {period && !liveOnly && <RangeReturn candles={candles} period={period} />}
          {shown && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-card/85 px-2 py-1 text-[11px]">
              <span className="font-mono text-muted-foreground tabular-nums">{formatLegendDate(shown.time)}</span>
              <span className="pointer-events-auto contents">
                <LegendItem label="O" hint="ohlc_open">{formatCurrency(shown.open)}</LegendItem>
                <LegendItem label="H" hint="ohlc_high">{formatCurrency(shown.high)}</LegendItem>
                <LegendItem label="L" hint="ohlc_low">{formatCurrency(shown.low)}</LegendItem>
                <LegendItem label="C" hint="ohlc_close" className={up ? 'text-gain' : 'text-loss'}>
                  {formatCurrency(shown.close)}
                </LegendItem>
                {showVolume && shown.volume ? <LegendItem label="Vol" hint="volume">{formatVolume(shown.volume)}</LegendItem> : null}
              </span>
            </div>
          )}
          {collapsible && (
            <Button
              variant="ghost"
              size="xs"
              className="pointer-events-auto h-5 gap-1 rounded-md bg-card/85 px-1.5 text-[11px]"
              onClick={() => setLegendOpen((v) => !v)}
              aria-expanded={legendOpen}
            >
              {rowsVisible ? <ChevronUp /> : <ChevronDown />}
              {topRows.length} indicators
            </Button>
          )}
          {rowsVisible && topRows.map(renderRow)}
        </div>

        {paneRows.map((item) => {
          const box = boxByUid.get(item.inst.uid);
          return (
            <div key={item.inst.uid} className="absolute top-(--pane-top) left-3 mt-1 max-w-[calc(100%-5rem)]" style={{ '--pane-top': `${box.top}px` }}>
              {renderRow(item)}
            </div>
          );
        })}
      </div>

      {loading && candles.length > 0 && (
        <div role="status" className="pointer-events-none absolute right-3 bottom-9 z-10 flex items-center gap-2 rounded-md border bg-popover px-2 py-1 text-[11px] text-muted-foreground shadow-float">
          <Spinner className="size-3" />
          Updating
        </div>
      )}

      {overlay}
    </div>
  );
});

export default ChartCanvas;
