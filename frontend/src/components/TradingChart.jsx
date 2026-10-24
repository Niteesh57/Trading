import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  createChart,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  BaselineSeries,
  HistogramSeries,
  ColorType,
  CrosshairMode,
  LineStyle
} from 'lightweight-charts';
import { Activity, Sliders, Eye, TrendingUp, X, Plus, BarChart2 } from 'lucide-react';
import { formatCurrency, formatVolume, formatLegendDate } from '../utils/formatters';
import { INDICATORS_REGISTRY } from '../data/indicatorsRegistry';
import { getIndicatorChartSeries } from '../utils/indicatorsEngine';
import { isIndicatorActive } from '../hooks/useIndicatorSettings';
import { ButtonCreativeTop } from './ui_layouts/ButtonCreativeTop';
import { GlacialSwitch } from './ui_layouts/GlacialSwitch';
import { GlossyGlassButton } from './ui_layouts/GlossyGlassButton';
import { ChartSkeleton } from './ui_layouts/GlassSkeleton';
import { CandleStyleSelector } from './ui_layouts/CandleStyleSelector';
import { IntervalSelector, PERIOD_INTERVAL_RULES } from './ui_layouts/IntervalSelector';
import {
  computeHeikinAshi,
  computeHollowCandles,
  computeOHLCBars,
  computeLineSeries,
  computeAreaSeries,
  computeBaselineSeries,
  sanitizeSeriesData,
} from '../utils/candleTransformers';
import { CandleAggregator } from '../utils/candleAggregator';
import { liveSocket } from '../services/liveSocket';

const TIMEFRAMES = [
  { label: '1D', period: '1d', interval: '5m' },
  { label: '5D', period: '5d', interval: '15m' },
  { label: '1M', period: '1mo', interval: '1d' },
  { label: '3M', period: '3mo', interval: '1d' },
  { label: '6M', period: '6mo', interval: '1d' }, // Default
  { label: '1Y', period: '1y', interval: '1d' },
  { label: '2Y', period: '2y', interval: '1wk' },
  { label: '5Y', period: '5y', interval: '1wk' },
  { label: 'MAX', period: 'max', interval: '1mo' },
];

// GlacialSwitch options — convert TIMEFRAMES for tactile glass slider
const TIMEFRAME_SWITCH_OPTIONS = TIMEFRAMES.map((tf) => ({
  value: tf.period,
  label: tf.label,
}));

/**
 * Dynamic Sub-Chart Component for any standard Oscillator (Chaikin Osc, ATR, ADR, AO, CCI, etc.)
 */
function OscillatorSubPane({ indicator, candles, mainChart, onRemove }) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);
  const [latestReading, setLatestReading] = useState(null);

  useEffect(() => {
    if (!containerRef.current || !candles || candles.length === 0) return;

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = 125;

    const chart = createChart(container, {
      width,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#09090b' },
        textColor: '#cbd5e1',
        fontSize: 11,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: { vertLines: { color: 'rgba(255, 255, 255, 0.04)' }, horzLines: { color: 'rgba(255, 255, 255, 0.04)' } },
      rightPriceScale: { borderColor: '#27272a', scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { borderColor: '#27272a', visible: true },
    });
    chartRef.current = chart;

    const seriesInfo = getIndicatorChartSeries(indicator.id, candles);
    if (seriesInfo && seriesInfo.plots) {
      seriesInfo.plots.forEach((plot) => {
        if (plot.isHistogram) {
          const histSeries = typeof chart.addSeries === 'function'
            ? chart.addSeries(HistogramSeries, { title: plot.title || indicator.shortName })
            : chart.addHistogramSeries({ title: plot.title || indicator.shortName });
          const histData = plot.data.map((d) => ({
            time: d.time,
            value: d.value,
            color: d.value >= 0 ? 'rgba(16, 185, 129, 0.7)' : 'rgba(239, 68, 68, 0.7)',
          }));
          const cleanHist = sanitizeSeriesData(histData);
          histSeries.setData(cleanHist);
          if (cleanHist.length > 0) setLatestReading(cleanHist[cleanHist.length - 1].value);
        } else {
          const lineStyle = plot.lineStyle === 'dashed'
            ? LineStyle.Dashed
            : plot.lineStyle === 'dotted'
            ? LineStyle.Dotted
            : LineStyle.Solid;
          const lineSeries = typeof chart.addSeries === 'function'
            ? chart.addSeries(LineSeries, {
                color: plot.color || indicator.color || '#2563eb',
                lineWidth: 1.5,
                lineStyle,
                title: plot.title || indicator.shortName,
              })
            : chart.addLineSeries({
                color: plot.color || indicator.color || '#2563eb',
                lineWidth: 1.5,
                lineStyle,
                title: plot.title || indicator.shortName,
              });
          const cleanPlot = sanitizeSeriesData(plot.data);
          lineSeries.setData(cleanPlot);
          if (cleanPlot.length > 0) setLatestReading(cleanPlot[cleanPlot.length - 1].value);
        }
      });
    }

    chart.timeScale().fitContent();

    let handleTimeRange = null;
    if (mainChart) {
      handleTimeRange = (range) => {
        if (range && chartRef.current) {
          chartRef.current.timeScale().setVisibleRange(range);
        }
      };
      mainChart.timeScale().subscribeVisibleTimeRangeChange(handleTimeRange);
    }

    const handleResize = () => {
      if (chartRef.current && container) {
        chartRef.current.applyOptions({ width: container.clientWidth });
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (mainChart && handleTimeRange) {
        try {
          mainChart.timeScale().unsubscribeVisibleTimeRangeChange(handleTimeRange);
        } catch (e) {}
      }
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [indicator.id, candles, mainChart]);

  return (
    <div style={{ borderTop: '1px solid var(--border-light)', backgroundColor: 'var(--bg-nested)', position: 'relative' }}>
      <div
        style={{
          position: 'absolute',
          top: '6px',
          left: '14px',
          right: '14px',
          zIndex: 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          pointerEvents: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <span
            style={{
              fontSize: '0.72rem',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              color: indicator.color || 'var(--primary)',
              background: 'var(--bg-well)',
              padding: '1px 6px',
              borderRadius: '4px',
              border: '1px solid var(--border)',
            }}
          >
            {indicator.name} ({indicator.shortName})
          </span>
          {latestReading !== null && (
            <span
              style={{
                fontSize: '0.72rem',
                fontFamily: 'var(--font-mono)',
                fontWeight: 700,
                color: 'var(--text-main)',
                background: 'var(--bg-well)',
                padding: '1px 5px',
                borderRadius: '3px',
              }}
            >
              {typeof latestReading === 'number' ? latestReading.toFixed(2) : latestReading}
            </span>
          )}
        </div>
        {onRemove && (
          <button
            onClick={onRemove}
            style={{
              pointerEvents: 'auto',
              border: '1px solid var(--border)',
              background: 'var(--bg-well)',
              borderRadius: '4px',
              padding: '1px 6px',
              cursor: 'pointer',
              color: 'var(--text-muted)',
              fontSize: '0.72rem',
              display: 'flex',
              alignItems: 'center',
              lineHeight: 1.2,
            }}
            title={`Close ${indicator.name}`}
          >
            ✕
          </button>
        )}
      </div>
      <div ref={containerRef} style={{ width: '100%', height: '125px' }} />
    </div>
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
  const rsiContainerRef = useRef(null);
  const macdContainerRef = useRef(null);

  const mainChartRef = useRef(null);
  const mainSeriesRef = useRef(null);
  const volumeSeriesRef = useRef(null);
  const [mainChartInstance, setMainChartInstance] = useState(null);
  const rsiChartRef = useRef(null);
  const macdChartRef = useRef(null);

  // Candle / Chart style: 'candles' | 'hollow' | 'heikin_ashi' | 'bars' | 'line' | 'area' | 'baseline'
  const [candleStyle, setCandleStyle] = useState('candles');

  // Monitor live socket connection AND market open state to enable/disable sub-minute seconds intervals
  const [isLiveStreamConnected, setIsLiveStreamConnected] = useState(() => {
    if (isMarketOpen !== undefined) {
      return Boolean(isMarketOpen && typeof liveSocket !== 'undefined' && liveSocket.connectionState === 'connected');
    }
    return typeof liveSocket !== 'undefined'
      ? liveSocket.connectionState === 'connected' && liveSocket.isMarketOpen()
      : false;
  });

  useEffect(() => {
    if (typeof liveSocket !== 'undefined') {
      const unsub = liveSocket.addStatusListener((state, marketStatus) => {
        const open = isMarketOpen !== undefined
          ? Boolean(isMarketOpen)
          : Boolean(marketStatus?.is_open || marketStatus?.is_live || liveSocket.isMarketOpen());
        setIsLiveStreamConnected(state === 'connected' && open);
      });
      return unsub;
    }
  }, [isMarketOpen]);

  // Ensure currentInterval is strictly allowed for currentPeriod (auto-correct if period was changed externally or initial mismatch)
  useEffect(() => {
    const rule = PERIOD_INTERVAL_RULES[String(currentPeriod || '').toLowerCase()];
    if (rule && !rule.allowedIntervals.includes(String(currentInterval || '').toLowerCase())) {
      const fallback = rule.defaultInterval;
      if (onIntervalChange) {
        onIntervalChange(fallback);
      } else if (onPeriodChange) {
        onPeriodChange(currentPeriod, fallback);
      }
    }
  }, [currentPeriod, currentInterval, onIntervalChange, onPeriodChange]);

  // Legend data on hover
  const [legendData, setLegendData] = useState(null);

  // Helper to add series safely across versions
  const addSeries = (chart, SeriesType, options) => {
    if (typeof chart.addSeries === 'function') {
      return chart.addSeries(SeriesType, options);
    } else if (SeriesType === CandlestickSeries && typeof chart.addCandlestickSeries === 'function') {
      return chart.addCandlestickSeries(options);
    } else if (SeriesType === BarSeries && typeof chart.addBarSeries === 'function') {
      return chart.addBarSeries(options);
    } else if (SeriesType === LineSeries && typeof chart.addLineSeries === 'function') {
      return chart.addLineSeries(options);
    } else if (SeriesType === AreaSeries && typeof chart.addAreaSeries === 'function') {
      return chart.addAreaSeries(options);
    } else if (SeriesType === BaselineSeries && typeof chart.addBaselineSeries === 'function') {
      return chart.addBaselineSeries(options);
    } else if (SeriesType === HistogramSeries && typeof chart.addHistogramSeries === 'function') {
      return chart.addHistogramSeries(options);
    }
    return null;
  };

  // Build and update main chart
  useEffect(() => {
    if (!chartContainerRef.current) return;

    if (mainChartRef.current) {
      mainChartRef.current.remove();
      mainChartRef.current = null;
      setMainChartInstance(null);
    }

    const container = chartContainerRef.current;
    const width = container.clientWidth > 0 ? container.clientWidth : 800;
    const height = 450;

    const chart = createChart(container, {
      width,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#09090b' },
        textColor: '#cbd5e1',
        fontSize: 12,
        fontFamily: "'JetBrains Mono', 'Inter', monospace",
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.04)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.04)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#52525b',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#27272a',
        },
        horzLine: {
          color: '#52525b',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#27272a',
        },
      },
      rightPriceScale: {
        borderColor: '#27272a',
        scaleMargins: {
          top: 0.08,
          bottom: activeIndicators['Net%1Volume'] || activeIndicators['volume'] ? 0.22 : 0.08,
        },
      },
      timeScale: {
        borderColor: '#27272a',
        timeVisible: true,
        secondsVisible: false,
      },
    });

    mainChartRef.current = chart;
    setMainChartInstance(chart);

    const cleanCandles = sanitizeSeriesData(historyData?.candles);
    if (!cleanCandles || cleanCandles.length === 0) {
      return;
    }

    // 1. Price Series: Render based on selected candle variety
    let mainSeries = null;
    if (candleStyle === 'candles') {
      mainSeries = addSeries(chart, CandlestickSeries, {
        upColor: '#10b981',
        downColor: '#ef4444',
        borderUpColor: '#10b981',
        borderDownColor: '#ef4444',
        wickUpColor: '#10b981',
        wickDownColor: '#ef4444',
      });
      mainSeries.setData(cleanCandles);
    } else if (candleStyle === 'hollow') {
      mainSeries = addSeries(chart, CandlestickSeries, {
        upColor: '#10b981',
        downColor: '#ef4444',
        borderUpColor: '#10b981',
        borderDownColor: '#ef4444',
        wickUpColor: '#10b981',
        wickDownColor: '#ef4444',
      });
      mainSeries.setData(computeHollowCandles(cleanCandles));
    } else if (candleStyle === 'heikin_ashi') {
      mainSeries = addSeries(chart, CandlestickSeries, {
        upColor: '#10b981',
        downColor: '#ef4444',
        borderUpColor: '#10b981',
        borderDownColor: '#ef4444',
        wickUpColor: '#10b981',
        wickDownColor: '#ef4444',
      });
      mainSeries.setData(computeHeikinAshi(cleanCandles));
    } else if (candleStyle === 'bars') {
      mainSeries = addSeries(chart, BarSeries, {
        upColor: '#10b981',
        downColor: '#ef4444',
      });
      mainSeries.setData(computeOHLCBars(cleanCandles));
    } else if (candleStyle === 'area') {
      mainSeries = addSeries(chart, AreaSeries, {
        topColor: 'rgba(37, 99, 235, 0.42)',
        bottomColor: 'rgba(37, 99, 235, 0.02)',
        lineColor: '#2563eb',
        lineWidth: 2,
        priceLineVisible: true,
      });
      mainSeries.setData(computeAreaSeries(cleanCandles));
    } else if (candleStyle === 'baseline') {
      const baseRes = computeBaselineSeries(cleanCandles);
      mainSeries = addSeries(chart, BaselineSeries, {
        baseValue: { type: 'price', price: baseRes.baseValue },
        topFillColor1: 'rgba(16, 185, 129, 0.28)',
        topFillColor2: 'rgba(16, 185, 129, 0.05)',
        topLineColor: '#10b981',
        bottomFillColor1: 'rgba(239, 68, 68, 0.05)',
        bottomFillColor2: 'rgba(239, 68, 68, 0.28)',
        bottomLineColor: '#ef4444',
        priceLineVisible: true,
      });
      mainSeries.setData(baseRes.data);
    } else {
      // 'line'
      mainSeries = addSeries(chart, LineSeries, {
        color: '#2563eb',
        lineWidth: 2,
        priceLineVisible: true,
      });
      mainSeries.setData(computeLineSeries(cleanCandles));
    }
    mainSeriesRef.current = mainSeries;

    // 2. Volume Series
    let volumeSeries = null;
    const isVolActive = isIndicatorActive('Volume', activeIndicators) || !!activeIndicators['Net%1Volume'];
    if (isVolActive && historyData.volumes && historyData.volumes.length > 0) {
      const cleanVolumes = sanitizeSeriesData(historyData.volumes);
      if (cleanVolumes.length > 0) {
        volumeSeries = addSeries(chart, HistogramSeries, {
          priceFormat: { type: 'volume' },
          priceScaleId: '',
        });
        volumeSeries.priceScale().applyOptions({
          scaleMargins: { top: 0.8, bottom: 0 },
        });
        volumeSeries.setData(cleanVolumes);
        volumeSeriesRef.current = volumeSeries;
      }
    }

    // 3. Built-in Overlays: SMA 20, 50, 200
    const isSmaActive = isIndicatorActive('Simple_Moving_Average', activeIndicators);
    if ((isSmaActive || activeIndicators['sma20']) && historyData.sma20 && historyData.sma20.length > 0) {
      const s20Data = sanitizeSeriesData(historyData.sma20);
      if (s20Data.length > 0) {
        const s20Series = addSeries(chart, LineSeries, { color: '#2563eb', lineWidth: 1.5, title: 'SMA 20' });
        s20Series.setData(s20Data);
      }
    }
    if ((isSmaActive || activeIndicators['sma50']) && historyData.sma50 && historyData.sma50.length > 0) {
      const s50Data = sanitizeSeriesData(historyData.sma50);
      if (s50Data.length > 0) {
        const s50Series = addSeries(chart, LineSeries, { color: '#f59e0b', lineWidth: 1.5, title: 'SMA 50' });
        s50Series.setData(s50Data);
      }
    }
    if ((isSmaActive || activeIndicators['sma200']) && historyData.sma200 && historyData.sma200.length > 0) {
      const s200Data = sanitizeSeriesData(historyData.sma200);
      if (s200Data.length > 0) {
        const s200Series = addSeries(chart, LineSeries, { color: '#8b5cf6', lineWidth: 1.5, title: 'SMA 200' });
        s200Series.setData(s200Data);
      }
    }

    // 4. Dynamic Overlays from 56 Registry (Chandelier Exit, Bollinger Bands, EMA, WMA, DEMA, Hull MA, Donchian, Keltner, ENV, Ichimoku, etc.)
    INDICATORS_REGISTRY.forEach((ind) => {
      if (ind.id === 'Simple_Moving_Average') return;
      if (ind.type === 'overlay' && isIndicatorActive(ind.id, activeIndicators)) {
        const seriesInfo = getIndicatorChartSeries(ind.id, cleanCandles);
        if (seriesInfo && seriesInfo.plots) {
          seriesInfo.plots.forEach((plot) => {
            const lineStyle = plot.lineStyle === 'dashed'
              ? LineStyle.Dashed
              : plot.lineStyle === 'dotted'
              ? LineStyle.Dotted
              : LineStyle.Solid;
            const lineSeries = addSeries(chart, LineSeries, {
              color: plot.color || ind.color || '#2563eb',
              lineWidth: plot.lineWidth || 1.5,
              lineStyle: lineStyle,
              title: plot.title || ind.shortName,
            });
            if (lineSeries && plot.data && plot.data.length > 0) {
              lineSeries.setData(sanitizeSeriesData(plot.data));
            }
          });
        }
      }
    });

    chart.timeScale().fitContent();

    let animFrameId = null;
    const handleCrosshair = (param) => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      animFrameId = requestAnimationFrame(() => {
        if (!param.time || !param.seriesData || param.seriesData.size === 0) {
          if (historyData.candles.length > 0) {
            const latest = historyData.candles[historyData.candles.length - 1];
            const latestVol = historyData.volumes && historyData.volumes.length > 0
              ? historyData.volumes[historyData.volumes.length - 1].value
              : null;
            setLegendData({
              time: latest.time,
              open: latest.open,
              high: latest.high,
              low: latest.low,
              close: latest.close,
              volume: latestVol,
            });
          }
          return;
        }

        const pData = param.seriesData.get(mainSeries);
        if (pData) {
          setLegendData({
            time: param.time,
            open: pData.open ?? pData.value,
            high: pData.high ?? pData.value,
            low: pData.low ?? pData.value,
            close: pData.close ?? pData.value,
            volume: null,
          });
        }
      });
    };

    chart.subscribeCrosshairMove(handleCrosshair);

    const handleResize = () => {
      if (mainChartRef.current && container && container.clientWidth > 0) {
        mainChartRef.current.applyOptions({ width: container.clientWidth });
      }
    };

    let resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined' && container) {
      resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.contentRect.width > 0 && mainChartRef.current) {
            mainChartRef.current.applyOptions({ width: entry.contentRect.width });
          }
        }
      });
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', handleResize);

    return () => {
      if (animFrameId) cancelAnimationFrame(animFrameId);
      try {
        chart.unsubscribeCrosshairMove(handleCrosshair);
      } catch (e) {}
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) resizeObserver.disconnect();
      mainSeriesRef.current = null;
      volumeSeriesRef.current = null;
      if (mainChartRef.current) {
        mainChartRef.current.remove();
        mainChartRef.current = null;
        setMainChartInstance(null);
      }
    };
  }, [historyData, candleStyle, activeIndicators]);

  // Real-time tick aggregator for all resolutions including sub-minute seconds (1s, 2s, 3s, 5s)
  const aggregatorRef = useRef(new CandleAggregator(currentInterval));

  useEffect(() => {
    aggregatorRef.current.setInterval(currentInterval);
    const cleanCandles = sanitizeSeriesData(historyData?.candles);
    if (cleanCandles.length) {
      aggregatorRef.current.seed(cleanCandles[cleanCandles.length - 1]);
    }
  }, [currentInterval, historyData?.candles]);

  useEffect(() => {
    if (!latestTick || !mainSeriesRef.current) return;
    const aggResult = aggregatorRef.current.addTick(latestTick);
    if (!aggResult || !aggResult.bar) return;

    const bar = aggResult.bar;
    try {
      if (candleStyle === 'candles' || candleStyle === 'bars') {
        mainSeriesRef.current.update(bar);
      } else if (candleStyle === 'line' || candleStyle === 'area' || candleStyle === 'baseline') {
        mainSeriesRef.current.update({ time: bar.time, value: bar.close });
      } else if (candleStyle === 'hollow') {
        const isUpVsOpen = bar.close >= bar.open;
        const color = isUpVsOpen ? '#ffffff' : '#ef4444';
        const borderColor = bar.close >= bar.open ? '#10b981' : '#ef4444';
        mainSeriesRef.current.update({
          ...bar,
          color,
          borderColor,
          wickColor: borderColor,
        });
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
          color: bar.close >= bar.open ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)',
        });
      }

      setLegendData({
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
  }, [latestTick, candleStyle]);

  // Sub-Chart: RSI (14)
  const isRSIActive = isIndicatorActive('Relative_Strength_Index', activeIndicators) || !!activeIndicators['Connors_RSI'];
  useEffect(() => {
    if (!isRSIActive || !rsiContainerRef.current) {
      if (rsiChartRef.current) {
        rsiChartRef.current.remove();
        rsiChartRef.current = null;
      }
      return;
    }

    if (rsiChartRef.current) {
      rsiChartRef.current.remove();
      rsiChartRef.current = null;
    }

    const container = rsiContainerRef.current;
    const width = container.clientWidth || 800;
    const height = 130;

    const rsiChart = createChart(container, {
      width,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#09090b' },
        textColor: '#cbd5e1',
        fontSize: 11,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: { vertLines: { color: 'rgba(255, 255, 255, 0.04)' }, horzLines: { color: 'rgba(255, 255, 255, 0.04)' } },
      rightPriceScale: { borderColor: '#27272a', scaleMargins: { top: 0.1, bottom: 0.1 } },
      timeScale: { borderColor: '#27272a', visible: false },
    });

    rsiChartRef.current = rsiChart;

    if (historyData && historyData.rsi && historyData.rsi.length > 0) {
      const rsiSeries = addSeries(rsiChart, LineSeries, {
        color: '#8b5cf6',
        lineWidth: 1.5,
        title: 'RSI (14)',
      });
      const cleanRsi = sanitizeSeriesData(historyData.rsi);
      if (cleanRsi.length > 0) {
        rsiSeries.setData(cleanRsi);
      }

      rsiSeries.createPriceLine({ price: 70, color: '#ef4444', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OB 70' });
      rsiSeries.createPriceLine({ price: 30, color: '#10b981', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OS 30' });
      rsiSeries.createPriceLine({ price: 50, color: '#cbd5e1', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false });

      rsiChart.timeScale().fitContent();

      let handleRsiTimeRange = null;
      const mainChart = mainChartRef.current;
      if (mainChart) {
        handleRsiTimeRange = (range) => {
          if (range && rsiChartRef.current) {
            rsiChartRef.current.timeScale().setVisibleRange(range);
          }
        };
        mainChart.timeScale().subscribeVisibleTimeRangeChange(handleRsiTimeRange);
      }

      return () => {
        if (mainChart && handleRsiTimeRange) {
          try {
            mainChart.timeScale().unsubscribeVisibleTimeRangeChange(handleRsiTimeRange);
          } catch (e) {}
        }
        if (rsiChartRef.current) {
          rsiChartRef.current.remove();
          rsiChartRef.current = null;
        }
      };
    }

    return () => {
      if (rsiChartRef.current) {
        rsiChartRef.current.remove();
        rsiChartRef.current = null;
      }
    };
  }, [isRSIActive, historyData]);

  // Sub-Chart: MACD
  const isMACDActive = isIndicatorActive('MACD', activeIndicators);
  useEffect(() => {
    if (!isMACDActive || !macdContainerRef.current) {
      if (macdChartRef.current) {
        macdChartRef.current.remove();
        macdChartRef.current = null;
      }
      return;
    }

    if (macdChartRef.current) {
      macdChartRef.current.remove();
      macdChartRef.current = null;
    }

    const container = macdContainerRef.current;
    const width = container.clientWidth || 800;
    const height = 130;

    const macdChart = createChart(container, {
      width,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#09090b' },
        textColor: '#cbd5e1',
        fontSize: 11,
        fontFamily: "'JetBrains Mono', monospace",
      },
      grid: { vertLines: { color: 'rgba(255, 255, 255, 0.04)' }, horzLines: { color: 'rgba(255, 255, 255, 0.04)' } },
      rightPriceScale: { borderColor: '#27272a', scaleMargins: { top: 0.1, bottom: 0.1 } },
      timeScale: { borderColor: '#27272a', visible: true },
    });

    macdChartRef.current = macdChart;

    if (historyData && historyData.macd && historyData.macd.length > 0) {
      const cleanHist = sanitizeSeriesData(historyData.macd.map((m) => ({
        time: m.time,
        value: m.histogram,
        color: (m.histogram || 0) >= 0 ? 'rgba(16, 185, 129, 0.65)' : 'rgba(239, 68, 68, 0.65)',
      })));
      if (cleanHist.length > 0) {
        const histSeries = addSeries(macdChart, HistogramSeries, { title: 'Hist' });
        histSeries.setData(cleanHist);
      }

      const cleanMacd = sanitizeSeriesData(historyData.macd.map((m) => ({ time: m.time, value: m.macd })));
      if (cleanMacd.length > 0) {
        const macdLineSeries = addSeries(macdChart, LineSeries, { color: '#2563eb', lineWidth: 1.5, title: 'MACD' });
        macdLineSeries.setData(cleanMacd);
      }

      const cleanSignal = sanitizeSeriesData(historyData.macd.map((m) => ({ time: m.time, value: m.signal })));
      if (cleanSignal.length > 0) {
        const signalLineSeries = addSeries(macdChart, LineSeries, { color: '#f59e0b', lineWidth: 1.5, title: 'Signal' });
        signalLineSeries.setData(cleanSignal);
      }

      macdChart.timeScale().fitContent();

      let handleMacdTimeRange = null;
      const mainChart = mainChartRef.current;
      if (mainChart) {
        handleMacdTimeRange = (range) => {
          if (range && macdChartRef.current) {
            macdChartRef.current.timeScale().setVisibleRange(range);
          }
        };
        mainChart.timeScale().subscribeVisibleTimeRangeChange(handleMacdTimeRange);
      }

      return () => {
        if (mainChart && handleMacdTimeRange) {
          try {
            mainChart.timeScale().unsubscribeVisibleTimeRangeChange(handleMacdTimeRange);
          } catch (e) {}
        }
        if (macdChartRef.current) {
          macdChartRef.current.remove();
          macdChartRef.current = null;
        }
      };
    }

    return () => {
      if (macdChartRef.current) {
        macdChartRef.current.remove();
        macdChartRef.current = null;
      }
    };
  }, [isMACDActive, historyData]);

  // List of all active secondary oscillators from 56 registry (excluding RSI & MACD which have dedicated panes, and Volume)
  const otherActiveOscillators = useMemo(() => {
    return INDICATORS_REGISTRY.filter(
      (ind) =>
        ind.type === 'oscillator' &&
        ind.id !== 'Relative_Strength_Index' &&
        ind.id !== 'Connors_RSI' &&
        ind.id !== 'rsi' &&
        ind.id !== 'MACD' &&
        ind.id !== 'Volume' &&
        isIndicatorActive(ind.id, activeIndicators)
    );
  }, [activeIndicators]);

  // List of active indicator objects for toolbar chips (excluding Volume which has its own chip)
  const activeChips = useMemo(() => {
    return INDICATORS_REGISTRY.filter((ind) => ind.id !== 'Volume' && isIndicatorActive(ind.id, activeIndicators));
  }, [activeIndicators]);

  if (!historyData || !historyData.candles || historyData.candles.length === 0) {
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: 460 }}>
        <ChartSkeleton />
        {historyData && (!historyData.candles || historyData.candles.length === 0) && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0, 0, 0, 0.85)',
              backdropFilter: 'none',
              WebkitBackdropFilter: 'none',
              borderRadius: '12px',
              border: '1px solid #27272a',
              gap: '10px',
              zIndex: 10,
              padding: '20px',
              textAlign: 'center',
            }}
          >
            <div style={{ color: '#f8fafc', fontWeight: 700, fontSize: '0.95rem' }}>
              Reconnecting to Market Feed...
            </div>
            <div style={{ color: '#94a3b8', fontSize: '0.78rem', maxWidth: '320px' }}>
              Restoring candlestick feed for {symbol}. Retrying automatically.
            </div>
            {onPeriodChange && (
              <button
                type="button"
                onClick={() => {
                  const tf = TIMEFRAMES.find((t) => t.period === currentPeriod) || TIMEFRAMES[0];
                  onPeriodChange(tf.period, tf.interval);
                }}
                style={{
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  padding: '6px 14px',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(37, 99, 235, 0.35)',
                }}
              >
                Retry Now
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="chart-card">
      {/* Chart Top Toolbar */}
      <div className="chart-toolbar" style={{ position: 'relative', zIndex: 50 }}>
        {/* ── Tactile Glass Timeframe Range Switcher ── */}
        <GlacialSwitch
          options={TIMEFRAME_SWITCH_OPTIONS}
          value={currentPeriod}
          onChange={(period) => {
            const rule = PERIOD_INTERVAL_RULES[String(period).toLowerCase()] || PERIOD_INTERVAL_RULES['6mo'];
            const isSupported = rule.allowedIntervals.includes(String(currentInterval || '').toLowerCase());
            const nextInterval = isSupported ? currentInterval : rule.defaultInterval;
            if (onPeriodChange) {
              onPeriodChange(period, nextInterval);
            }
          }}
          mode="segment"
          size="sm"
          accentColor="blue"
        />

        {/* ── Dynamic Interval / Resolution Selector (auto-adapts to period) ── */}
        <IntervalSelector
          value={currentInterval}
          currentPeriod={currentPeriod}
          onChange={(newInterval) => {
            if (onIntervalChange) {
              onIntervalChange(newInterval);
            } else if (onPeriodChange) {
              onPeriodChange(currentPeriod, newInterval);
            }
          }}
          isLiveConnected={isLiveStreamConnected}
        />

        {/* ── All 7 Candle & Chart Varieties Selector ── */}
        <CandleStyleSelector
          value={candleStyle}
          onChange={setCandleStyle}
        />

        {/* ── Indicators Toolbar: GlossyGlassButton + Active Chips ── */}
        <div className="indicators-toolbar">
          {/* Main "Indicators (fx)" button — Image 2 glossy green pill style */}
          <GlossyGlassButton
            variant="blue"
            size="sm"
            icon={Sliders}
            onClick={onOpenIndicatorModal || onOpenIndicatorsColumn}
            title="Open Indicator Library"
          >
            Indicators{activeChips.length > 0 ? ` (${activeChips.length})` : ''}
          </GlossyGlassButton>

          {/* Active Indicator Pills from registry */}
          {activeChips.map((chip) => (
            <div
              key={chip.id}
              className="indicator-toggle-chip active"
              onClick={() => onToggleIndicator(chip.id)}
              title={`Toggle ${chip.name} (${chip.tvCode})`}
            >
              <span className="indicator-color-dot" style={{ backgroundColor: chip.color || '#2563eb' }} />
              <span>{chip.shortName}</span>
              <X size={11} style={{ opacity: 0.6 }} />
            </div>
          ))}

          {/* Volume toggle */}
          <div
            className={`indicator-toggle-chip ${isIndicatorActive('Volume', activeIndicators) ? 'active' : ''}`}
            onClick={() => onToggleIndicator('Volume')}
          >
            <span className="indicator-color-dot" style={{ backgroundColor: '#10b981' }} />
            <span>Volume</span>
          </div>
        </div>
      </div>

      {/* Main Chart Canvas Area */}
      <div className="chart-viewport">
        {/* Dynamic Crosshair / OHLCV Legend */}
        {legendData && (
          <div className="chart-legend-overlay">
            <div className="chart-legend-item">
              Date: <span>{formatLegendDate(legendData.time)}</span>
            </div>
            <div className="chart-legend-item">
              O: <span>{formatCurrency(legendData.open)}</span>
            </div>
            <div className="chart-legend-item">
              H: <span>{formatCurrency(legendData.high)}</span>
            </div>
            <div className="chart-legend-item">
              L: <span>{formatCurrency(legendData.low)}</span>
            </div>
            <div className="chart-legend-item">
              C: <span style={{ color: (legendData.close >= legendData.open) ? '#10b981' : '#ef4444' }}>
                {formatCurrency(legendData.close)}
              </span>
            </div>
            {legendData.volume && (
              <div className="chart-legend-item">
                Vol: <span>{formatVolume(legendData.volume)}</span>
              </div>
            )}
            {historyData?.signals?.rsi_value && isRSIActive && (
              <div className="chart-legend-item">
                RSI: <span style={{ color: '#8b5cf6' }}>{historyData.signals.rsi_value.toFixed(1)}</span>
              </div>
            )}
            {historyData?.signals?.atr && activeIndicators['Average_True_Range'] && (
              <div className="chart-legend-item">
                ATR: <span style={{ color: '#ec4899' }}>{formatCurrency(historyData.signals.atr)}</span>
              </div>
            )}
          </div>
        )}

        {loading && (
          <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', zIndex: 20, background: '#141418', backdropFilter: 'none', WebkitBackdropFilter: 'none', padding: '0.8rem 1.5rem', borderRadius: 'var(--g-r-xs)', border: '1px solid #27272a', boxShadow: 'var(--g-shadow-card)', color: '#ffffff', fontSize: '0.85rem' }}>
            Updating historical data...
          </div>
        )}

        <div ref={chartContainerRef} style={{ width: '100%', height: '450px' }} />
      </div>

      {/* Sub-Chart 1: RSI (14) */}
      {isRSIActive && (
        <div style={{ borderTop: '1px solid #27272a', backgroundColor: '#09090b', position: 'relative' }}>
          <div style={{ position: 'absolute', top: '6px', left: '14px', zIndex: 10, fontSize: '0.72rem', fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#8b5cf6' }}>
            RSI (14) {historyData?.signals?.rsi_value ? `• ${historyData.signals.rsi_value.toFixed(1)} (${historyData.signals.rsi_status})` : ''}
          </div>
          <div ref={rsiContainerRef} style={{ width: '100%', height: '130px' }} />
        </div>
      )}

      {/* Sub-Chart 2: MACD */}
      {isMACDActive && (
        <div style={{ borderTop: '1px solid #27272a', backgroundColor: '#09090b', position: 'relative' }}>
          <div style={{ position: 'absolute', top: '6px', left: '14px', zIndex: 10, fontSize: '0.72rem', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-secondary)' }}>
            MACD (12, 26, 9) {historyData?.signals?.macd_status ? `• ${historyData.signals.macd_status}` : ''}
          </div>
          <div ref={macdContainerRef} style={{ width: '100%', height: '130px' }} />
        </div>
      )}

      {/* Sub-Chart 3: Dynamic Secondary Oscillators (Chaikin Osc, ATR, ADR, AO, CCI, CMO, CHOP, BBTrend, etc.) */}
      {otherActiveOscillators.map((osc) => (
        <OscillatorSubPane
          key={osc.id}
          indicator={osc}
          candles={historyData?.candles || []}
          mainChart={mainChartInstance}
          onRemove={() => onToggleIndicator(osc.id)}
        />
      ))}
    </div>
  );
}
