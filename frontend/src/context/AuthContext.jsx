import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => authService.getToken());
  const [user, setUser] = useState(() => authService.getCachedUser());
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState('login'); // 'login' | 'register'
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);

  // Initialize session from API
  useEffect(() => {
    let mounted = true;
    async function initAuth() {
      try {
        const storedToken = authService.getToken();
        if (storedToken) {
          const profile = await authService.getCurrentUser();
          if (mounted) {
            if (profile) {
              setUser(profile);
              setToken(storedToken);
            } else {
              setUser(null);
              setToken(null);
            }
          }
        }
      } catch (err) {
        if (mounted) {
          setUser(null);
          setToken(null);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }

    initAuth();

    // Listen for 401 unauthorized events from API requests
    const handleUnauthorized = () => {
      authService.clearSession();
      setUser(null);
      setToken(null);
      setIsAuthModalOpen(true);
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      mounted = false;
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, []);

  const openAuthModal = useCallback((tab = 'login') => {
    setAuthModalTab(tab);
    setIsAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  const openChangePassword = useCallback(() => {
    setIsChangePasswordOpen(true);
  }, []);

  const closeChangePassword = useCallback(() => {
    setIsChangePasswordOpen(false);
  }, []);

  const login = useCallback(async (identifier, password) => {
    const data = await authService.login({ identifier, password });
    setToken(data.access_token);
    setUser(data.user);
    setIsAuthModalOpen(false);
    return data;
  }, []);

  const register = useCallback(async (username, email, password, fullName) => {
    const data = await authService.register({ username, email, password, fullName });
    setToken(data.access_token);
    setUser(data.user);
    setIsAuthModalOpen(false);
    return data;
  }, []);

  const logout = useCallback(() => {
    authService.clearSession();
    setUser(null);
    setToken(null);
    setIsAuthModalOpen(true);
  }, []);

  const changePassword = useCallback(async (oldPassword, newPassword) => {
    const res = await authService.changePassword({ oldPassword, newPassword });
    setIsChangePasswordOpen(false);
    return res;
  }, []);

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user && token),
    isLoading,
    isAuthModalOpen,
    authModalTab,
    isChangePasswordOpen,
    openAuthModal,
    closeAuthModal,
    openChangePassword,
    closeChangePassword,
    login,
    register,
    logout,
    changePassword,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
