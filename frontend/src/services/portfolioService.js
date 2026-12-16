import { authService } from './authService';

const BASE = '/api/user/portfolio';

function headers() {
  const token = authService.getToken();
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

/** Turns a FastAPI error body into one readable message (plus row errors for imports). */
async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, { ...options, headers: headers() });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = body?.detail;
    const err = new Error(
      typeof detail === 'string' ? detail
        : detail?.message ? detail.message
          : Array.isArray(detail) ? detail.map(d => d.msg).join('; ')
            : `Request failed (${res.status})`,
    );
    err.errors = detail?.errors || [];
    throw err;
  }
  return body;
}

export const portfolioService = {
  listTrades: () => request('/trades'),
  positions: () => request('/positions'),
  addTrade: (trade) => request('/trades', { method: 'POST', body: JSON.stringify(trade) }),
  editTrade: (id, trade) => request(`/trades/${id}`, { method: 'PUT', body: JSON.stringify(trade) }),
  deleteTrade: (id) => request(`/trades/${id}`, { method: 'DELETE' }),
  importCsv: (csv) => request('/trades/import', { method: 'POST', body: JSON.stringify({ csv }) }),
};
