import { useEffect, useRef } from 'react';
import { CandlestickSeries, HistogramSeries, LineSeries, LineStyle, createSeriesMarkers } from 'lightweight-charts';
import { useLwChart } from '@/components/chart/useLwChart';
import { mainSeriesOptions } from '@/components/chart/chartSeries';
import { cn } from '@/lib/utils';
import { OverlayPrimitive } from './overlayPrimitive';
import { EXIT_LABELS, premiumPalette } from './premiumTheme';

const INTRADAY_VISIBLE_BARS = 300; // intraday ranges hold thousands of bars; start zoomed on the latest ones
const RIGHT_PADDING_BARS = 14;

/**
 * Premium chart: candles from the analysis response (the exact bars the engine used), strategy zones and levels,
 * trade markers, the volume profile (P2) and a B-Xtrender pane (P1).
 * Remount with `key` when the interval changes: the time-axis format is fixed at creation.
 *
 *  showAllZones     also draw zones price never entered (otherwise: traded zones, the active zone, the selected trade's zone)
 *  highlightTrade   draws its entry / stop / target lines, zooms to it and labels its zone
 */
export default function PremiumChart({ data, intraday = false, highlightTrade = null, showAllZones = false, className }) {
  const containerRef = useRef(null);
  const mainRef = useRef(null);
  const { chart, resolvedTheme } = useLwChart(containerRef, { height: 620, timeVisible: intraday });

  useEffect(() => {
    if (!chart || !data?.candles?.length) return undefined;
    const p = premiumPalette();
    const candles = data.candles;
    const main = chart.addSeries(CandlestickSeries, mainSeriesOptions('candles', p), 0);
    main.setData(candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
    mainRef.current = main;

    // ── zones, levels and profile ──
    const overlay = new OverlayPrimitive();
    overlay.setPalette(p);
    const lastIdx = data.window.last;
    const lastTime = candles[candles.length - 1].time;
    const zones = [];
    for (const z of data.zones || []) {
      const active = z.state === 'armed' && (z.end?.i ?? lastIdx) >= lastIdx && z.entry == null;
      const traded = z.entry != null;
      const selected = Boolean(highlightTrade) && highlightTrade.zone_id === z.id;
      if (!(showAllZones || active || traded || selected)) continue;
      zones.push({ side: z.side, startT: z.start.t, anchorT: z.anchor?.t ?? z.start.t,
        endT: z.end?.t ?? lastTime, labelled: highlightTrade ? selected : active,
        outline: active || traded || selected, levels: z.levels });
    }
    overlay.setData({ zones, settings: data.settings, profile: data.profile || null, from: candles[0].time, to: lastTime });
    main.attachPrimitive(overlay);

    // ── trade markers ──
    const markers = [];
    for (const t of data.trades || []) {
      const long = t.side === 'long';
      if (t.entry.t >= candles[0].time) markers.push({ time: t.entry.t, position: long ? 'belowBar' : 'aboveBar', shape: long ? 'arrowUp' : 'arrowDown', color: long ? p.up : p.down, text: long ? 'Buy' : 'Sell short', size: 1 });
      for (const x of t.exits) {
        if (x.t < candles[0].time || x.reason === 'open_at_end') continue;
        const bad = String(x.reason).startsWith('stop');
        markers.push({ time: x.t, position: long ? 'aboveBar' : 'belowBar', shape: 'circle', color: bad ? p.down : p.up, text: EXIT_LABELS[x.reason] || x.reason, size: 0.7 });
      }
    }
    markers.sort((a, b) => a.time - b.time);
    const markerPlugin = createSeriesMarkers(main, markers);

    // ── B-Xtrender pane ──
    let bxMarkers = null;
    if (data.bx?.times?.length) {
      const { times, short, signal, turn_up: up, turn_down: down } = data.bx;
      const hist = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: { type: 'price', precision: 2, minMove: 0.01 } }, 1);
      hist.setData(
        times.map((time, i) => {
          const v = short[i];
          if (v == null) return { time };
          const rising = i > 0 && short[i - 1] != null && v > short[i - 1];
          return { time, value: v, color: v >= 0 ? (rising ? p.up : p.upSoft) : rising ? p.downSoft : p.down };
        })
      );
      const sig = chart.addSeries(LineSeries, { color: p.line, lineWidth: 1, priceLineVisible: false, lastValueVisible: true, title: 'B-Xtrender' }, 1);
      sig.setData(times.map((time, i) => ({ time, value: signal[i] })).filter((d) => d.value != null));
      const dots = [
        ...up.map((i) => ({ time: times[i], position: 'inBar', shape: 'circle', color: p.up, size: 0.4 })),
        ...down.map((i) => ({ time: times[i], position: 'inBar', shape: 'circle', color: p.down, size: 0.4 })),
      ].filter((d) => signal[times.indexOf(d.time)] != null);
      dots.sort((a, b) => a.time - b.time);
      bxMarkers = createSeriesMarkers(sig, dots);
    }
    try {
      const panes = chart.panes();
      panes[0]?.setStretchFactor(3.2); // price pane gets most of the height
      panes[1]?.setStretchFactor(1);
    } catch {
      // pane layout is cosmetic
    }

    chart.timeScale().applyOptions({ rightOffset: RIGHT_PADDING_BARS });
    if (intraday && candles.length > INTRADAY_VISIBLE_BARS) {
      chart.timeScale().setVisibleLogicalRange({ from: candles.length - INTRADAY_VISIBLE_BARS, to: candles.length + RIGHT_PADDING_BARS });
    } else {
      chart.timeScale().fitContent();
    }

    return () => {
      for (const plugin of [markerPlugin, bxMarkers]) {
        try {
          plugin?.detach?.();
        } catch {
          // series already removed
        }
      }
      try {
        main.detachPrimitive(overlay);
      } catch {
        // chart disposed
      }
      for (const pane of [...chart.panes()].reverse()) {
        for (const s of pane.getSeries()) {
          try {
            chart.removeSeries(s);
          } catch {
            // chart disposed
          }
        }
      }
      mainRef.current = null;
    };
  }, [chart, data, resolvedTheme, showAllZones, highlightTrade, intraday]);

  // Selected trade: entry / stop / target lines and a zoom to the trade.
  useEffect(() => {
    const main = mainRef.current;
    if (!chart || !main || !highlightTrade) return undefined;
    const p = premiumPalette();
    const lines = [];
    const add = (price, title, color) => {
      if (typeof price === 'number') lines.push(main.createPriceLine({ price, color, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title }));
    };
    const zone = data.zones?.find((z) => z.id === highlightTrade.zone_id);
    if (!zone) {
      add(highlightTrade.entry_px, 'Entry', p.line);
      add(highlightTrade.stop_px, 'Stop', p.down);
      add(highlightTrade.t1_px ?? highlightTrade.target_px, 'Target', p.up);
    }
    const first = data?.window?.first ?? 0;
    try {
      chart.timeScale().setVisibleLogicalRange({ from: highlightTrade.entry.i - first - 40, to: highlightTrade.exit.i - first + 40 });
    } catch {
      // range outside the data
    }
    return () => {
      for (const line of lines) {
        try {
          main.removePriceLine(line);
        } catch {
          // series replaced
        }
      }
    };
  }, [chart, data, highlightTrade, showAllZones]);

  return <div ref={containerRef} className={cn('h-[620px] w-full', className)} />;
}
