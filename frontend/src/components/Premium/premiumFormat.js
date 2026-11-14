export const fmtPct = (v, d = 0) => (v == null || Number.isNaN(v) ? '—' : `${v.toFixed(d)}%`);
export const fmtR = (v, d = 2) => (v == null || Number.isNaN(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)} R`);
export const fmtNum = (v, d = 2) => (v == null || Number.isNaN(v) ? '—' : v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
export const fmtMoney = (v) => (v == null ? '—' : `$${v.toLocaleString(undefined, { maximumFractionDigits: 0 })}`);

/** Time label for a { t, d } time object from the API: date for daily and weekly bars, date and time for intraday. */
export function fmtTime(tm, intraday) {
  if (!tm) return '—';
  if (!intraday) return tm.d;
  return new Date(tm.t * 1000).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
