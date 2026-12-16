// Form helpers and number formatting for the Portfolio page (plain functions, tested with node --test).
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (v) => (v === null || v === undefined || Number.isNaN(v) ? '–' : usd.format(v));
export const pct = (v) => (v === null || v === undefined ? '–' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`);
export const num = (v) => (v === null || v === undefined ? '–' : Number.isInteger(v) ? String(v) : String(Number(v.toFixed(6))));

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Form values (strings) for a new trade, or for editing an existing one. */
export function blankTrade(trade) {
  if (!trade || typeof trade !== 'object') return { symbol: '', side: 'buy', quantity: '', price: '', fees: '0', traded_at: today(), note: '' };
  return {
    symbol: trade.symbol, side: trade.side, quantity: String(trade.quantity), price: String(trade.price),
    fees: String(trade.fees ?? 0), traded_at: String(trade.traded_at).slice(0, 10), note: trade.note || '',
  };
}

/** The first problem with a form, or '' when it can be sent. The server checks again. */
export function validateTrade(v) {
  if (!/^[A-Za-z][A-Za-z0-9.\-^=]{0,14}$/.test(String(v.symbol).trim())) return 'Enter a valid symbol, for example AAPL.';
  if (!(Number(v.quantity) > 0)) return 'Quantity must be more than 0.';
  if (!(Number(v.price) > 0)) return 'Price must be more than 0.';
  if (v.fees !== '' && !(Number(v.fees) >= 0)) return 'Fees cannot be negative.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.traded_at)) return 'Pick the trade date.';
  if (v.traded_at > today()) return 'The trade date is in the future.';
  return '';
}

export function toPayload(v) {
  return {
    symbol: String(v.symbol).trim().toUpperCase(), side: v.side, quantity: Number(v.quantity), price: Number(v.price),
    fees: Number(v.fees || 0), traded_at: v.traded_at, note: v.note?.trim() || null,
  };
}
