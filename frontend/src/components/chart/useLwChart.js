import { useEffect, useRef, useState } from 'react';
import { createChart } from 'lightweight-charts';
import { useTheme } from '@/theme/ThemeProvider';
import { chartPalette } from '@/theme/chartTheme';
import { baseChartOptions, themeChartOptions } from './chartSeries';

/**
 * Creates one lightweight-charts instance per mount of `containerRef`, keeps its
 * size in sync with the container and re-applies theme colours on theme change.
 * Options are read once at mount.
 */
export function useLwChart(containerRef, { height, ...options }) {
  const { resolvedTheme } = useTheme();
  const [chart, setChart] = useState(null);
  const optionsRef = useRef({ height, ...options });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const { height: h, ...rest } = optionsRef.current;
    let width = Math.max(1, container.clientWidth);
    let chartHeight = container.clientHeight || h;
    const baseOptions = baseChartOptions(chartPalette(), rest);
    const instance = createChart(container, {
      width,
      height: chartHeight,
      ...baseOptions,
      timeScale: { ...baseOptions.timeScale, lockVisibleTimeRangeOnResize: true },
      // A vertical swipe over a chart should still scroll the page on touch devices.
      handleScroll: { vertTouchDrag: false },
    });
    setChart(instance);

    let observer = null;
    let resizeFrame = 0;
    let stopped = false;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver((entries) => {
        if (stopped || !entries.length) return;
        const { width: boxWidth, height: boxHeight } = entries[entries.length - 1].contentRect;
        cancelAnimationFrame(resizeFrame);
        // Coalesce sidebar transitions / rotation into one canvas resize per frame.
        resizeFrame = requestAnimationFrame(() => {
          if (stopped) return;
          const nextWidth = Math.floor(boxWidth);
          const nextHeight = Math.floor(boxHeight || h);
          if (nextWidth <= 0 || (nextWidth === width && nextHeight === chartHeight)) return;
          width = nextWidth;
          chartHeight = nextHeight;
          instance.resize(width, chartHeight);
        });
      });
      observer.observe(container);
    }

    return () => {
      stopped = true;
      if (observer) observer.disconnect();
      cancelAnimationFrame(resizeFrame);
      setChart(null);
      // This hook's cleanup runs before its caller's series / marker cleanups. Let those
      // detach first: detaching after remove() can queue a draw against disposed canvases.
      // The microtask still destroys the chart (and cancels its pending draw) before paint.
      queueMicrotask(() => instance.remove());
    };
  }, [containerRef]);

  useEffect(() => {
    if (chart) chart.applyOptions(themeChartOptions(chartPalette()));
  }, [chart, resolvedTheme]);

  return { chart, resolvedTheme };
}
