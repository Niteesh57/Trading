/**
 * API Service for communicating with FastAPI Backend
 */

const API_BASE = '/api';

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
