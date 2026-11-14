import { useCallback, useId, useRef, useState } from 'react';

/* ── Geometry shared by the strike bar charts ─────────────────────────── */
export const SVG_W = 1000;
export const SVG_H = 390;
export const LEFT = 68;
export const RIGHT = 32;
export const PLOT_W = SVG_W - LEFT - RIGHT;

export const AXIS_TEXT = 'fill-muted-foreground font-mono text-[10px]';

/** useId() output is not always safe inside url(#…); strip anything but word chars. */
export function useSvgId(prefix) {
  const raw = useId();
  return `${prefix}-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/** Map a pointer event to SVG user-space coordinates (respects preserveAspectRatio letterboxing). */
export function toSvgPoint(svg, clientX, clientY) {
  const ctm = svg?.getScreenCTM?.();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  return pt.matrixTransform(ctm.inverse());
}

/**
 * Hover tracking for bar charts where each strike owns a column of width `step`.
 * Returns the hovered strike row plus tooltip position (px, relative to the container).
 */
export function useStrikeHover(strikes, step) {
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const [hover, setHover] = useState(null);

  const onMouseMove = useCallback(
    (e) => {
      const container = containerRef.current;
      const p = toSvgPoint(svgRef.current, e.clientX, e.clientY);
      if (!container || !p || !strikes.length) return setHover(null);
      if (p.x < LEFT || p.x > SVG_W - RIGHT) return setHover(null);
      const idx = Math.floor((p.x - LEFT) / step);
      if (idx < 0 || idx >= strikes.length) return setHover(null);
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setHover({ row: strikes[idx], idx, x, y, flip: x > rect.width / 2 });
    },
    [strikes, step]
  );
  const onMouseLeave = useCallback(() => setHover(null), []);

  return { containerRef, svgRef, hover, onMouseMove, onMouseLeave };
}
