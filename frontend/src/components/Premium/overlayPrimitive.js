/**
 * lightweight-charts series primitive for the premium chart: strategy zones, labelled course levels and the volume profile.
 * Colours come from design tokens (`palette` is premiumPalette()), never hard-coded.
 *
 * setData({ zones, profile, from, to }):
 *   zones   [{ side, startT, endT, labelled, outline, levels: { target, gp_618, gp_786, ote, bos } }]
 *           labelled  draw the five course levels for the active or selected zone
 *           outline   draw an outline (zones that were traded)
 *   profile { edges[], volumes[], thick[], poc } | null   right-anchored histogram with a POC line
 *   from/to first and last candle time; zones that begin before the window are clipped to it
 */
export const FIB_LEVELS = [
  ['bos', 'Swing extreme'],
  ['ote', 'Deep zone', 'ote'],
  ['gp_786', 'Golden pocket end', 'gp_high'],
  ['gp_618', 'Golden pocket start', 'gp_low'],
  ['target', 'Target'],
];
export class OverlayPrimitive {
  constructor() {
    this._data = { zones: [], profile: null, from: 0, to: 0 };
    this._palette = null;
    this._chart = null;
    this._series = null;
    this._requestUpdate = null;
    this._maxVolume = 0;
    this._view = {
      zOrder: () => 'bottom',
      renderer: () => ({ draw: (target) => this._draw(target) }),
    };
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

  setPalette(palette) {
    this._palette = palette;
    this._requestUpdate?.();
  }

  setData(data) {
    this._data = { zones: [], profile: null, from: 0, to: 0, ...data };
    this._maxVolume = (data.profile?.volumes || []).reduce((max, value) => Number.isFinite(value) ? Math.max(max, value) : max, 0);
    this._requestUpdate?.();
  }

  updateAllViews() {}

  paneViews() {
    return [this._view];
  }

  _x(t) {
    const { from, to } = this._data;
    return this._chart?.timeScale().timeToCoordinate(Math.min(Math.max(t, from), to));
  }

  _y(price) {
    return Number.isFinite(price) ? this._series?.priceToCoordinate(price) : null;
  }

  _draw(target) {
    const p = this._palette;
    if (!p || !this._chart || !this._series) return;
    target.useBitmapCoordinateSpace(({ context: ctx, bitmapSize, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, bitmapSize.width, bitmapSize.height);
      ctx.clip();
      this._drawProfile(ctx, bitmapSize, hr, vr, p);
      const labels = [];
      for (const z of this._data.zones) this._drawZone(ctx, bitmapSize, hr, vr, p, z, labels);
      this._drawLabels(ctx, bitmapSize, hr, vr, p, labels);
      ctx.restore();
    });
  }

  _drawZone(ctx, size, hr, vr, p, z, labels) {
    const x0 = this._x(z.startT);
    const x1 = this._x(z.endT);
    if (x0 == null || x1 == null) return;
    const left = Math.round(Math.min(x0, x1) * hr);
    const right = Math.round(Math.max(x1, x0 + 3) * hr);
    if (right < 0 || left > size.width) return;
    const L = z.levels;
    if (!L) return;
    const ys = {};
    for (const [k] of FIB_LEVELS) {
      const y = this._y(L[k]);
      if (y == null) return;
      ys[k] = Math.round(y * vr);
    }
    const short = z.side === 'short';
    const fill = short ? p.zoneShort : p.zoneLong;
    const strong = short ? p.zoneShortStrong : p.zoneLongStrong;
    const border = short ? p.zoneShortBorder : p.zoneLongBorder;
    const box = (yA, yB, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(left, Math.min(yA, yB), right - left, Math.max(1, Math.abs(yB - yA)));
    };
    box(ys.gp_618, ys.gp_786, fill); // institutional zone, 0.618 - 0.786
    box(ys.gp_786, ys.ote, strong); // smart money zone, 0.786 - 0.826
    if (z.outline) {
      ctx.strokeStyle = border;
      ctx.lineWidth = Math.max(1, Math.round(hr));
      ctx.strokeRect(left + 0.5, Math.min(ys.gp_618, ys.ote) + 0.5, right - left, Math.max(1, Math.abs(ys.ote - ys.gp_618)));
    }
    if (!z.labelled) return;
    ctx.lineWidth = Math.max(1, Math.round(hr));
    for (const [k, label, setting] of FIB_LEVELS) {
      const stop = k === 'bos';
      const goal = k === 'target';
      ctx.strokeStyle = stop ? p.down : goal ? p.up : p.levelLine;
      ctx.setLineDash(stop || goal ? [] : [Math.round(5 * hr), Math.round(4 * hr)]);
      ctx.beginPath();
      ctx.moveTo(left, ys[k]);
      ctx.lineTo(size.width, ys[k]);
      ctx.stroke();
      ctx.setLineDash([]);
      const ratio = this._data.settings?.[setting];
      labels.push({ y: ys[k], text: `${label}${ratio != null ? ` (${ratio})` : ''}  ${L[k].toFixed(2)}`,
        color: stop ? p.down : goal ? p.up : p.foreground });
    }
  }
  /**
   * Each label sits directly on top of its own line, right-aligned to the chart edge. Labels are never moved off their
   * line: when two lines are too close for their text to share a row, the later label slides left of the earlier one.
   */
  _drawLabels(ctx, size, hr, vr, p, group) {
    ctx.font = `${Math.round(11 * hr)}px sans-serif`;
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    const rowHeight = Math.round(13 * vr);
    const gap = Math.round(10 * hr);
    const edge = size.width - Math.round(6 * hr);
    const placed = [];
    for (const it of [...group].sort((a, b) => a.y - b.y)) {
      const w = ctx.measureText(it.text).width;
      let x = edge - w;
      for (let tries = 0; tries < group.length; tries++) {
        const clash = placed.find((q) => Math.abs(q.y - it.y) < rowHeight && x < q.x + q.w + gap && x + w + gap > q.x);
        if (!clash) break;
        x = clash.x - w - gap;
      }
      x = Math.max(Math.round(4 * hr), x);
      placed.push({ x, w, y: it.y });
      const baseline = it.y - Math.round(2 * vr); // just above the line
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.round(3 * hr);
      ctx.strokeStyle = p.pill; // halo so the text stays readable over candles
      ctx.strokeText(it.text, x, baseline);
      ctx.fillStyle = it.color;
      ctx.fillText(it.text, x, baseline);
    }
  }
  _drawProfile(ctx, size, hr, vr, p) {
    const prof = this._data.profile;
    if (!prof || !prof.edges?.length) return;
    const maxVol = this._maxVolume;
    if (!(maxVol > 0)) return;
    const maxWidth = size.width * 0.2;
    for (let i = 0; i < prof.volumes.length; i++) {
      const yTop = this._y(prof.edges[i + 1]);
      const yBot = this._y(prof.edges[i]);
      if (yTop == null || yBot == null) continue;
      if (Math.max(yTop, yBot) < 0 || Math.min(yTop, yBot) * vr > size.height) continue;
      if (!Number.isFinite(prof.volumes[i]) || prof.volumes[i] <= 0) continue;
      const w = (prof.volumes[i] / maxVol) * maxWidth;
      ctx.fillStyle = prof.thick?.[i] ? p.profileThick : p.profile;
      ctx.fillRect(Math.round(size.width - w), Math.round(Math.min(yTop, yBot) * vr), Math.round(w), Math.max(1, Math.round(Math.abs(yBot - yTop) * vr) - 1));
    }
    const yp = this._y(prof.poc);
    if (yp != null) {
      const y = Math.round(yp * vr);
      ctx.strokeStyle = p.down;
      ctx.lineWidth = Math.max(2, Math.round(2 * hr));
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size.width, y);
      ctx.stroke();
      ctx.font = `${Math.round(11 * hr)}px sans-serif`;
      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'left';
      ctx.fillStyle = p.down;
      ctx.fillText(`POC  ${prof.poc.toFixed(2)}`, Math.round(8 * hr), y - Math.round(3 * vr));
    }
  }
}
