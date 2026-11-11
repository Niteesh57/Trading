import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HistogramSeries, LineSeries } from 'lightweight-charts';
import { RotateCw, SlidersHorizontal, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/misc';
import { Hint, SkeletonChart } from '@/components/shared';
import { PeriodSelector, IntervalSelector, CandleStyleSelector } from '@/components/shared/ChartControls';
import { PERIOD_INTERVAL_RULES } from '@/lib/chartIntervals';
import { cn } from '@/lib/utils';
import { useTheme } from '@/theme/ThemeProvider';
import { chartPalette } from '@/theme/chartTheme';
import { formatCurrency, formatVolume, formatLegendDate } from '../utils/formatters';
import { INDICATORS_REGISTRY } from '../data/indicatorsRegistry';
import { getIndicatorChartSeries } from '../utils/indicatorsEngine';
import { isIndicatorActive } from '../hooks/useIndicatorSettings';
import { sanitizeSeriesData } from '../utils/candleTransformers';
import { CandleAggregator } from '../utils/candleAggregator';
import { liveSocket } from '../services/liveSocket';
import {
  SERIES_DOT_CLASSES,
  SERIES_TEXT_CLASSES,
  buildMainData,
  buildVolumeData,
  colorIndexFor,
  hollowBar,
  lineStyleOf,
  mainSeriesColors,
  mainSeriesOptions,
  mainSeriesType,
  seriesColor,
} from './chart/chartSeries';
import { useLwChart } from './chart/useLwChart';
import { MacdPane, OscillatorSubPane, RsiPane } from './chart/SubPanes';

const CHART_HEIGHT = 450;

const SMA_LINES = [
  { key: 'sma20', field: 'sma20', title: 'SMA 20', colorIdx: 0 },
  { key: 'sma50', field: 'sma50', title: 'SMA 50', colorIdx: 1 },
  { key: 'sma200', field: 'sma200', title: 'SMA 200', colorIdx: 2 },
];

const OVERLAY_INDICATORS = INDICATORS_REGISTRY.filter((ind) => ind.type === 'overlay' && ind.id !== 'Simple_Moving_Average');

function safeRemove(chart, series) {
  if (!chart || !series) return;
  try {
    chart.removeSeries(series);
  } catch {
    // chart already disposed
  }
}

function LegendItem({ label, hint, children, className }) {
  return (
    <span className="inline-flex items-baseline gap-1">
      <span className="text-muted-foreground">{hint ? <Hint id={hint}>{label}</Hint> : label}</span>
      <span className={cn('font-mono tabular-nums text-foreground', className)}>{children}</span>
    </span>
  );
}

export default function TradingChart({
  symbol,
  historyData,
  currentPeriod,
  onPeriodChange,
  currentInterval = '1d',
  onIntervalChange,
  loading,
  activeIndicators = {},
  onToggleIndicator,
  onOpenIndicatorsColumn,
  onOpenIndicatorModal,
  latestTick = null,
  isMarketOpen = undefined,
}) {
  const chartContainerRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const overlaysRef = useRef(new Map()); // key -> { items: [{ series, colorIdx }], source }
  const historyRef = useRef(historyData);
  const candleStyleRef = useRef('candles');

  const [candleStyle, setCandleStyle] = useState('candles');
  const [hoverLegend, setHoverLegend] = useState(null);
  const [liveLegend, setLiveLegend] = useState(null);

  const { resolvedTheme } = useTheme();

  // Main chart: created once per mount; theme colours re-applied by the hook.
  const { chart } = useLwChart(chartContainerRef, {
    height: CHART_HEIGHT,
    timeVisible: true,
    scaleMargins: { top: 0.08, bottom: 0.08 },
  });

  useEffect(() => {
    historyRef.current = historyData;
  }, [historyData]);

  useEffect(() => {
    candleStyleRef.current = candleStyle;
  }, [candleStyle]);

  /* ── Live stream state (enables seconds intervals) ─────────────────── */
  const [isLiveStreamConnected, setIsLiveStreamConnected] = useState(() => {
    if (isMarketOpen !== undefined) {
      return Boolean(isMarketOpen && typeof liveSocket !== 'undefined' && liveSocket.connectionState === 'connected');
    }
    return typeof liveSocket !== 'undefined' ? liveSocket.connectionState === 'connected' && liveSocket.isMarketOpen() : false;
  });

  useEffect(() => {
    if (typeof liveSocket === 'undefined') return undefined;
    return liveSocket.addStatusListener((state, marketStatus) => {
      const open =
        isMarketOpen !== undefined
          ? Boolean(isMarketOpen)
          : Boolean(marketStatus?.is_open || marketStatus?.is_live || liveSocket.isMarketOpen());
      setIsLiveStreamConnected(state === 'connected' && open);
    });
  }, [isMarketOpen]);

  const cleanCandles = useMemo(() => sanitizeSeriesData(historyData?.candles), [historyData?.candles]);
  const hasCandles = cleanCandles.length > 0;

  const isVolActive = isIndicatorActive('Volume', activeIndicators) || !!activeIndicators['Net%1Volume'];
  const isRSIActive = isIndicatorActive('Relative_Strength_Index', activeIndicators) || !!activeIndicators['Connors_RSI'];
  const isMACDActive = isIndicatorActive('MACD', activeIndicators);

  /* ── Crosshair legend (rAF-throttled) ───────────────────────────────── */
  useEffect(() => {
    if (!chart) return undefined;
    let frame = null;
    const onMove = (param) => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = null;
        const series = mainSeriesRef.current;
        if (!param.time || !param.seriesData || param.seriesData.size === 0 || !series) {
          setHoverLegend(null);
          return;
        }
        const d = param.seriesData.get(series);
        if (!d) return;
        const vol = volumeSeriesRef.current ? param.seriesData.get(volumeSeriesRef.current) : null;
        setHoverLegend({
          time: param.time,
          open: d.open ?? d.value,
          high: d.high ?? d.value,
          low: d.low ?? d.value,
          close: d.close ?? d.value,
          volume: vol?.value ?? null,
        });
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

  /* ── Price series: rebuilt when data or chart type changes ─────────── */
  useEffect(() => {
    if (!chart) return;
    safeRemove(chart, mainSeriesRef.current);
    mainSeriesRef.current = null;
    if (!hasCandles) return;

    const p = chartPalette();
    const { data, baseValue } = buildMainData(candleStyle, cleanCandles, p);
    const options = mainSeriesOptions(candleStyle, p);
    if (candleStyle === 'baseline') options.baseValue = { type: 'price', price: baseValue };
    const series = chart.addSeries(mainSeriesType(candleStyle), options);
    series.setData(data);
    try {
      // keep candles below indicator lines and above volume
      series.setSeriesOrder(0);
      volumeSeriesRef.current?.setSeriesOrder(0);
    } catch {
      // ordering is cosmetic
    }
    mainSeriesRef.current = series;
    chart.timeScale().fitContent();
    // resolvedTheme is read through chartPalette(); colours are refreshed by the theme effect below
  }, [chart, cleanCandles, hasCandles, candleStyle]);

  /* ── Volume histogram + main price-scale margins ───────────────────── */
  useEffect(() => {
    if (!chart) return;
    safeRemove(chart, volumeSeriesRef.current);
    volumeSeriesRef.current = null;

    const p = chartPalette();
    const data = isVolActive && historyData?.volumes?.length ? buildVolumeData(historyData.volumes, cleanCandles, p) : [];
    chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.08, bottom: data.length ? 0.22 : 0.08 } });
    if (!data.length) return;

    const series = chart.addSeries(HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: '' });
    series.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    series.setData(data);
    try {
      series.setSeriesOrder(0);
    } catch {
      // ordering is cosmetic
    }
    volumeSeriesRef.current = series;
  }, [chart, isVolActive, historyData?.volumes, cleanCandles]);

  /* ── Indicator overlays: tracked per key, added / removed / updated ─ */
  useEffect(() => {
    if (!chart) return;
    const map = overlaysRef.current;
    const p = chartPalette();
    const desired = new Set();
    const smaAll = isIndicatorActive('Simple_Moving_Average', activeIndicators);

    const sync = (key, buildPlots) => {
      desired.add(key);
      const entry = map.get(key);
      if (entry && entry.source === historyData) return;
      const plots = buildPlots();
      if (entry && entry.items.length === plots.length) {
        plots.forEach((plot, i) => entry.items[i].series.setData(plot.data));
        entry.source = historyData;
        return;
      }
      if (entry) entry.items.forEach((it) => safeRemove(chart, it.series));
      const items = plots.map((plot) => {
        const series = chart.addSeries(LineSeries, {
          color: seriesColor(p, plot.colorIdx),
          lineWidth: plot.lineWidth || 1.5,
          lineStyle: plot.lineStyle,
          title: plot.title,
        });
        series.setData(plot.data);
        return { series, colorIdx: plot.colorIdx };
      });
      map.set(key, { items, source: historyData });
    };

    if (hasCandles) {
      for (const sma of SMA_LINES) {
        if (!(smaAll || activeIndicators[sma.key])) continue;
        sync(sma.key, () => {
          const data = sanitizeSeriesData(historyData?.[sma.field]);
          return data.length ? [{ data, title: sma.title, colorIdx: sma.colorIdx, lineStyle: lineStyleOf(null) }] : [];
        });
      }

      for (const ind of OVERLAY_INDICATORS) {
        if (!isIndicatorActive(ind.id, activeIndicators)) continue;
        sync(ind.id, () => {
          let info = null;
          try {
            info = getIndicatorChartSeries(ind.id, cleanCandles);
          } catch {
            info = null;
          }
          return (info?.plots || [])
            .map((plot, i) => ({
              data: sanitizeSeriesData(plot.data),
              title: plot.title || ind.shortName,
              colorIdx: colorIndexFor(ind.id, i),
              lineWidth: plot.lineWidth,
              lineStyle: lineStyleOf(plot),
            }))
            .filter((plot) => plot.data.length > 0);
        });
      }
    }

    for (const [key, entry] of map) {
      if (desired.has(key)) continue;
      entry.items.forEach((it) => safeRemove(chart, it.series));
      map.delete(key);
    }
  }, [chart, historyData, cleanCandles, hasCandles, activeIndicators]);

  // Drop overlay bookkeeping when the chart instance goes away.
  useEffect(() => {
    const map = overlaysRef.current;
    return () => {
      map.clear();
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
    };
  }, [chart]);

  /* ── Theme change: recolour series in place, charts are kept ───────── */
  const themeAppliedRef = useRef(resolvedTheme);
  useEffect(() => {
    if (!chart || themeAppliedRef.current === resolvedTheme) return;
    themeAppliedRef.current = resolvedTheme;
    const p = chartPalette();
    const style = candleStyleRef.current;
    const main = mainSeriesRef.current;
    if (main) {
      main.applyOptions(mainSeriesColors(style, p));
      if (style === 'hollow') {
        const clean = sanitizeSeriesData(historyRef.current?.candles);
        main.setData(buildMainData('hollow', clean, p).data);
      }
    }
    if (volumeSeriesRef.current && historyRef.current?.volumes?.length) {
      const clean = sanitizeSeriesData(historyRef.current?.candles);
      volumeSeriesRef.current.setData(buildVolumeData(historyRef.current.volumes, clean, p));
    }
    for (const entry of overlaysRef.current.values()) {
      for (const it of entry.items) it.series.applyOptions({ color: seriesColor(p, it.colorIdx) });
    }
  }, [chart, resolvedTheme]);

  /* ── Live ticks → aggregated candle updates ────────────────────────── */
  const [aggregator] = useState(() => new CandleAggregator(currentInterval));

  useEffect(() => {
    aggregator.setInterval(currentInterval);
    if (cleanCandles.length) aggregator.seed(cleanCandles[cleanCandles.length - 1]);
  }, [aggregator, currentInterval, cleanCandles]);

  useEffect(() => {
    if (!latestTick || !mainSeriesRef.current) return;
    const aggResult = aggregator.addTick(latestTick);
    if (!aggResult || !aggResult.bar) return;

    const bar = aggResult.bar;
    const p = chartPalette();
    try {
      if (candleStyle === 'candles' || candleStyle === 'bars') {
        mainSeriesRef.current.update({ time: bar.time, open: bar.open, high: bar.high, low: bar.low, close: bar.close });
      } else if (candleStyle === 'line' || candleStyle === 'area' || candleStyle === 'baseline') {
        mainSeriesRef.current.update({ time: bar.time, value: bar.close });
      } else if (candleStyle === 'hollow') {
        mainSeriesRef.current.update(hollowBar(bar, bar.open, p));
      } else if (candleStyle === 'heikin_ashi') {
        const haClose = (bar.open + bar.high + bar.low + bar.close) / 4;
        mainSeriesRef.current.update({
          time: bar.time,
          open: bar.open,
          high: Math.max(bar.high, bar.open, haClose),
          low: Math.min(bar.low, bar.open, haClose),
          close: haClose,
        });
      }

      if (volumeSeriesRef.current && bar.volume) {
        volumeSeriesRef.current.update({
          time: bar.time,
          value: bar.volume,
          color: bar.close >= bar.open ? p.upSoft : p.downSoft,
        });
      }

      setLiveLegend({
        source: historyRef.current,
        time: bar.time,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume,
      });
    } catch (e) {
      console.debug('Live tick update error:', e);
    }
  }, [aggregator, latestTick, candleStyle]);

  /* ── Toolbar handlers ──────────────────────────────────────────────── */
  const handlePeriod = useCallback(
    (period) => {
      if (!period || !onPeriodChange) return;
      const rule = PERIOD_INTERVAL_RULES[String(period).toLowerCase()] || PERIOD_INTERVAL_RULES['6mo'];
      const supported = rule.allowedIntervals.includes(String(currentInterval || '').toLowerCase());
      onPeriodChange(period, supported ? currentInterval : rule.defaultInterval);
    },
    [onPeriodChange, currentInterval]
  );

  const handleInterval = useCallback(
    (next) => {
      if (!next) return;
      if (onIntervalChange) onIntervalChange(next);
      else if (onPeriodChange) onPeriodChange(currentPeriod, next);
    },
    [onIntervalChange, onPeriodChange, currentPeriod]
  );

  const handleRetry = useCallback(() => {
    if (!onPeriodChange) return;
    const rule = PERIOD_INTERVAL_RULES[String(currentPeriod || '').toLowerCase()] || PERIOD_INTERVAL_RULES['6mo'];
    onPeriodChange(currentPeriod, rule.defaultInterval);
  }, [onPeriodChange, currentPeriod]);

  const openIndicators = onOpenIndicatorModal || onOpenIndicatorsColumn;

  const otherActiveOscillators = useMemo(
    () =>
      INDICATORS_REGISTRY.filter(
        (ind) =>
          ind.type === 'oscillator' &&
          ind.id !== 'Relative_Strength_Index' &&
          ind.id !== 'Connors_RSI' &&
          ind.id !== 'rsi' &&
          ind.id !== 'MACD' &&
          ind.id !== 'Volume' &&
          isIndicatorActive(ind.id, activeIndicators)
      ),
    [activeIndicators]
  );

  const activeChips = useMemo(
    () => INDICATORS_REGISTRY.filter((ind) => ind.id !== 'Volume' && isIndicatorActive(ind.id, activeIndicators)),
    [activeIndicators]
  );

  const latestLegend = useMemo(() => {
    if (!hasCandles) return null;
    const last = cleanCandles[cleanCandles.length - 1];
    const vols = historyData?.volumes;
    return {
      time: last.time,
      open: last.open,
      high: last.high,
      low: last.low,
      close: last.close,
      volume: vols?.length ? vols[vols.length - 1].value : null,
    };
  }, [hasCandles, cleanCandles, historyData?.volumes]);

  // A live bar only counts for the history it was aggregated on.
  const legend = hoverLegend || (liveLegend?.source === historyData ? liveLegend : null) || latestLegend;
  const legendUp = legend ? legend.close >= legend.open : true;
  const noData = historyData && !hasCandles;

  return (
    <Card className="overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <PeriodSelector value={currentPeriod} onChange={handlePeriod} />
        <IntervalSelector
          value={currentInterval}
          currentPeriod={currentPeriod}
          onChange={handleInterval}
          isLiveConnected={isLiveStreamConnected}
        />
        <CandleStyleSelector value={candleStyle} onChange={setCandleStyle} />

        <div className="mx-1 hidden h-5 w-px bg-border sm:block" />

        <Hint id="indicators">
          <Button variant="outline" size="sm" onClick={openIndicators} disabled={!openIndicators}>
            <SlidersHorizontal />
            Indicators
            {activeChips.length > 0 && (
              <Badge variant="secondary" className="ml-0.5 min-w-5 font-mono tabular-nums">
                {activeChips.length}
              </Badge>
            )}
          </Button>
        </Hint>

        <Hint id="chart_volume_toggle">
          <Button
            variant={isVolActive ? 'secondary' : 'ghost'}
            size="xs"
            aria-pressed={isVolActive}
            onClick={() => onToggleIndicator?.('Volume')}
          >
            Volume
          </Button>
        </Hint>

        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeChips.map((chip) => (
              <Hint key={chip.id} label={`Remove ${chip.name}`}>
                <button
                  type="button"
                  onClick={() => onToggleIndicator?.(chip.id)}
                  className="inline-flex h-6 items-center gap-1.5 rounded-md border bg-card px-2 text-[11px] font-medium text-foreground transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className={cn('size-2 rounded-full', SERIES_DOT_CLASSES[colorIndexFor(chip.id)])} />
                  {chip.shortName}
                  <X className="size-3 text-muted-foreground" />
                </button>
              </Hint>
            ))}
          </div>
        )}
      </div>

      {/* Main chart */}
      <div className="relative">
        {legend && (
          <div className="pointer-events-none absolute top-2 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-card/85 px-2 py-1 text-[11px]">
            <span className="font-mono text-muted-foreground tabular-nums">{formatLegendDate(legend.time)}</span>
            <span className="pointer-events-auto contents">
              <LegendItem label="O" hint="ohlc_open">{formatCurrency(legend.open)}</LegendItem>
              <LegendItem label="H" hint="ohlc_high">{formatCurrency(legend.high)}</LegendItem>
              <LegendItem label="L" hint="ohlc_low">{formatCurrency(legend.low)}</LegendItem>
              <LegendItem label="C" hint="ohlc_close" className={legendUp ? 'text-gain' : 'text-loss'}>
                {formatCurrency(legend.close)}
              </LegendItem>
              {legend.volume ? <LegendItem label="Vol" hint="volume">{formatVolume(legend.volume)}</LegendItem> : null}
              {historyData?.signals?.rsi_value && isRSIActive ? (
                <LegendItem label="RSI" hint="rsi" className={SERIES_TEXT_CLASSES[colorIndexFor('Relative_Strength_Index')]}>
                  {historyData.signals.rsi_value.toFixed(1)}
                </LegendItem>
              ) : null}
              {historyData?.signals?.atr && activeIndicators['Average_True_Range'] ? (
                <LegendItem label="ATR" hint="atr">{formatCurrency(historyData.signals.atr)}</LegendItem>
              ) : null}
            </span>
          </div>
        )}

        {loading && hasCandles && (
          <div className="absolute top-2 right-3 z-10 flex items-center gap-2 rounded-md border bg-popover px-2 py-1 text-[11px] text-muted-foreground shadow-float">
            <Spinner className="size-3" />
            Updating
          </div>
        )}

        <div ref={chartContainerRef} className={cn('h-[320px] w-full sm:h-[450px]', !hasCandles && 'invisible')} />

        {!hasCandles && (
          <div className="absolute inset-0 z-20 p-3">
            <SkeletonChart className="h-full" />
            {noData && !loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center">
                <p className="text-sm font-medium">No chart data</p>
                <p className="max-w-xs text-[13px] text-muted-foreground">
                  Couldn&apos;t load candles for {symbol}. Retrying automatically.
                </p>
                {onPeriodChange && (
                  <Button variant="outline" size="sm" onClick={handleRetry} className="mt-1">
                    <RotateCw />
                    Retry
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sub-panes */}
      {hasCandles && isRSIActive && (
        <RsiPane
          rsi={historyData?.rsi}
          mainChart={chart}
          value={historyData?.signals?.rsi_value ?? null}
          status={historyData?.signals?.rsi_status}
        />
      )}
      {hasCandles && isMACDActive && (
        <MacdPane macd={historyData?.macd} mainChart={chart} status={historyData?.signals?.macd_status} />
      )}
      {hasCandles &&
        otherActiveOscillators.map((osc) => (
          <OscillatorSubPane
            key={osc.id}
            indicator={osc}
            candles={historyData?.candles || []}
            mainChart={chart}
            onRemove={() => onToggleIndicator?.(osc.id)}
          />
        ))}
    </Card>
  );
}
