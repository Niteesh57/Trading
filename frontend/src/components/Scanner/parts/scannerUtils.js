/** Shared helpers for the morning scanner views. */

export const POLL_INTERVAL_MS = 60000;

export const SORT_OPTIONS = [
  { value: 'score', label: 'Momentum score' },
  { value: 'gap', label: 'Gap %' },
  { value: 'rvol', label: 'Relative volume' },
  { value: 'change', label: 'Change %' },
];

export const RVOL_SURGE = 1.4;
export const GAP_LEADER = 1.5;

export function sortStocks(list, sortBy) {
  return [...list].sort((a, b) => {
    if (sortBy === 'gap') return Math.abs(b.gap_pct || 0) - Math.abs(a.gap_pct || 0);
    if (sortBy === 'rvol') return (b.rvol || 0) - (a.rvol || 0);
    if (sortBy === 'change') return (b.price_change_pct || 0) - (a.price_change_pct || 0);
    return (b.momentum_score || 0) - (a.momentum_score || 0);
  });
}

/** Badge variant for a 0–10 momentum score. */
export function scoreVariant(score) {
  if (score >= 8.5) return 'gain';
  if (score >= 7.0) return 'info';
  if (score >= 5.0) return 'warn';
  return 'loss';
}

/** { label, variant } for the 15-minute opening range status. */
export function orbInfo(status) {
  if (status === 'BULLISH BREAKOUT') return { label: 'Breakout', variant: 'gain' };
  if (status === 'BEARISH BREAKDOWN') return { label: 'Breakdown', variant: 'loss' };
  return { label: 'Inside', variant: 'outline' };
}

/** Width (0–100) of the RVOL bar; 3x or more fills the bar. */
export function rvolPct(rvol) {
  return Math.max(0, Math.min(100, ((Number(rvol) || 0) / 3) * 100));
}

export function signed(n, digits = 2) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
}
