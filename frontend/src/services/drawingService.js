import { authService } from './authService';
import { sanitizeDrawings } from '@/lib/drawings';

const BASE = `${import.meta.env.VITE_API_BASE_URL || '/api'}/user/drawings`;
const LOCAL_KEY = (symbol) => `af_drawings_${symbol}`;

async function request(path = '', options = {}) {
  const token = authService.getToken();
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (res.status === 401) window.dispatchEvent(new CustomEvent('auth:unauthorized'));
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = body?.detail;
    const err = new Error(typeof detail === 'string' ? detail : `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return body;
}

function readLocal(symbol) {
  try {
    return sanitizeDrawings(JSON.parse(localStorage.getItem(LOCAL_KEY(symbol)) || '[]'));
  } catch {
    return [];
  }
}

function writeLocal(symbol, drawings) {
  try {
    localStorage.setItem(LOCAL_KEY(symbol), JSON.stringify(drawings));
  } catch {
    // storage full or blocked: the server copy is the record
  }
}

/** Chart drawings per signed-in user and symbol, stored in the database; a local copy paints instantly. */
export const drawingService = {
  cached: (symbol) => readLocal(symbol),
  async load(symbol) {
    const body = await request(`/${encodeURIComponent(symbol)}`);
    const drawings = sanitizeDrawings(body?.drawings);
    writeLocal(symbol, drawings);
    return drawings;
  },
  /** `origin` names the caller so it can ignore its own change notice. */
  async save(symbol, drawings, origin = 'other') {
    const clean = sanitizeDrawings(drawings);
    writeLocal(symbol, clean);
    await request(`/${encodeURIComponent(symbol)}`, { method: 'PUT', body: JSON.stringify({ drawings: clean }) });
    window.dispatchEvent(new CustomEvent('drawings:changed', { detail: { symbol, origin } }));
    return clean;
  },
  listSymbols: () => request('').then((b) => b?.symbols || []),
};
