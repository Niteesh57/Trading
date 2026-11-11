/**
 * Reads the active design tokens from CSS and turns them into concrete colour
 * strings that canvas-based libraries (lightweight-charts) can use.
 */

let probe = null;
let ctx = null;

/**
 * Resolve any CSS colour (var(), oklch(), color-mix(), ...) to a plain rgb()/rgba() string.
 * getComputedStyle keeps modern colour spaces (e.g. "oklch(0.47 0 0)"), which lightweight-charts
 * cannot parse, so the computed colour is rasterised on a 1x1 canvas and read back as sRGB.
 */
export function resolveColor(cssValue) {
  if (typeof document === 'undefined') return cssValue;
  if (!probe) {
    probe = document.createElement('span');
    probe.setAttribute('aria-hidden', 'true');
    probe.className = 'pointer-events-none fixed size-0 opacity-0';
    document.body.appendChild(probe);
  }
  if (!ctx) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    ctx = canvas.getContext('2d', { willReadFrequently: true });
  }
  probe.style.color = '';
  probe.style.color = cssValue;
  const computed = getComputedStyle(probe).color;
  if (!computed || !ctx) return 'rgb(128, 128, 128)';

  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000';
  ctx.fillStyle = computed;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return a === 255 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${+(a / 255).toFixed(3)})`;
}

/** Read a token such as `--gain` and return an rgb string. */
export function token(name) {
  return resolveColor(`var(${name})`);
}

/** Same as token() but with an alpha channel, e.g. tokenAlpha('--gain', 0.35). */
export function tokenAlpha(name, alpha) {
  return resolveColor(`color-mix(in oklab, var(${name}) ${Math.round(alpha * 100)}%, transparent)`);
}

/** Palette used by all chart series. Recompute after a theme change. */
export function chartPalette() {
  return {
    background: token('--card'),
    text: token('--muted-foreground'),
    grid: token('--chart-grid'),
    border: token('--border'),
    crosshair: token('--ring'),
    crosshairLabel: token('--foreground'),
    up: token('--gain'),
    down: token('--loss'),
    upSoft: tokenAlpha('--gain', 0.35),
    downSoft: tokenAlpha('--loss', 0.35),
    upFill: tokenAlpha('--gain', 0.22),
    downFill: tokenAlpha('--loss', 0.22),
    line: token('--chart-1'),
    lineFill: tokenAlpha('--chart-1', 0.25),
    lineFillEnd: tokenAlpha('--chart-1', 0.02),
    series: [token('--chart-1'), token('--chart-2'), token('--chart-3'), token('--chart-4'), token('--chart-5')],
    foreground: token('--foreground'),
  };
}

/** Base options for lightweight-charts createChart / applyOptions. */
export function chartLayoutOptions(p = chartPalette()) {
  return {
    layout: {
      background: { type: 'solid', color: p.background },
      textColor: p.text,
      fontSize: 11,
      fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
      attributionLogo: false,
    },
    grid: {
      vertLines: { color: p.grid },
      horzLines: { color: p.grid },
    },
    crosshair: {
      vertLine: { color: p.crosshair, labelBackgroundColor: p.crosshairLabel },
      horzLine: { color: p.crosshair, labelBackgroundColor: p.crosshairLabel },
    },
    rightPriceScale: { borderColor: p.border },
    timeScale: { borderColor: p.border },
  };
}
