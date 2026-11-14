/**
 * Authentication Service
 * Manages JWT tokens, user registration, login, profile, and password updates.
 */

const TOKEN_KEY = 'quantpulse_auth_token';
const USER_KEY = 'quantpulse_auth_user';

export const authService = {
  getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || null;
    } catch {
      return null;
    }
  },

  setSession(token, user) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (e) {
      console.warn('Failed to save auth session to localStorage', e);
    }
  },

  getCachedUser() {
    try {
      const data = localStorage.getItem(USER_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  clearSession() {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch (e) {
      console.warn('Failed to clear auth session', e);
    }
  },

  async register({ username, email, password, fullName }) {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        email,
        password,
        full_name: fullName || null
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || 'Registration failed');
    }

    if (data.access_token) {
      this.setSession(data.access_token, data.user);
    }
    return data;
  },

  async login({ identifier, password }) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || 'Authentication failed');
    }

    if (data.access_token) {
      this.setSession(data.access_token, data.user);
    }
    return data;
  },

  async getCurrentUser() {
    const token = this.getToken();
    if (!token) return null;

    const res = await fetch('/api/auth/me', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!res.ok) {
      this.clearSession();
      return null;
    }

    const user = await res.json();
    this.setSession(token, user);
    return user;
  },

  async changePassword({ oldPassword, newPassword }) {
    const token = this.getToken();
    if (!token) throw new Error('Not authenticated');

    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        old_password: oldPassword,
        new_password: newPassword
      })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || 'Password change failed');
    }
    return data;
  }
};
