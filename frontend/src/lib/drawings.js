/**
 * Chart drawings: horizontal levels, trend lines, rays, Fibonacci retracements and zones.
 *
 * A drawing is plain JSON, saved per user and symbol: { id, type, points: [{ time, price }], color?, label?, source: 'user'|'ai',
 * hidden?, locked?, note? }. `time` is unix seconds of a bar, so a drawing stays on its bar when the timeframe changes.
 * Pure helpers only (no DOM, no chart), so they run in node tests.
 */
import { timeToSec } from './chartData.js';

export const DRAWING_TYPES = {
  hline: { label: 'Horizontal level', points: 1 },
  trend: { label: 'Trend line', points: 2 },
  ray: { label: 'Ray', points: 2 },
  fib: { label: 'Fibonacci retracement', points: 2 },
  rect: { label: 'Zone', points: 2 },
};
export const FIB_RATIOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
export const DRAWING_COLORS = ['#2962ff', '#16a34a', '#dc2626', '#f59e0b', '#9333ea', '#0891b2', '#64748b'];
/** Colours of drawings the assistant adds when the result does not name one (dashed lines mark them as AI). */
export const AI_DRAWING_COLORS = { hline: '#7c3aed', trend: '#2563eb', ray: '#2563eb', fib: '#9333ea', rect: '#d97706' };
export const DEFAULT_DRAWING_COLOR = '#2962ff';
export const MAX_DRAWINGS = 200;

let counter = 0;
export function newDrawingId() {
  counter = (counter + 1) % 1e6;
  return `d${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}

/** Seconds of every candle, ascending. */
export function candleSeconds(candles) {
  return (candles || []).map((c) => timeToSec(c.time)).filter(Number.isFinite);
}

/** Typical seconds between bars (median of the last 60 gaps). */
export function barStep(secs) {
  const gaps = [];
  for (let i = Math.max(1, secs.length - 60); i < secs.length; i++) gaps.push(secs[i] - secs[i - 1]);
  if (!gaps.length) return 86400;
  gaps.sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)] || 86400;
}

/** Fractional bar index of a time; times outside the data are extrapolated by the typical bar step. */
export function secToLogical(secs, t) {
  const n = secs.length;
  if (!n || !Number.isFinite(t)) return null;
  if (n === 1) return 0;
  const step = barStep(secs);
  if (t <= secs[0]) return (t - secs[0]) / step;
  if (t >= secs[n - 1]) return n - 1 + (t - secs[n - 1]) / step;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (secs[mid] <= t) lo = mid;
    else hi = mid;
  }
  return lo + (t - secs[lo]) / (secs[hi] - secs[lo]);
}

/** Inverse of secToLogical, rounded to whole seconds. */
export function logicalToSec(secs, logical) {
  const n = secs.length;
  if (!n || !Number.isFinite(logical)) return null;
  if (n === 1) return secs[0];
  const step = barStep(secs);
  if (logical <= 0) return Math.round(secs[0] + logical * step);
  if (logical >= n - 1) return Math.round(secs[n - 1] + (logical - (n - 1)) * step);
  const i = Math.floor(logical);
  return Math.round(secs[i] + (logical - i) * (secs[i + 1] - secs[i]));
}

/** Retracement lines of a Fibonacci drawing: 0% at the second point, 100% at the first. */
export function fibLines(drawing) {
  const [a, b] = drawing.points;
  if (!a || !b) return [];
  return FIB_RATIOS.map((ratio) => ({ ratio, price: b.price + (a.price - b.price) * ratio }));
}

/** Default text for a drawing's label. */
export function drawingName(d) {
  if (d.label) return d.label;
  const base = DRAWING_TYPES[d.type]?.label || 'Drawing';
  return d.source === 'ai' ? `AI ${base.toLowerCase()}` : base;
}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const validPoint = (p) => p && finite(p.time) && finite(p.price) && p.price > 0;

/** Drops malformed drawings and extra points; keeps at most MAX_DRAWINGS. */
export function sanitizeDrawings(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const d of list) {
    const spec = d && DRAWING_TYPES[d.type];
    if (!spec || typeof d.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(d.id) || seen.has(d.id)) continue;
    const points = (d.points || []).slice(0, spec.points).map((p) => ({ time: Math.round(p.time), price: p.price }));
    if (points.length < spec.points || !points.every(validPoint)) continue;
    seen.add(d.id);
    const clean = { id: d.id, type: d.type, points, source: d.source === 'ai' ? 'ai' : 'user' };
    if (typeof d.color === 'string' && /^(#[0-9a-fA-F]{3,8}|var\(--[a-z0-9-]+\))$/.test(d.color)) clean.color = d.color;
    if (typeof d.label === 'string' && d.label.trim()) clean.label = d.label.trim().slice(0, 80);
    if (typeof d.note === 'string' && d.note.trim()) clean.note = d.note.trim().slice(0, 300);
    if (d.hidden) clean.hidden = true;
    if (d.locked) clean.locked = true;
    if (finite(d.created_at)) clean.created_at = Math.round(d.created_at);
    out.push(clean);
    if (out.length >= MAX_DRAWINGS) break;
  }
  return out;
}

/** Adds or replaces drawings by id; returns the merged list and how many were new. */
export function mergeDrawings(existing, incoming) {
  const byId = new Map(existing.map((d) => [d.id, d]));
  let added = 0;
  for (const d of incoming) {
    if (!byId.has(d.id)) added += 1;
    byId.set(d.id, { ...byId.get(d.id), ...d });
  }
  return { drawings: sanitizeDrawings([...byId.values()]), added };
}

/* ── geometry in screen pixels ─────────────────────────────────────── */

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** End of a ray from (x1,y1) through (x2,y2), carried to the right (or left) edge of a pane `width` wide. */
export function rayEnd(x1, y1, x2, y2, width) {
  if (x2 === x1) return { x: x2, y: y2 > y1 ? 1e5 : -1e5 };
  const edge = x2 > x1 ? width : 0;
  return { x: edge, y: y1 + ((y2 - y1) * (edge - x1)) / (x2 - x1) };
}

/**
 * What the pointer is over: { part: 'point', index } for a handle, { part: 'body' } for the drawing, or null.
 * `xy(point)` returns {x, y} in pane pixels (x may be null when off the time scale); `width` is the pane width.
 */
export function hitTest(d, px, py, xy, width, tolerance = 6) {
  const pts = d.points.map(xy);
  if (pts.some((p) => !p || p.y == null)) return null;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x != null && Math.hypot(px - pts[i].x, py - pts[i].y) <= tolerance + 2) return { part: 'point', index: i };
  }
  if (d.type === 'hline') return Math.abs(py - pts[0].y) <= tolerance ? { part: 'body' } : null;
  if (pts.some((p) => p.x == null)) return null;
  const [a, b] = pts;
  if (d.type === 'trend') return distToSegment(px, py, a.x, a.y, b.x, b.y) <= tolerance ? { part: 'body' } : null;
  if (d.type === 'ray') {
    const end = rayEnd(a.x, a.y, b.x, b.y, width);
    return distToSegment(px, py, a.x, a.y, end.x, end.y) <= tolerance ? { part: 'body' } : null;
  }
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  if (d.type === 'rect') {
    return px >= left - tolerance && px <= right + tolerance && py >= top - tolerance && py <= bottom + tolerance ? { part: 'body' } : null;
  }
  if (d.type === 'fib') {
    if (px < left - tolerance || px > Math.max(right, left + 80) + tolerance) return null;
    const h = b.y - a.y;
    return FIB_RATIOS.some((r) => Math.abs(py - (b.y - h * r)) <= tolerance) ? { part: 'body' } : null;
  }
  return null;
}

/** The top-most visible drawing under the pointer (later drawings sit on top). */
export function findHit(drawings, px, py, xy, width) {
  for (let i = drawings.length - 1; i >= 0; i--) {
    const d = drawings[i];
    if (d.hidden) continue;
    const hit = hitTest(d, px, py, xy, width);
    if (hit) return { drawing: d, ...hit };
  }
  return null;
}

/** Nearest open/high/low/close of the bar at `index` within `maxPx` pixels of y (the magnet). */
export function snapPrice(candle, y, priceToY, maxPx = 14) {
  if (!candle) return null;
  let best = null;
  for (const price of [candle.open, candle.high, candle.low, candle.close]) {
    const py = priceToY(price);
    if (py == null) continue;
    const dist = Math.abs(py - y);
    if (dist <= maxPx && (!best || dist < best.dist)) best = { price, dist };
  }
  return best?.price ?? null;
}

/** Price of a drawing nearest to the latest close, for listing levels. */
export function drawingPrices(d) {
  if (d.type === 'fib') return fibLines(d).map((l) => l.price);
  if (d.type === 'rect') return d.points.map((p) => p.price);
  return d.points.map((p) => p.price);
}

/** One line per drawing for the assistant's reading of the chart. */
export function describeDrawings(drawings, fmt = (v) => v.toFixed(2)) {
  return drawings.filter((d) => !d.hidden).map((d) => {
    const name = drawingName(d);
    if (d.type === 'hline') return `${name} at ${fmt(d.points[0].price)}`;
    if (d.type === 'rect') return `${name} from ${fmt(Math.min(d.points[0].price, d.points[1].price))} to ${fmt(Math.max(d.points[0].price, d.points[1].price))}`;
    if (d.type === 'fib') return `${name}: ${fibLines(d).map((l) => `${(l.ratio * 100).toFixed(1)}% ${fmt(l.price)}`).join(', ')}`;
    return `${name} from ${fmt(d.points[0].price)} to ${fmt(d.points[1].price)}`;
  });
}
