/**
 * lightweight-charts series primitive that paints chart drawings (levels, trend lines, rays, Fibonacci, zones)
 * on the price pane. Used by the full-screen chart (editable) and by chat result cards (read-only).
 *
 * setState({ drawings, secs, selectedId, highlightId, hoverId, draft, palette })
 *   secs        candle seconds, to place a drawing's time on the bar scale (see lib/drawings secToLogical)
 *   draft       a drawing being created (drawn like a selected one)
 *   palette     { foreground, background, line, up, down }
 */
import { AI_DRAWING_COLORS, DEFAULT_DRAWING_COLOR, FIB_RATIOS, drawingName, fibLines, rayEnd, secToLogical } from '@/lib/drawings';
const FIB_FILL = { 0.5: true, 0.618: true }; // the 0.5-0.618 band ("golden pocket") gets a light fill

export class DrawingsPrimitive {
  constructor() {
    this._state = { drawings: [], secs: [], selectedId: null, highlightId: null, hoverId: null, draft: null, palette: null };
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
    this._view = { zOrder: () => 'top', renderer: () => ({ draw: (target) => this._draw(target) }) };
  }

  attached({ chart, series, requestUpdate }) {
    this._chart = chart;
    this._series = series;
    this._requestUpdate = requestUpdate;
  }

  detached() {
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
  }

  setState(patch) {
    this._state = { ...this._state, ...patch };
    this._requestUpdate?.();
  }

  updateAllViews() {}

  paneViews() {
    return [this._view];
  }

  /** Pane pixel position of a {time, price} point; x is null when the chart has no bars yet. */
  xy(point) {
    if (!this._chart || !this._series || !point) return null;
    const logical = secToLogical(this._state.secs, point.time);
    const x = logical == null ? null : this._chart.timeScale().logicalToCoordinate(logical);
    const y = this._series.priceToCoordinate(point.price);
    return { x: x ?? null, y: y ?? null };
  }

  color(d) {
    if (d.color && !d.color.startsWith('var(')) return d.color;
    if (d.color && typeof window !== 'undefined') {
      const v = getComputedStyle(document.documentElement).getPropertyValue(d.color.slice(4, -1)).trim();
      if (v) return v;
    }
    if (d.source === 'ai') return AI_DRAWING_COLORS[d.type] || AI_DRAWING_COLORS.hline;
    return this._state.palette?.line || DEFAULT_DRAWING_COLOR;
  }

  _draw(target) {
    const { drawings, draft, selectedId, highlightId, hoverId } = this._state;
    if (!this._chart || !this._series) return;
    target.useBitmapCoordinateSpace(({ context: ctx, bitmapSize, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, bitmapSize.width, bitmapSize.height);
      ctx.clip();
      const env = { ctx, w: bitmapSize.width / hr, hr, vr };
      for (const d of drawings) {
        if (d.hidden) continue;
        const emphasis = d.id === highlightId ? 'highlight' : d.id === selectedId ? 'selected' : d.id === hoverId ? 'hover' : null;
        this._drawOne(env, d, emphasis);
      }
      if (draft) this._drawOne(env, draft, 'selected');
      ctx.restore();
    });
  }

  _drawOne(env, d, emphasis) {
    const pts = d.points.map((p) => this.xy(p));
    if (pts.some((p) => !p || p.y == null)) return;
    const { ctx, hr, vr, w } = env;
    const color = this.color(d);
    const width = (emphasis === 'highlight' ? 3 : emphasis ? 2 : 1.25) * hr;
    const X = (x) => Math.round(x * hr) + 0.5;
    const Y = (y) => Math.round(y * vr) + 0.5;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(d.source === 'ai' ? [6 * hr, 4 * hr] : []);
    if (emphasis === 'highlight') {
      ctx.shadowColor = color;
      ctx.shadowBlur = 8 * hr;
    }
    const line = (x1, y1, x2, y2) => {
      ctx.beginPath();
      ctx.moveTo(X(x1), Y(y1));
      ctx.lineTo(X(x2), Y(y2));
      ctx.stroke();
    };
    const [a, b] = pts;
    if (d.type === 'hline') {
      line(0, a.y, w, a.y);
      this._label(env, `${drawingName(d)}  ${d.points[0].price.toFixed(2)}`, w - 8, a.y - 4, color, 'right');
    } else if (a.x == null || (b && b.x == null)) {
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
      return;
    } else if (d.type === 'trend') {
      line(a.x, a.y, b.x, b.y);
      if (d.label || d.source === 'ai') this._label(env, drawingName(d), Math.max(a.x, b.x), Math.min(a.y, b.y) - 6, color, 'right');
    } else if (d.type === 'ray') {
      const end = rayEnd(a.x, a.y, b.x, b.y, w);
      line(a.x, a.y, end.x, end.y);
      if (d.label || d.source === 'ai') this._label(env, drawingName(d), b.x, b.y - 6, color, 'left');
    } else if (d.type === 'rect') {
      const left = Math.min(a.x, b.x);
      const top = Math.min(a.y, b.y);
      ctx.globalAlpha = emphasis ? 0.2 : 0.12;
      ctx.fillRect(Math.round(left * hr), Math.round(top * vr), Math.round(Math.abs(b.x - a.x) * hr), Math.round(Math.abs(b.y - a.y) * vr));
      ctx.globalAlpha = 1;
      ctx.strokeRect(X(left), Y(top), Math.round(Math.abs(b.x - a.x) * hr), Math.round(Math.abs(b.y - a.y) * vr));
      this._label(env, drawingName(d), left + 4, top - 4, color, 'left');
    } else if (d.type === 'fib') {
      const left = Math.min(a.x, b.x);
      const right = Math.max(Math.max(a.x, b.x), left + 80);
      const levels = fibLines(d);
      const yOf = (price) => this._series.priceToCoordinate(price);
      for (let i = 0; i < levels.length - 1; i++) {
        if (!FIB_FILL[levels[i].ratio]) continue;
        const y1 = yOf(levels[i].price);
        const y2 = yOf(levels[i + 1].price);
        if (y1 == null || y2 == null) continue;
        ctx.globalAlpha = 0.1;
        ctx.fillRect(Math.round(left * hr), Math.round(Math.min(y1, y2) * vr), Math.round((right - left) * hr), Math.round(Math.abs(y2 - y1) * vr));
        ctx.globalAlpha = 1;
      }
      for (const lv of levels) {
        const y = yOf(lv.price);
        if (y == null) continue;
        line(left, y, right, y);
        this._label(env, `${(lv.ratio * 100).toFixed(1)}%  ${lv.price.toFixed(2)}`, left + 4, y - 3, color, 'left');
      }
      ctx.setLineDash([2 * hr, 3 * hr]);
      ctx.lineWidth = hr;
      line(a.x, a.y, b.x, b.y);
      if (d.label || d.source === 'ai') this._label(env, drawingName(d), right, Math.min(a.y, b.y) - 16, color, 'right');
    }
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    if (emphasis === 'selected' || emphasis === 'highlight') {
      for (const p of pts) {
        if (p.x == null) continue;
        const x = d.type === 'hline' ? null : p.x;
        if (x == null) continue;
        ctx.beginPath();
        ctx.arc(Math.round(x * hr), Math.round(p.y * vr), 4.5 * hr, 0, Math.PI * 2);
        ctx.fillStyle = this._state.palette?.background || 'white';
        ctx.fill();
        ctx.lineWidth = 1.5 * hr;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
    }
  }

  _label(env, text, x, y, color, align) {
    const { ctx, hr, vr } = env;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.setLineDash([]);
    ctx.font = `${Math.round(11 * hr)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3 * hr;
    ctx.strokeStyle = this._state.palette?.background || 'white';
    ctx.strokeText(text, Math.round(x * hr), Math.round(y * vr));
    ctx.fillStyle = color;
    ctx.fillText(text, Math.round(x * hr), Math.round(y * vr));
    ctx.restore();
  }
}

export { FIB_RATIOS };
