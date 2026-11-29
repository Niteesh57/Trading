export const CATEGORIES = [
  { id: 'earnings', label: 'Earnings' },
  { id: 'dividend', label: 'Dividends' },
  { id: 'economic', label: 'Economic' },
  { id: 'ipo', label: 'IPOs' },
  { id: 'split', label: 'Splits' },
];

/** Trading session windows. `dot` is the colour cue used on event rows. */
export const SESSION_META = {
  pre: { label: 'Pre-market', time: '8:00–9:30 AM', dot: 'bg-info' },
  regular: { label: 'Market hours', time: '9:30 AM–4:00 PM', dot: 'bg-muted-foreground' },
  post: { label: 'After-hours', time: '4:00–8:00 PM', dot: 'bg-warn' },
};

export const TIMELINE_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

export function formatUSTimeLabel(hour, minute = 0) {
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h = hour % 12 || 12;
  const m = String(minute).padStart(2, '0');
  return `${h}:${m} ${ampm}`;
}

export function formatHourLabel(hour) {
  if (hour < 12) return `${hour || 12} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

export function getEventSession(hour) {
  if (typeof hour !== 'number' || Number.isNaN(hour)) return 'regular';
  if (hour <= 9) return 'pre';
  if (hour >= 16) return 'post';
  return 'regular';
}

export function getCleanEventTitle(ev) {
  if (!ev) return '';
  let title = (ev.title || '').trim();
  const ticker = (ev.ticker || '').trim();

  if (ticker && title.toLowerCase().startsWith(ticker.toLowerCase())) {
    title = title.slice(ticker.length).replace(/^[\s:\-–—]+/, '').trim();
  }
  if (ticker && title.endsWith(`(${ticker})`)) {
    title = title.slice(0, -`(${ticker})`.length).trim();
  }

  if (!title) {
    if (ev.event_type === 'split') return 'Stock Split';
    if (ev.event_type === 'earnings') return 'Quarterly Earnings';
    if (ev.event_type === 'ipo') return 'Initial Public Offering';
    if (ev.event_type === 'dividend') return 'Dividend Payment';
    if (ev.event_type === 'economic') return 'Economic Release';
    return ev.company_name || 'Market Event';
  }
  return title;
}

/** True when the event's ticker is a stock that can be opened in the chart view. */
export function isStockTicker(ev) {
  return Boolean(ev?.ticker && ev.ticker.length <= 5 && ev.event_type !== 'economic');
}

export function hasValue(v) {
  return v !== null && v !== undefined && v !== '';
}

/** `text-gain` when actual beats forecast, `text-loss` when it misses, else undefined. */
export function beatTone(actual, forecast) {
  const a = parseFloat(actual);
  const f = parseFloat(forecast);
  if (!Number.isFinite(a) || !Number.isFinite(f) || a === f) return undefined;
  return a > f ? 'text-gain' : 'text-loss';
}

/** Earnings report timing, normalised to BMO / AMC / null. */
export function earningsTiming(ev) {
  const raw = `${ev?.details?.timing || ''} ${ev?.event_time || ''}`.toUpperCase();
  if (raw.includes('BMO')) return 'BMO';
  if (raw.includes('AMC')) return 'AMC';
  return null;
}

/** Impact level if the feed supplies one: { label, variant } or null. */
export function eventImpact(ev) {
  const raw = ev?.impact ?? ev?.importance ?? ev?.details?.impact ?? ev?.details?.importance;
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw).toLowerCase();
  if (s === '3' || s.startsWith('high')) return { label: 'High', variant: 'loss' };
  if (s === '2' || s.startsWith('med')) return { label: 'Medium', variant: 'warn' };
  if (s === '1' || s.startsWith('low')) return { label: 'Low', variant: 'outline' };
  return { label: String(raw), variant: 'outline' };
}

export function formatEps(v) {
  if (!hasValue(v)) return '—';
  const n = Number(v);
  return Number.isFinite(n) ? `$${n.toFixed(2)}` : String(v);
}
