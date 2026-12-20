import { authService } from './authService';

const BASE = `${import.meta.env.VITE_API_BASE_URL || '/api'}/assistant/sessions`;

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

/** Saved Super Formula chats, stored per user in the database. */
export const chatSessionService = {
  list: () => request('').then(b => b.sessions || []),
  get: (id) => request(`/${id}`),
  save: (id, title, messages) => request(`/${id}`, { method: 'PUT', body: JSON.stringify({ title, messages }) }),
  remove: (id) => request(`/${id}`, { method: 'DELETE' }),
  clearAll: () => request('', { method: 'DELETE' }),
};
