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
  },

  // --- Portfolios & Options Trading Positions ---
  async getPortfolios() {
    const res = await fetch('/api/user/portfolios', { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to load portfolios');
    return res.json();
  },

  async createPortfolio(name) {
    const res = await fetch('/api/user/portfolios', {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ name })
    });
    if (!res.ok) throw new Error('Failed to create portfolio');
    return res.json();
  },

  async addPosition(portfolioId, positionData) {
    const res = await fetch(`/api/user/portfolios/${portfolioId}/positions`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        symbol: positionData.symbol.toUpperCase(),
        option_type: positionData.option_type.toUpperCase(),
        strike_price: Number(positionData.strike_price),
        expiration_date: positionData.expiration_date,
        contracts: Number(positionData.contracts || 1),
        entry_price: Number(positionData.entry_price),
        action: (positionData.action || 'BUY').toUpperCase(),
        notes: positionData.notes || null
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to add option position');
    }
    return res.json();
  },

  async squareOffPosition(portfolioId, positionId, exitPrice = null) {
    const res = await fetch(`/api/user/portfolios/${portfolioId}/positions/${positionId}/square-off`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        exit_price: exitPrice !== null ? Number(exitPrice) : null
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to square off position');
    }
    return res.json();
  },

  async removePosition(portfolioId, positionId) {
    const res = await fetch(`/api/user/portfolios/${portfolioId}/positions/${positionId}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to remove position');
    return true;
  },

  async deletePortfolio(portfolioId) {
    const res = await fetch(`/api/user/portfolios/${portfolioId}`, {
      method: 'DELETE',
      headers: getHeaders()
    });
    if (!res.ok) throw new Error('Failed to delete portfolio');
    return true;
  },

  // --- Monthly Gains & Losses Journal ---
  async getMonthlyPnLReport() {
    const res = await fetch('/api/user/portfolios/analytics/monthly-pnl', { headers: getHeaders() });
    if (!res.ok) throw new Error('Failed to load monthly P&L report');
    return res.json();
  }
};

