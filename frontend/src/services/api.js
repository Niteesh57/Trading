/**
 * API Service for communicating with FastAPI Backend
 *
 * Optimizations applied:
 *  1. In-memory response cache (TTL-based) — avoids duplicate network requests
 *     for the same data within a short window. Reduces RAM from re-allocating
 *     identical JSON objects on every navigation.
 *  2. AbortController support — cancels in-flight fetch calls when the user
 *     navigates away, preventing orphaned promises from holding data in memory.
 *  3. No third-party dependencies — pure fetch().
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

// ─── Simple in-memory TTL cache ───────────────────────────────────────────────
// Key: URL string → Value: { data, expiresAt }
const _cache = new Map();

const CACHE_TTL = {
  default:        2 * 60 * 1000,  // 2 minutes for most endpoints
  history:        5 * 60 * 1000,  // 5 minutes for OHLCV history
  status:         30 * 1000,      // 30 seconds for live market status
  summary:        60 * 1000,      // 1 minute for indices summary
  constituents:  10 * 60 * 1000,  // 10 minutes (slow-moving list)
  investors:     10 * 60 * 1000,
};

function _getCache(url) {
  const entry = _cache.get(url);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    _cache.delete(url);
    return null;
  }
  return entry.data;
}

function _setCache(url, data, ttl = CACHE_TTL.default) {
  // Evict oldest entries if cache grows beyond 60 items (memory guard)
  if (_cache.size >= 60) {
    const firstKey = _cache.keys().next().value;
    _cache.delete(firstKey);
  }
  _cache.set(url, { data, expiresAt: Date.now() + ttl });
}

/**
 * Cached fetch wrapper.
 * @param {string} url
 * @param {number} ttl - cache TTL in ms (0 = no cache)
 * @param {AbortSignal} [signal]
 */
async function _fetch(url, ttl = CACHE_TTL.default, signal = undefined) {
  if (ttl > 0) {
    const cached = _getCache(url);
    if (cached !== null) {
      // Don't return empty candles from cache
      if (!url.includes('/history') || (cached?.candles && cached.candles.length > 0)) {
        return cached;
      }
      _cache.delete(url);
    }
  }

  const headers = {};
  try {
    const token = localStorage.getItem('quantpulse_auth_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  } catch {
    // ignore
  }

  const fetchOptions = {
    headers,
    ...(signal ? { signal } : {})
  };

  const res = await fetch(url, fetchOptions);
  
  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }
    throw new Error(`Authentication required (401) for ${url}`);
  }

  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const data = await res.json();

  // NEVER cache empty candles or error responses
  const isEmptyHistory = url.includes('/history') && (!data?.candles || data.candles.length === 0);
  const isError = Boolean(data?.error);

  if (ttl > 0 && !isEmptyHistory && !isError) {
    _setCache(url, data, ttl);
  } else if (isEmptyHistory || isError) {
    _cache.delete(url);
  }

  return data;
}

/**
 * Compute technical analysis indicators on the backend
 */
export async function computeBackendIndicators(payload) {
  const token = localStorage.getItem('quantpulse_auth_token');
  const res = await fetch(`${API_BASE}/indicators/compute`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`Failed to compute indicators: ${res.status}`);
  return await res.json();
}

export function clearApiCache() {
  _cache.clear();
}

// When network connectivity is restored, clear cache immediately so charts refresh with fresh data
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    console.info('[api.js] Internet connection restored. Clearing cache.');
    clearApiCache();
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function searchStocks(query, limit = 25, signal = undefined) {
  if (!query || !query.trim()) return [];
  // The /stocks routes require a signed-in user, so this goes through _fetch (adds the Bearer token, handles a 401).
  // Not cached: results change with every keystroke.
  const url = `${API_BASE}/stocks/search?q=${encodeURIComponent(query.trim())}&limit=${limit}`;
  const data = await _fetch(url, 0, signal);
  return data.results || [];
}

export async function getIndices(signal = undefined) {
  const data = await _fetch(`${API_BASE}/stocks/indices`, CACHE_TTL.constituents, signal);
  return data.indices || [];
}

export async function getIndicesSummary(signal = undefined) {
  return _fetch(`${API_BASE}/indices/summary`, CACHE_TTL.summary, signal);
}

export async function getMarketStatus(signal = undefined) {
  return _fetch(`${API_BASE}/indices/status`, CACHE_TTL.status, signal);
}

export async function getIndexHistory(indexId, period = '6mo', interval = '1d', signal = undefined) {
  const url = `${API_BASE}/indices/${encodeURIComponent(indexId)}/history?period=${period}&interval=${interval}`;
  return _fetch(url, CACHE_TTL.history, signal);
}

export async function getIndexOptions(indexId, expiration = null, underlying = 'index', signal = undefined) {
  const params = new URLSearchParams();
  if (expiration) params.set('expiration', expiration);
  if (underlying) params.set('underlying', underlying);
  const url = `${API_BASE}/indices/${encodeURIComponent(indexId)}/options?${params.toString()}`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getMarketMovers(count = 15, refresh = false, signal = undefined) {
  const url = `${API_BASE}/indices/movers?count=${count}${refresh ? '&refresh=true' : ''}`;
  return _fetch(url, refresh ? 0 : CACHE_TTL.default, signal);
}

export async function getGicsSectors(refresh = false, signal = undefined) {
  const url = `${API_BASE}/indices/sectors${refresh ? '?refresh=true' : ''}`;
  return _fetch(url, refresh ? 0 : CACHE_TTL.default, signal);
}

export async function getSectorMovers(sectorName, count = 10, refresh = false, signal = undefined) {
  const url = `${API_BASE}/indices/sector/${encodeURIComponent(sectorName)}/movers?count=${count}${refresh ? '&refresh=true' : ''}`;
  return _fetch(url, refresh ? 0 : CACHE_TTL.default, signal);
}

export async function getIndustryIntelligence(industryKey, signal = undefined) {
  const url = `${API_BASE}/indices/industry/${encodeURIComponent(industryKey)}`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getIndexAnalysis(indexId, refresh = false, includeAll = false, signal = undefined) {
  const params = new URLSearchParams();
  if (refresh) params.set('refresh', 'true');
  if (includeAll) params.set('include_all', 'true');
  const query = params.toString() ? `?${params.toString()}` : '';
  const url = `${API_BASE}/indices/${encodeURIComponent(indexId)}/analysis${query}`;
  // Refresh flag bypasses cache
  return _fetch(url, refresh ? 0 : CACHE_TTL.default, signal);
}

export async function getIndexConstituentsList(indexId, { status = 'all', sector = 'All', sortBy = 'drag', search = '', limit = 100, offset = 0, refresh = false } = {}, signal = undefined) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (sector && sector !== 'All') params.set('sector', sector);
  if (sortBy) params.set('sort_by', sortBy);
  if (search && search.trim()) params.set('search', search.trim());
  if (limit) params.set('limit', limit);
  if (offset) params.set('offset', offset);
  if (refresh) params.set('refresh', 'true');
  const url = `${API_BASE}/indices/${encodeURIComponent(indexId)}/constituents?${params.toString()}`;
  return _fetch(url, refresh ? 0 : CACHE_TTL.constituents, signal);
}

export async function getIndexConstituents(indexId, limit = 100, offset = 0, signal = undefined) {
  const url = `${API_BASE}/stocks/index/${indexId}?limit=${limit}&offset=${offset}`;
  return _fetch(url, CACHE_TTL.constituents, signal);
}

export async function getMarketCapTiers(signal = undefined) {
  const data = await _fetch(`${API_BASE}/stocks/tiers`, CACHE_TTL.constituents, signal);
  return data.tiers || [];
}

export async function getStocksByTier(tierCode, limit = 100, offset = 0, signal = undefined) {
  const url = `${API_BASE}/stocks/tier/${tierCode}?limit=${limit}&offset=${offset}`;
  return _fetch(url, CACHE_TTL.constituents, signal);
}

export async function getTickerHistory(symbol, period = '6mo', interval = '1d', signal = undefined, adjusted = true) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/history?period=${period}&interval=${interval}&adjusted=${adjusted ? 'true' : 'false'}`;
  return _fetch(url, CACHE_TTL.history, signal);
}

export async function getTickerOverview(symbol, signal = undefined) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/overview`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getTickerOptions(symbol, expiration = null, signal = undefined) {
  const url = expiration
    ? `${API_BASE}/ticker/${encodeURIComponent(symbol)}/options?expiration=${expiration}`
    : `${API_BASE}/ticker/${encodeURIComponent(symbol)}/options`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getTickerFinancials(symbol, signal = undefined) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/financials`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getTickerAnalysts(symbol, signal = undefined) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/analysts`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getTickerNews(symbol, signal = undefined) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/news`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getTickerHolders(symbol, signal = undefined) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/holders`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getTickerEstimates(symbol, signal = undefined) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/estimates`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getTickerInsights(symbol, signal = undefined) {
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/insights`;
  return _fetch(url, CACHE_TTL.default, signal);
}

/** Normalised % returns for symbol + benchmark + peers, and the relative-strength spread vs the benchmark. */
export async function getRelativeStrength(
  symbol,
  { benchmark = 'SPY', peers = [], period = '6mo', interval = '1d', adjusted = true } = {},
  signal = undefined
) {
  const qs = new URLSearchParams({ benchmark, period, interval, adjusted: adjusted ? 'true' : 'false' });
  if (peers.length) qs.set('peers', peers.join(','));
  const url = `${API_BASE}/ticker/${encodeURIComponent(symbol)}/relative-strength?${qs.toString()}`;
  return _fetch(url, CACHE_TTL.history, signal);
}

export async function getMorningScanner({ limit = 35, refresh = false } = {}, signal = undefined) {
  const url = `${API_BASE}/scanner/morning?limit=${limit}${refresh ? '&refresh=true' : ''}`;
  return _fetch(url, refresh ? 0 : CACHE_TTL.default, signal);
}

export async function getRvolLeaders({ minRvol = 1.5, limit = 25 } = {}, signal = undefined) {
  const url = `${API_BASE}/scanner/rvol?min_rvol=${minRvol}&limit=${limit}`;
  return _fetch(url, CACHE_TTL.default, signal);
}

export async function getOrbBreakouts({ direction = 'bullish', limit = 25 } = {}, signal = undefined) {
  const url = `${API_BASE}/scanner/breakouts?direction=${direction}&limit=${limit}`;
  return _fetch(url, CACHE_TTL.default, signal);
}



export async function getInvestors({ type = null, category = null, query = '', limit = 24, offset = 0 } = {}) {
  const params = new URLSearchParams();
  if (type && type !== 'ALL') params.set('type', type);
  if (category && category !== 'All') params.set('category', category);
  if (query && query.trim()) params.set('q', query.trim());
  if (limit) params.set('limit', limit);
  if (offset !== undefined && offset !== null) params.set('offset', offset);
  const url = `${API_BASE}/investors?${params.toString()}`;
  return _fetch(url, CACHE_TTL.investors);
}

export async function getInvestorProfile(investorId) {
  const url = `${API_BASE}/investors/${encodeURIComponent(investorId)}`;
  return _fetch(url, CACHE_TTL.investors);
}

export async function getInvestorHoldings(investorId) {
  const url = `${API_BASE}/investors/${encodeURIComponent(investorId)}/holdings`;
  return _fetch(url, CACHE_TTL.investors);
}

export async function getInvestorActivity(investorId, limit = 50) {
  const url = `${API_BASE}/investors/${encodeURIComponent(investorId)}/activity?limit=${limit}`;
  return _fetch(url, CACHE_TTL.investors);
}

export async function getInvestorCategories() {
  return _fetch(`${API_BASE}/investors/categories`, CACHE_TTL.investors);
}

export async function syncInvestor(investorId) {
  // POST — never cached
  const res = await fetch(`${API_BASE}/investors/sync/${encodeURIComponent(investorId)}`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(`Failed to sync investor ${investorId}`);
  return await res.json();
}

export async function getMarketCalendarEvents({ days = 15, startDate = null, refresh = false } = {}) {
  const params = new URLSearchParams();
  if (days) params.set('days', String(days));
  if (startDate) params.set('start_date', startDate);
  if (refresh) params.set('refresh', 'true');
  const url = `${API_BASE}/calendar/events?${params.toString()}`;
  return _fetch(url, refresh ? 0 : CACHE_TTL.default);
}

export async function getTickerCalendarEvents(symbol) {
  const url = `${API_BASE}/calendar/ticker/${encodeURIComponent(symbol)}`;
  return _fetch(url, CACHE_TTL.default);
}

export async function getMarketNews({ category = 'general', page = 1, limit = 15, minId = 0, refresh = false } = {}) {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (page) params.set('page', String(page));
  if (limit) params.set('limit', String(limit));
  if (minId) params.set('min_id', String(minId));
  if (refresh) params.set('refresh', 'true');
  const url = `${API_BASE}/news/market?${params.toString()}`;
  return _fetch(url, refresh ? 0 : CACHE_TTL.default);
}

// ─── Authenticated Mutation Helper ───────────────────────────────────────────
async function _authMutation(url, method = 'POST', body = null, signal = undefined) {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const token = localStorage.getItem('quantpulse_auth_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
  } catch {}

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    ...(signal ? { signal } : {}),
  });

  if (res.status === 401) {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    throw new Error(`Authentication required (401)`);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404 && url.endsWith('/assistant/voice')) throw new Error('Restart the backend to enable saving voice choices.');
    if (res.status === 422 && Array.isArray(data.detail) && url.includes('/assistant/')) {
      const oldWorkspace = data.detail.some(e => e.type === 'extra_forbidden' && e.loc?.slice(-2).join('.') === 'workspace.page');
      if (oldWorkspace) throw new Error('The running backend needs a restart to load page-aware chat and voice.');
      throw new Error('The assistant could not accept this request. ' + (data.detail[0]?.msg || 'Check the workspace data.'));
    }
    throw new Error(data?.detail || data?.message || `HTTP ${res.status}`);
  }
  return data;
}

// ─── Strategy Presets Endpoints ───────────────────────────────────────────────
export async function getBuiltinStrategyTemplates() {
  return _fetch(`${API_BASE}/strategies/templates`, CACHE_TTL.default);
}

export async function getStrategyPresets(signal) {
  return _fetch(`${API_BASE}/strategies`, 0, signal); // Always live
}

export async function getStrategyPreset(id) {
  return _fetch(`${API_BASE}/strategies/${encodeURIComponent(id)}`, 0);
}

/** preset = { name, description, timeframe, indicators, rules?, is_default?, is_shared? }; 
ules ({ entry, exit, stop?, indicators, defaults? }) is optional and passed through as is. */
export async function createStrategyPreset(preset) {
  return _authMutation(`${API_BASE}/strategies`, 'POST', preset);
}

export async function updateStrategyPreset(id, preset) {
  return _authMutation(`${API_BASE}/strategies/${encodeURIComponent(id)}`, 'PUT', preset);
}

export async function deleteStrategyPreset(id) {
  return _authMutation(`${API_BASE}/strategies/${encodeURIComponent(id)}`, 'DELETE');
}

export async function applyStrategyPreset(id) {
  return _authMutation(`${API_BASE}/strategies/${encodeURIComponent(id)}/apply`, 'POST');
}

// ─── Admin Console Endpoints ──────────────────────────────────────────────────
export async function getAdminUsers(page = 1, limit = 50) {
  return _fetch(`${API_BASE}/admin/users?page=${page}&limit=${limit}`, 0);
}

export async function updateAdminUserStatus(userId, isActive) {
  return _authMutation(`${API_BASE}/admin/users/${encodeURIComponent(userId)}/status`, 'PUT', { is_active: isActive });
}

export async function getAdminStats() {
  return _fetch(`${API_BASE}/admin/stats`, 0);
}

export async function clearServerCache() {
  return _authMutation(`${API_BASE}/admin/cache/clear`, 'POST');
}

export async function getAdminAuditLog(page = 1, limit = 50) {
  return _fetch(`${API_BASE}/admin/audit-log?page=${page}&limit=${limit}`, 0);
}

// ─── Password Change Endpoint ────────────────────────────────────────────────
export async function changeUserPassword(currentPassword, newPassword) {
  return _authMutation(`${API_BASE}/auth/change-password`, 'PUT', {
    current_password: currentPassword,
    old_password: currentPassword,
    new_password: newPassword
  });
}


// ─── Admin: user plan (free / premium) ───────────────────────────────────────
export async function updateAdminUserPlan(userId, plan) {
  return _authMutation(`${API_BASE}/admin/users/${encodeURIComponent(userId)}/plan`, 'PUT', { plan });
}

// ─── Premium strategies ──────────────────────────────────────────────────────
// These read the server's `detail` message (e.g. "Premium plan required") instead of a bare HTTP status.
async function _authGet(url, signal) {
  const headers = {};
  try {
    const token = localStorage.getItem('quantpulse_auth_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
  } catch {}
  const res = await fetch(url, { headers, signal });
  if (res.status === 401) {
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    throw new Error('Authentication required (401)');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || data?.message || `HTTP ${res.status}`);
  return data;
}

export async function getPremiumAccess() {
  return _authGet(`${API_BASE}/premium/access`);
}

export async function getPremiumStrategies(signal) {
  return _authGet(`${API_BASE}/premium/strategies`, signal);
}

export const getAssistantHistory = (signal, before) =>
  _authGet(`${API_BASE}/assistant/history${before ? '?before=' + encodeURIComponent(before) : ''}`, signal);
export const saveAssistantVoice = (choice, signal) => _authMutation(`${API_BASE}/assistant/voice`, 'PUT', choice, signal);
export const sendAssistantTurn = (payload, signal) => _authMutation(`${API_BASE}/assistant/turns`, 'POST', payload, signal);
export const finishAssistantTurn = (id, results, signal) =>
  _authMutation(`${API_BASE}/assistant/turns/${encodeURIComponent(id)}/results`, 'POST', { results }, signal);

export async function getPremiumRankings(strategy) {
  return _authGet(`${API_BASE}/premium/strategies/${encodeURIComponent(strategy)}/rankings`);
}

/** payload = { strategy, symbol, interval, period, settings? } */
export async function analyzePremium(payload, signal = undefined) {
  return _authMutation(`${API_BASE}/premium/analyze`, 'POST', payload, signal);
}

/** payload = { strategy, symbol, interval, settings? } */
export async function getPremiumWinRatio(payload, signal = undefined) {
  return _authMutation(`${API_BASE}/premium/win-ratio`, 'POST', payload, signal);
}

/** payload = { symbol, interval, strategies? } */
export async function comparePremium(payload, signal = undefined) {
  return _authMutation(`${API_BASE}/premium/compare`, 'POST', payload, signal);
}
