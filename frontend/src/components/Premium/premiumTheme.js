import { chartPalette, token, tokenAlpha } from '@/theme/chartTheme';

/** chartPalette() plus the fills the premium overlays need, all resolved from design tokens. */
export function premiumPalette() {
  return {
    ...chartPalette(),
    zoneShort: tokenAlpha('--loss', 0.2),
    zoneShortStrong: tokenAlpha('--loss', 0.42),
    zoneShortBorder: tokenAlpha('--loss', 0.85),
    zoneLong: tokenAlpha('--info', 0.2),
    zoneLongStrong: tokenAlpha('--info', 0.42),
    zoneLongBorder: tokenAlpha('--info', 0.85),
    levelLine: token('--muted-foreground'),
    pill: tokenAlpha('--card', 0.92),
    profile: tokenAlpha('--muted-foreground', 0.25),
    profileThick: tokenAlpha('--muted-foreground', 0.55),
  };
}

/** Marker names on the chart. "Flip" = the trade closed because the trend structure reversed. */
export const EXIT_LABELS = {
  t1: 'T1',
  t2: 'T2',
  target: 'Target',
  stop: 'Stop',
  stop_smz_close: 'Stop',
  regime_end: 'Flip',
  open_at_end: 'Open',
  time: 'Time',
  average_exit: 'Exit',
  trend_exit: 'Trend',
  momentum_exit: 'Review',
};

/** Overlay lines of the rule-based strategies (P4-P7): colour for the chart and the matching swatch class for the key. */
export function ruleLineStyle(name, index, p) {
  if (name === 'Supertrend') return { color: p.up, swatch: 'bg-gain' };
  const n = (index % 5) + 1;
  return { color: p.series[n - 1], swatch: ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5'][n - 1] };
}
