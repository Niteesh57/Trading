import { useEffect, useRef, useState } from 'react';
import { createChart } from 'lightweight-charts';
import { useTheme } from '@/theme/ThemeProvider';
import { chartPalette } from '@/theme/chartTheme';
import { baseChartOptions, themeChartOptions } from './chartSeries';

/**
 * Creates one lightweight-charts instance per mount of `containerRef`, keeps its
 * width in sync with the container and re-applies theme colours on theme change.
 * Options are read once at mount.
 */
export function useLwChart(containerRef, { height, ...options }) {
  const { resolvedTheme } = useTheme();
  const [chart, setChart] = useState(null);
  const optionsRef = useRef({ height, ...options });
  // Sub-panes have fixed height classes; the observer above keeps charts in sync with them.

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const { height: h, ...rest } = optionsRef.current;
    const instance = createChart(container, {
      width: container.clientWidth > 0 ? container.clientWidth : 800,
      height: h,
      ...baseChartOptions(chartPalette(), rest),
    });
    setChart(instance);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height: boxHeight } = entry.contentRect;
          // The container's CSS height (responsive classes) is the source of truth for chart height.
          if (width > 0) instance.applyOptions(boxHeight > 0 ? { width, height: boxHeight } : { width });
        }
      });
      observer.observe(container);
    }

    return () => {
      if (observer) observer.disconnect();
      setChart(null);
      instance.remove();
    };
  }, [containerRef]);

  useEffect(() => {
    if (chart) chart.applyOptions(themeChartOptions(chartPalette()));
  }, [chart, resolvedTheme]);

  return { chart, resolvedTheme };
}

/** Mirrors the main chart's visible time range onto a sub-pane chart. */
export function useTimeSync(mainChart, chart) {
  useEffect(() => {
    if (!mainChart || !chart) return undefined;
    const handle = (range) => {
      if (!range) return;
      try {
        chart.timeScale().setVisibleRange(range);
      } catch {
        // range can be outside the sub-pane's data while it loads
      }
    };
    const ts = mainChart.timeScale();
    ts.subscribeVisibleTimeRangeChange(handle);
    return () => {
      try {
        ts.unsubscribeVisibleTimeRangeChange(handle);
      } catch {
        // main chart already removed
      }
    };
  }, [mainChart, chart]);
}
