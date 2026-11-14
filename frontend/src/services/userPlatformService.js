import { authService } from './authService';

function getHeaders() {
  const token = authService.getToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

export const userPlatformService = {
  // --- Watchlists ---
  async getWatchlists() {
    const res = await fetch('/api/user/watchlists', { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to load watchlists');
    return res.json();
  },

  async createWatchlist(name, symbols = []) {
    const res = await fetch('/api/user/watchlists', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ name, symbols })
    });
    if (!res.ok) throw new Error('Failed to create watchlist');
    return res.json();
  },

  async addSymbol(watchlistId, symbol) {
    const res = await fetch(`/api/user/watchlists/${watchlistId}/symbols`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ symbol })
    });
    if (!res.ok) throw new Error('Failed to add symbol');
    return res.json();
  },

  async removeSymbol(watchlistId, symbol) {
    const res = await fetch(`/api/user/watchlists/${watchlistId}/symbols/${symbol}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to remove symbol');
    return res.json();
  },

  async deleteWatchlist(watchlistId) {
    const res = await fetch(`/api/user/watchlists/${watchlistId}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete watchlist');
    return true;
  }
};

