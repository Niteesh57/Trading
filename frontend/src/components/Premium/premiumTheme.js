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
};
