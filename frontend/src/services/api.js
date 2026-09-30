/**
 * API Service for communicating with FastAPI Backend
 */

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export async function searchStocks(query, limit = 25) {
  if (!query || !query.trim()) return [];
  const res = await fetch(`${API_BASE}/stocks/search?q=${encodeURIComponent(query.trim())}&limit=${limit}`);
  if (!res.ok) throw new Error('Failed to search stocks');
  const data = await res.json();
  return data.results || [];
}

export async function getIndices() {
  const res = await fetch(`${API_BASE}/stocks/indices`);
  if (!res.ok) throw new Error('Failed to fetch indices');
  const data = await res.json();
  return data.indices || [];
}

export async function getIndicesSummary() {
  const res = await fetch(`${API_BASE}/indices/summary`);
  if (!res.ok) throw new Error('Failed to fetch indices summary');
  return await res.json();
}

export async function getMarketStatus() {
  const res = await fetch(`${API_BASE}/indices/status`);
  if (!res.ok) throw new Error('Failed to fetch market status');
  return await res.json();
}

export async function getIndexHistory(indexId, period = '6mo', interval = '1d') {
  const res = await fetch(`${API_BASE}/indices/${encodeURIComponent(indexId)}/history?period=${period}&interval=${interval}`);
  if (!res.ok) throw new Error(`Failed to fetch history for index ${indexId}`);
  return await res.json();
}

export async function getIndexOptions(indexId, expiration = null, underlying = 'index') {
  const params = new URLSearchParams();
  if (expiration) params.set('expiration', expiration);
  if (underlying) params.set('underlying', underlying);
  const res = await fetch(`${API_BASE}/indices/${encodeURIComponent(indexId)}/options?${params.toString()}`);
  if (!res.ok) throw new Error(`Failed to fetch options for index ${indexId}`);
  return await res.json();
}

export async function getIndexAnalysis(indexId, refresh = false, includeAll = false) {
  const params = new URLSearchParams();
  if (refresh) params.set('refresh', 'true');
  if (includeAll) params.set('include_all', 'true');
  const query = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${API_BASE}/indices/${encodeURIComponent(indexId)}/analysis${query}`);
  if (!res.ok) throw new Error(`Failed to fetch performance analysis for index ${indexId}`);
  return await res.json();
}

export async function getIndexConstituentsList(indexId, { status = 'all', sector = 'All', sortBy = 'drag', search = '', limit = 100, offset = 0, refresh = false } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (sector && sector !== 'All') params.set('sector', sector);
  if (sortBy) params.set('sort_by', sortBy);
  if (search && search.trim()) params.set('search', search.trim());
  if (limit) params.set('limit', limit);
  if (offset) params.set('offset', offset);
  if (refresh) params.set('refresh', 'true');

  const res = await fetch(`${API_BASE}/indices/${encodeURIComponent(indexId)}/constituents?${params.toString()}`);
  if (!res.ok) throw new Error(`Failed to fetch constituents for index ${indexId}`);
  return await res.json();
}

export async function getIndexConstituents(indexId, limit = 100, offset = 0) {
  const res = await fetch(`${API_BASE}/stocks/index/${indexId}?limit=${limit}&offset=${offset}`);
  if (!res.ok) throw new Error(`Failed to fetch index constituents for ${indexId}`);
  return await res.json();
}

export async function getMarketCapTiers() {
  const res = await fetch(`${API_BASE}/stocks/tiers`);
  if (!res.ok) throw new Error('Failed to fetch tiers');
  const data = await res.json();
  return data.tiers || [];
}

export async function getStocksByTier(tierCode, limit = 100, offset = 0) {
  const res = await fetch(`${API_BASE}/stocks/tier/${tierCode}?limit=${limit}&offset=${offset}`);
  if (!res.ok) throw new Error(`Failed to fetch stocks for tier ${tierCode}`);
  return await res.json();
}

export async function getTickerHistory(symbol, period = '6mo', interval = '1d') {
  const res = await fetch(`${API_BASE}/ticker/${encodeURIComponent(symbol)}/history?period=${period}&interval=${interval}`);
  if (!res.ok) throw new Error(`Failed to fetch history for ${symbol}`);
  return await res.json();
}

export async function getTickerOverview(symbol) {
  const res = await fetch(`${API_BASE}/ticker/${encodeURIComponent(symbol)}/overview`);
  if (!res.ok) throw new Error(`Failed to fetch overview for ${symbol}`);
  return await res.json();
}

export async function getTickerOptions(symbol, expiration = null) {
  const url = expiration 
    ? `${API_BASE}/ticker/${encodeURIComponent(symbol)}/options?expiration=${expiration}`
    : `${API_BASE}/ticker/${encodeURIComponent(symbol)}/options`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch options for ${symbol}`);
  return await res.json();
}

export async function getTickerFinancials(symbol) {
  const res = await fetch(`${API_BASE}/ticker/${encodeURIComponent(symbol)}/financials`);
  if (!res.ok) throw new Error(`Failed to fetch financials for ${symbol}`);
  return await res.json();
}

export async function getTickerAnalysts(symbol) {
  const res = await fetch(`${API_BASE}/ticker/${encodeURIComponent(symbol)}/analysts`);
  if (!res.ok) throw new Error(`Failed to fetch analyst data for ${symbol}`);
  return await res.json();
}

export async function getTickerNews(symbol) {
  const res = await fetch(`${API_BASE}/ticker/${encodeURIComponent(symbol)}/news`);
  if (!res.ok) throw new Error(`Failed to fetch news for ${symbol}`);
  return await res.json();
}

export async function getTickerHolders(symbol) {
  const res = await fetch(`${API_BASE}/ticker/${encodeURIComponent(symbol)}/holders`);
  if (!res.ok) throw new Error(`Failed to fetch holders for ${symbol}`);
  return await res.json();
}

export async function getInvestors({ type = null, category = null, query = '', limit = 24, offset = 0 } = {}) {
  const params = new URLSearchParams();
  if (type && type !== 'ALL') params.set('type', type);
  if (category && category !== 'All') params.set('category', category);
  if (query && query.trim()) params.set('q', query.trim());
  if (limit) params.set('limit', limit);
  if (offset !== undefined && offset !== null) params.set('offset', offset);

  const res = await fetch(`${API_BASE}/investors?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch investor profiles');
  return await res.json();
}

export async function getInvestorProfile(investorId) {
  const res = await fetch(`${API_BASE}/investors/${encodeURIComponent(investorId)}`);
  if (!res.ok) throw new Error(`Failed to fetch profile for investor ${investorId}`);
  return await res.json();
}

export async function getInvestorHoldings(investorId) {
  const res = await fetch(`${API_BASE}/investors/${encodeURIComponent(investorId)}/holdings`);
  if (!res.ok) throw new Error(`Failed to fetch holdings for investor ${investorId}`);
  return await res.json();
}

export async function getInvestorActivity(investorId, limit = 50) {
  const res = await fetch(`${API_BASE}/investors/${encodeURIComponent(investorId)}/activity?limit=${limit}`);
  if (!res.ok) throw new Error(`Failed to fetch activity for investor ${investorId}`);
  return await res.json();
}

export async function getInvestorCategories() {
  const res = await fetch(`${API_BASE}/investors/categories`);
  if (!res.ok) throw new Error('Failed to fetch investor categories');
  return await res.json();
}

export async function syncInvestor(investorId) {
  const res = await fetch(`${API_BASE}/investors/sync/${encodeURIComponent(investorId)}`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error(`Failed to sync investor ${investorId}`);
  return await res.json();
}

export async function analyzeOptionContract(payload) {
  const res = await fetch(`${API_BASE}/agent/analyze-option`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.detail || `Agent API returned status ${res.status}`);
  }
  return await res.json();
}

export async function getMarketCalendarEvents({ days = 15, startDate = null, refresh = false } = {}) {
  const params = new URLSearchParams();
  if (days) params.set('days', String(days));
  if (startDate) params.set('start_date', startDate);
  if (refresh) params.set('refresh', 'true');
  const res = await fetch(`${API_BASE}/calendar/events?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch market calendar events');
  return await res.json();
}

export async function getTickerCalendarEvents(symbol) {
  const res = await fetch(`${API_BASE}/calendar/ticker/${encodeURIComponent(symbol)}`);
  if (!res.ok) throw new Error(`Failed to fetch calendar events for ${symbol}`);
  return await res.json();
}

export async function getMarketNews({ category = 'general', page = 1, limit = 15, minId = 0, refresh = false } = {}) {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (page) params.set('page', String(page));
  if (limit) params.set('limit', String(limit));
  if (minId) params.set('min_id', String(minId));
  if (refresh) params.set('refresh', 'true');
  const res = await fetch(`${API_BASE}/news/market?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch market news');
  return await res.json();
}


