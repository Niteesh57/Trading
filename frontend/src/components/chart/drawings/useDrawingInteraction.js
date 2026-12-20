import { useEffect, useRef } from 'react';
import { DRAWING_TYPES, findHit, logicalToSec, newDrawingId, secToLogical, snapPrice } from '@/lib/drawings';

const CLICK_SLOP = 4; // px: a press that moves less than this is a click (click-click drawing)

const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/**
 * Mouse, pen and touch editing of chart drawings on the price pane:
 *  - a drawing tool creates a drawing (one click for a level; click-click or press-drag for two-point tools)
 *  - the cursor tool selects, drags a whole drawing or one of its points; empty space still pans the chart
 *  - Delete removes the selected drawing, Escape cancels, Ctrl/Cmd+Z undoes
 * Changes are reported once per gesture through onChange(nextDrawings).
 */
export function useDrawingInteraction({
  chart, seriesRef, primitiveRef, elementRef, secs, candles, drawings, tool, magnet, selectedId, editable,
  onSelect, onChange, onToolDone, onUndo,
}) {
  const live = useRef({});
  useEffect(() => {
    live.current = { chart, secs, candles, drawings, tool, magnet, selectedId, editable, onSelect, onChange, onToolDone, onUndo };
  });
  const gesture = useRef(null); // { kind: 'create' | 'drag', ... }
  const block = useRef(false);

  useEffect(() => {
    const el = elementRef.current;
    if (!chart || !el) return undefined;

    const primitive = () => primitiveRef.current;
    const series = () => seriesRef.current;
    const local = (e) => {
      const rect = el.getBoundingClientRect();
      let left = 0;
      try {
        left = chart.priceScale('left').width() || 0;
      } catch {
        // no left scale
      }
      const x = e.clientX - rect.left - left;
      const y = e.clientY - rect.top;
      const width = chart.timeScale().width();
      let height = Infinity;
      try {
        height = chart.panes?.()[0]?.getHeight?.() ?? Infinity;
      } catch {
        // older API: single pane
      }
      return { x, y, width, inside: x >= 0 && x <= width && y >= 0 && y <= height };
    };
    const toPoint = ({ x, y }) => {
      const s = series();
      const { secs: ss, candles: cs, magnet: mg } = live.current;
      if (!s || !ss.length) return null;
      const logical = chart.timeScale().coordinateToLogical(x);
      let price = s.coordinateToPrice(y);
      if (logical == null || price == null || !(price > 0)) return null;
      let time = logicalToSec(ss, logical);
      if (mg) {
        const idx = Math.max(0, Math.min(cs.length - 1, Math.round(logical)));
        const snapped = snapPrice(cs[idx], y, (p) => s.priceToCoordinate(p));
        if (snapped != null) {
          price = snapped;
          time = ss[idx];
        }
      }
      return { time, price: Math.round(price * 10000) / 10000, logical };
    };
    const xy = (p) => primitive()?.xy(p) ?? null;
    const strip = ({ logical: _l, ...p }) => p; // eslint-disable-line no-unused-vars
    const setCursor = (c) => {
      el.style.cursor = c;
    };
    const finishCreate = (draft) => {
      const { drawings: list, onChange: change, onSelect: select, onToolDone: done } = live.current;
      const d = { ...draft, points: draft.points.map(strip) };
      change([...list, d]);
      select(d.id);
      done();
      primitive()?.setState({ draft: null });
    };

    const onPointerDown = (e) => {
      if (e.button !== 0 || !live.current.editable) return;
      const pos = local(e);
      if (!pos.inside) return;
      const { tool: tl, drawings: list, onSelect: select } = live.current;
      const g = gesture.current;
      if (tl !== 'cursor' || g?.kind === 'create') {
        const pt = toPoint(pos);
        if (!pt) return;
        block.current = true;
        e.stopPropagation();
        if (g?.kind === 'create' && g.awaiting) { // second click of click-click
          g.draft.points[1] = pt;
          gesture.current = null;
          finishCreate(g.draft);
          return;
        }
        const spec = DRAWING_TYPES[tl];
        if (!spec) return;
        const draft = { id: newDrawingId(), type: tl, points: spec.points === 1 ? [pt] : [pt, { ...pt }], source: 'user', created_at: Math.floor(Date.now() / 1000) };
        if (spec.points === 1) {
          finishCreate(draft);
          return;
        }
        gesture.current = { kind: 'create', draft, startX: pos.x, startY: pos.y, moved: false, awaiting: false };
        primitive()?.setState({ draft });
        el.setPointerCapture?.(e.pointerId);
        return;
      }
      const hit = findHit(list, pos.x, pos.y, xy, pos.width);
      if (!hit) {
        select(null);
        return;
      }
      block.current = true;
      e.stopPropagation();
      select(hit.drawing.id);
      if (hit.drawing.locked) return;
      const pt = toPoint(pos);
      if (!pt) return;
      gesture.current = { kind: 'drag', id: hit.drawing.id, part: hit.part, index: hit.index, start: pt, original: hit.drawing, preview: null, startX: pos.x, startY: pos.y };
      el.setPointerCapture?.(e.pointerId);
      setCursor(hit.part === 'point' ? 'grabbing' : 'move');
    };

    const onPointerMove = (e) => {
      const pos = local(e);
      const g = gesture.current;
      const { drawings: list, secs: ss, tool: tl, editable: canEdit } = live.current;
      if (g?.kind === 'create') {
        const pt = toPoint(pos);
        if (!pt) return;
        if (Math.hypot(pos.x - g.startX, pos.y - g.startY) > CLICK_SLOP) g.moved = true;
        g.draft = { ...g.draft, points: [g.draft.points[0], pt] };
        primitive()?.setState({ draft: g.draft });
        return;
      }
      if (g?.kind === 'drag') {
        const pt = toPoint(pos);
        if (!pt) return;
        const o = g.original;
        let points;
        if (g.part === 'point') {
          points = o.points.map((p, i) => (i === g.index ? (o.type === 'hline' ? { ...p, price: pt.price } : strip(pt)) : p));
        } else {
          const dl = pt.logical - g.start.logical;
          const dp = pt.price - g.start.price;
          points = o.points.map((p) => ({
            time: o.type === 'hline' ? p.time : logicalToSec(ss, secToLogical(ss, p.time) + dl),
            price: Math.max(0.0001, Math.round((p.price + dp) * 10000) / 10000),
          }));
        }
        g.preview = { ...o, points };
        primitive()?.setState({ drawings: list.map((d) => (d.id === g.id ? g.preview : d)) });
        return;
      }
      if (!canEdit) return;
      if (tl !== 'cursor') {
        setCursor(pos.inside ? 'crosshair' : '');
        return;
      }
      const hit = pos.inside ? findHit(list, pos.x, pos.y, xy, pos.width) : null;
      primitive()?.setState({ hoverId: hit?.drawing.id ?? null });
      setCursor(hit ? (hit.drawing.locked ? 'pointer' : hit.part === 'point' ? 'grab' : 'move') : '');
    };

    const onPointerUp = (e) => {
      const g = gesture.current;
      el.releasePointerCapture?.(e.pointerId);
      setTimeout(() => {
        block.current = false;
      }, 0);
      if (!g) return;
      if (g.kind === 'create') {
        if (g.moved) {
          gesture.current = null;
          finishCreate(g.draft);
        } else {
          g.awaiting = true; // click-click: wait for the second click
        }
        return;
      }
      gesture.current = null;
      setCursor('');
      if (g.kind === 'drag' && g.preview) {
        const { drawings: list, onChange: change } = live.current;
        change(list.map((d) => (d.id === g.id ? g.preview : d)));
      }
    };

    // lightweight-charts pans on mouse/touch events: swallow them while a drawing gesture owns the pointer.
    const guard = (e) => {
      const g = gesture.current;
      const moving = e.type === 'mousemove' || e.type === 'touchmove';
      if (block.current || (g && !(moving && g.awaiting))) e.stopPropagation();
    };
    const onKey = (e) => {
      if (isTyping(e.target)) return;
      const { selectedId: sel, drawings: list, onChange: change, onSelect: select, onToolDone: done, onUndo: undo, editable: canEdit } = live.current;
      if (!canEdit) return;
      if (e.key === 'Escape') {
        if (gesture.current?.kind === 'create') {
          gesture.current = null;
          primitive()?.setState({ draft: null });
        } else if (live.current.tool !== 'cursor') done();
        else select(null);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
        const target = list.find((d) => d.id === sel);
        if (!target || target.locked) return;
        e.preventDefault();
        change(list.filter((d) => d.id !== sel));
        select(null);
      } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo?.();
      }
    };

    el.addEventListener('pointerdown', onPointerDown, true);
    el.addEventListener('pointermove', onPointerMove, true);
    el.addEventListener('pointerup', onPointerUp, true);
    el.addEventListener('pointercancel', onPointerUp, true);
    for (const type of ['mousedown', 'mousemove', 'touchstart', 'touchmove']) el.addEventListener(type, guard, true);
    window.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('pointerdown', onPointerDown, true);
      el.removeEventListener('pointermove', onPointerMove, true);
      el.removeEventListener('pointerup', onPointerUp, true);
      el.removeEventListener('pointercancel', onPointerUp, true);
      for (const type of ['mousedown', 'mousemove', 'touchstart', 'touchmove']) el.removeEventListener(type, guard, true);
      window.removeEventListener('keydown', onKey);
      gesture.current = null;
      setCursor('');
    };
  }, [chart, elementRef, primitiveRef, seriesRef]);

  // Leaving a drawing tool drops an unfinished drawing.
  useEffect(() => {
    if (gesture.current?.kind === 'create' && tool === 'cursor') {
      gesture.current = null;
      primitiveRef.current?.setState({ draft: null });
    }
  }, [tool, primitiveRef]);
}
