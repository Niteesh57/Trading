import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Star,
  Briefcase,
  TrendingUp,
  TrendingDown,
  KeyRound,
  LogOut,
  Plus,
  Trash2,
  Check,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Calendar,
  Award,
  XCircle,
  CheckCircle2,
  BarChart2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { userPlatformService } from '../../services/userPlatformService';
import { formatCurrency, formatPercent, formatVolume } from '../../utils/formatters';

export default function UserAccountWorkspace({
  initialTab = 'watchlists', // 'watchlists' | 'portfolios' | 'monthly-pnl' | 'password'
  onBack,
  onSelectStock,
  onOpenAnalytics
}) {
  const { user, logout, changePassword } = useAuth();
  const [activeTab, setActiveTab] = useState(initialTab);

  // Sync tab if initialTab changes
  useEffect(() => {
    if (initialTab) {
      if (initialTab === 'presets') {
        setActiveTab('watchlists');
      } else {
        setActiveTab(initialTab);
      }
    }
  }, [initialTab]);

  // Watchlists state
  const [watchlists, setWatchlists] = useState([]);
  const [loadingWatchlists, setLoadingWatchlists] = useState(false);
  const [newWatchlistName, setNewWatchlistName] = useState('');
  const [newSymbolInput, setNewSymbolInput] = useState('');
  const [activeWatchlistId, setActiveWatchlistId] = useState(null);

  // Portfolios & Options Positions state
  const [portfolios, setPortfolios] = useState([]);
  const [loadingPortfolios, setLoadingPortfolios] = useState(false);
  const [activePortfolioId, setActivePortfolioId] = useState(null);
  const [newPortfolioName, setNewPortfolioName] = useState('');
  const [squareOffModal, setSquareOffModal] = useState({ isOpen: false, position: null, exitPrice: 0 });
  const [isSquaringOff, setIsSquaringOff] = useState(false);

  // Monthly PnL Analytics state
  const [monthlyPnL, setMonthlyPnL] = useState({ months: [], all_time_realized_pl: 0, all_time_win_rate_pct: 0, all_time_trades_count: 0 });
  const [loadingMonthlyPnL, setLoadingMonthlyPnL] = useState(false);

  // Password state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [pwdError, setPwdError] = useState(null);
  const [pwdSuccess, setPwdSuccess] = useState(false);
  const [isUpdatingPwd, setIsUpdatingPwd] = useState(false);

  const [globalError, setGlobalError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load platform data
  const loadPlatformData = useCallback(async () => {
    setGlobalError(null);
    try {
      setLoadingWatchlists(true);
      const wlData = await userPlatformService.getWatchlists();
      setWatchlists(wlData || []);
      if (wlData && wlData.length > 0 && !activeWatchlistId) {
        setActiveWatchlistId(wlData[0].id);
      }
    } catch (e) {
      console.error('Failed to load watchlists:', e);
    } finally {
      setLoadingWatchlists(false);
    }

    try {
      setLoadingPortfolios(true);
      const pData = await userPlatformService.getPortfolios();
      setPortfolios(pData || []);
      if (pData && pData.length > 0 && !activePortfolioId) {
        setActivePortfolioId(pData[0].id);
      }
    } catch (e) {
      console.error('Failed to load portfolios:', e);
    } finally {
      setLoadingPortfolios(false);
    }

    try {
      setLoadingMonthlyPnL(true);
      const pnlData = await userPlatformService.getMonthlyPnLReport();
      setMonthlyPnL(pnlData || { months: [], all_time_realized_pl: 0, all_time_win_rate_pct: 0, all_time_trades_count: 0 });
    } catch (e) {
      console.error('Failed to load monthly PnL:', e);
    } finally {
      setLoadingMonthlyPnL(false);
    }
  }, [activeWatchlistId, activePortfolioId]);

  useEffect(() => {
    loadPlatformData();
  }, []);

  // Minute-by-minute Mark-to-Market Auto-Refresh Engine
  useEffect(() => {
    const timer = setInterval(() => {
      userPlatformService.getPortfolios().then(pData => {
        if (Array.isArray(pData)) setPortfolios(pData);
      }).catch(() => {});
    }, 60000); // every 60s
    return () => clearInterval(timer);
  }, []);

  // Watchlist Actions
  const handleCreateWatchlist = async (e) => {
    e.preventDefault();
    if (!newWatchlistName.trim()) return;
    try {
      setIsSubmitting(true);
      const created = await userPlatformService.createWatchlist(newWatchlistName.trim());
      setWatchlists(prev => [...prev, created]);
      setActiveWatchlistId(created.id);
      setNewWatchlistName('');
    } catch (err) {
      setGlobalError(err.message || 'Failed to create watchlist.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddSymbol = async (e) => {
    e.preventDefault();
    if (!newSymbolInput.trim() || !activeWatchlistId) return;
    try {
      setIsSubmitting(true);
      const updated = await userPlatformService.addSymbol(activeWatchlistId, newSymbolInput.trim());
      setWatchlists(prev => prev.map(w => w.id === activeWatchlistId ? updated : w));
      setNewSymbolInput('');
    } catch (err) {
      setGlobalError(err.message || 'Failed to add ticker.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveSymbol = async (symbol) => {
    if (!activeWatchlistId) return;
    try {
      const updated = await userPlatformService.removeSymbol(activeWatchlistId, symbol);
      setWatchlists(prev => prev.map(w => w.id === activeWatchlistId ? updated : w));
    } catch (err) {
      setGlobalError(err.message || 'Failed to remove ticker.');
    }
  };

  const handleDeleteWatchlist = async (id) => {
    if (!window.confirm('Delete this watchlist?')) return;
    try {
      await userPlatformService.deleteWatchlist(id);
      const nextList = watchlists.filter(w => w.id !== id);
      setWatchlists(nextList);
      if (activeWatchlistId === id) {
        setActiveWatchlistId(nextList.length > 0 ? nextList[0].id : null);
      }
    } catch (err) {
      setGlobalError(err.message || 'Failed to delete watchlist.');
    }
  };

  // Portfolio Actions
  const handleCreatePortfolio = async (e) => {
    e.preventDefault();
    if (!newPortfolioName.trim()) return;
    try {
      setIsSubmitting(true);
      const created = await userPlatformService.createPortfolio(newPortfolioName.trim());
      setPortfolios(prev => [...prev, created]);
      setActivePortfolioId(created.id);
      setNewPortfolioName('');
    } catch (err) {
      setGlobalError(err.message || 'Failed to create portfolio.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePortfolio = async (id) => {
    if (!window.confirm('Delete this options portfolio and all associated positions?')) return;
    try {
      await userPlatformService.deletePortfolio(id);
      const nextList = portfolios.filter(p => p.id !== id);
      setPortfolios(nextList);
      if (activePortfolioId === id) {
        setActivePortfolioId(nextList.length > 0 ? nextList[0].id : null);
      }
    } catch (err) {
      setGlobalError(err.message || 'Failed to delete portfolio.');
    }
  };

  // Square Off Execution
  const handleOpenSquareOff = (pos) => {
    setSquareOffModal({
      isOpen: true,
      position: pos,
      exitPrice: pos.current_price || pos.entry_price
    });
  };

  const handleConfirmSquareOff = async () => {
    if (!squareOffModal.position || !activePortfolioId) return;
    try {
      setIsSquaringOff(true);
      await userPlatformService.squareOffPosition(
        activePortfolioId,
        squareOffModal.position.id,
        squareOffModal.exitPrice
      );
      setSquareOffModal({ isOpen: false, position: null, exitPrice: 0 });
      // Refresh portfolio positions and monthly journal
      const [refreshedPf, refreshedPnl] = await Promise.all([
        userPlatformService.getPortfolios(),
        userPlatformService.getMonthlyPnLReport()
      ]);
      setPortfolios(refreshedPf || []);
      setMonthlyPnL(refreshedPnl || { months: [], all_time_realized_pl: 0, all_time_win_rate_pct: 0, all_time_trades_count: 0 });
    } catch (err) {
      setGlobalError(err.message || 'Failed to square off position.');
    } finally {
      setIsSquaringOff(false);
    }
  };

  const handleDeletePosition = async (posId) => {
    if (!activePortfolioId) return;
    try {
      await userPlatformService.removePosition(activePortfolioId, posId);
      const refreshed = await userPlatformService.getPortfolios();
      setPortfolios(refreshed || []);
    } catch (err) {
      setGlobalError(err.message || 'Failed to remove position.');
    }
  };

  // Password Submit
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(false);

    if (newPassword.length < 6) {
      setPwdError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('New passwords do not match.');
      return;
    }

    try {
      setIsUpdatingPwd(true);
      await changePassword(oldPassword, newPassword);
      setPwdSuccess(true);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPwdSuccess(false), 3000);
    } catch (err) {
      setPwdError(err.message || 'Failed to change password.');
    } finally {
      setIsUpdatingPwd(false);
    }
  };

  const activeWl = watchlists.find(w => w.id === activeWatchlistId) || watchlists[0];
  const activePort = portfolios.find(p => p.id === activePortfolioId) || portfolios[0];
  const userInitial = (user?.username || user?.email || 'A')[0].toUpperCase();

  return (
    <div style={{
      minHeight: '100%',
      backgroundColor: '#121212',
      color: '#ffffff',
      display: 'flex',
      flexDirection: 'column',
      padding: '24px 32px 48px',
      boxSizing: 'border-box'
    }}>
      {/* Top Bar: Return link + Profile overview */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: '20px',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        marginBottom: '24px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <button
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              backgroundColor: '#1e1e1e',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              borderRadius: '8px',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background-color 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#282828'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#1e1e1e'; }}
          >
            <ArrowLeft size={15} />
            <span>Back to Terminal</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: '#262626',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '0.92rem',
              fontWeight: 700
            }}>
              {userInitial}
            </div>
            <div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: '#ffffff', lineHeight: 1.2 }}>
                {user?.username || 'admin'}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '2px' }}>
                {user?.email || 'admin517@gmail.com'}
              </div>
            </div>
          </div>
        </div>

        {/* Workspace Quick Tabs (Monochrome Institutional Palette) */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          backgroundColor: '#181818',
          padding: '4px',
          borderRadius: '10px',
          border: '1px solid rgba(255, 255, 255, 0.08)'
        }}>
          <button
            onClick={() => setActiveTab('watchlists')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: activeTab === 'watchlists' ? '#ffffff' : 'transparent',
              color: activeTab === 'watchlists' ? '#000000' : '#a1a1aa',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <Star size={14} />
            <span>My Watchlists</span>
          </button>

          <button
            onClick={() => setActiveTab('portfolios')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: activeTab === 'portfolios' ? '#ffffff' : 'transparent',
              color: activeTab === 'portfolios' ? '#000000' : '#a1a1aa',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <Briefcase size={14} />
            <span>Options Portfolio</span>
          </button>

          <button
            onClick={() => setActiveTab('monthly-pnl')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: activeTab === 'monthly-pnl' ? '#ffffff' : 'transparent',
              color: activeTab === 'monthly-pnl' ? '#000000' : '#a1a1aa',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <TrendingUp size={14} />
            <span>Monthly Gains & Losses</span>
          </button>

          <button
            onClick={() => setActiveTab('password')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: activeTab === 'password' ? '#ffffff' : 'transparent',
              color: activeTab === 'password' ? '#000000' : '#a1a1aa',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <KeyRound size={14} />
            <span>Change Password</span>
          </button>

          <div style={{ width: '1px', height: '18px', backgroundColor: 'rgba(255, 255, 255, 0.1)', margin: '0 4px' }} />

          <button
            onClick={logout}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#ef4444',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.12)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Global Error Banner */}
      {globalError && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          backgroundColor: 'rgba(239, 68, 68, 0.15)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          borderRadius: '8px',
          color: '#fca5a5',
          fontSize: '0.84rem',
          marginBottom: '20px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} color="#ef4444" />
            <span>{globalError}</span>
          </div>
          <button
            onClick={() => setGlobalError(null)}
            style={{ background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '0.8rem' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* SCREEN 1: MY WATCHLISTS (WITH ENRICHED REAL-TIME QUOTES)        */}
      {/* ============================================================== */}
      {activeTab === 'watchlists' && (
        <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: '20px', flex: 1 }}>
          {/* Left: Watchlists Directory */}
          <div style={{
            backgroundColor: '#181818',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '12px',
            padding: '16px',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#ffffff', marginBottom: '12px' }}>
              Your Watchlists ({watchlists.length})
            </div>

            <form onSubmit={handleCreateWatchlist} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <input
                type="text"
                placeholder="New watchlist..."
                value={newWatchlistName}
                onChange={(e) => setNewWatchlistName(e.target.value)}
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  backgroundColor: '#121212',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                disabled={isSubmitting || !newWatchlistName.trim()}
                style={{
                  padding: '7px 12px',
                  backgroundColor: '#ffffff',
                  color: '#000000',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: isSubmitting || !newWatchlistName.trim() ? 'not-allowed' : 'pointer',
                  opacity: isSubmitting || !newWatchlistName.trim() ? 0.5 : 1
                }}
              >
                <Plus size={14} />
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1, overflowY: 'auto' }}>
              {watchlists.map(w => (
                <div
                  key={w.id}
                  onClick={() => setActiveWatchlistId(w.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '9px 12px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    backgroundColor: activeWatchlistId === w.id ? '#242424' : 'transparent',
                    border: activeWatchlistId === w.id ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid transparent',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#ffffff' }}>
                      {w.name}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>
                      {(w.symbols || []).length} tickers
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteWatchlist(w.id);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#ef4444',
                      cursor: 'pointer',
                      opacity: 0.7
                    }}
                    title="Delete Watchlist"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
              {watchlists.length === 0 && (
                <div style={{ textAlign: 'center', padding: '24px', color: '#94a3b8', fontSize: '0.8rem' }}>
                  No watchlists yet. Create one above!
                </div>
              )}
            </div>
          </div>

          {/* Right: Active Watchlist Content with Enriched Live Quotes */}
          <div style={{
            backgroundColor: '#181818',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '12px',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {activeWl ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                  <div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff' }}>
                      {activeWl.name}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '2px' }}>
                      Live market feed for your bookmarked tickers. Click any symbol to open deep dive chart.
                    </div>
                  </div>

                  {/* Add Symbol Form */}
                  <form onSubmit={handleAddSymbol} style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      placeholder="Add ticker (e.g. NVDA)..."
                      value={newSymbolInput}
                      onChange={(e) => setNewSymbolInput(e.target.value.toUpperCase())}
                      style={{
                        padding: '7px 12px',
                        backgroundColor: '#121212',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        borderRadius: '6px',
                        color: '#ffffff',
                        fontSize: '0.82rem',
                        outline: 'none',
                        textTransform: 'uppercase'
                      }}
                    />
                    <button
                      type="submit"
                      disabled={isSubmitting || !newSymbolInput.trim()}
                      style={{
                        padding: '7px 14px',
                        backgroundColor: '#ffffff',
                        color: '#000000',
                        border: 'none',
                        borderRadius: '6px',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: isSubmitting || !newSymbolInput.trim() ? 'not-allowed' : 'pointer',
                        opacity: isSubmitting || !newSymbolInput.trim() ? 0.5 : 1
                      }}
                    >
                      + Add
                    </button>
                  </form>
                </div>

                {/* Enriched Live Quotes Table */}
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ color: '#888888', borderBottom: '1px solid #27272a' }}>
                        <th style={{ padding: '10px 12px' }}>Ticker</th>
                        <th style={{ padding: '10px 12px' }}>Last Price</th>
                        <th style={{ padding: '10px 12px' }}>Day Change</th>
                        <th style={{ padding: '10px 12px' }}>Volume</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activeWl.quotes && activeWl.quotes.length > 0
                        ? activeWl.quotes
                        : (activeWl.symbols || []).map(s => ({ symbol: s, current_price: 0, change: 0, change_percent: 0, volume: 0 }))
                      ).map(q => {
                        const priceVal = q.current_price || q.price || 0;
                        const chgVal = q.change !== undefined ? q.change : 0;
                        const chgPctVal = q.change_percent !== undefined ? q.change_percent : (q.percent_change !== undefined ? q.percent_change : 0);
                        const isGain = chgVal >= 0;
                        return (
                          <tr
                            key={q.symbol}
                            style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)', transition: 'background-color 0.12s ease' }}
                            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#1e1e1e'; }}
                            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                          >
                            <td style={{ padding: '12px', fontWeight: 700, fontFamily: 'monospace', fontSize: '0.94rem', color: '#ffffff' }}>
                              {q.symbol}
                            </td>
                            <td style={{ padding: '12px', fontFamily: 'monospace', fontWeight: 600 }}>
                              {priceVal > 0 ? formatCurrency(priceVal) : '—'}
                            </td>
                            <td style={{ padding: '12px' }}>
                              {priceVal > 0 ? (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    fontSize: '0.74rem',
                                    fontWeight: 700,
                                    backgroundColor: isGain ? 'rgba(34, 197, 94, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                                    color: isGain ? '#22c55e' : '#ef4444',
                                    border: `1px solid ${isGain ? 'rgba(34, 197, 94, 0.28)' : 'rgba(239, 68, 68, 0.28)'}`
                                  }}
                                >
                                  {isGain ? '+' : ''}{chgVal.toFixed(2)} ({isGain ? '+' : ''}{chgPctVal.toFixed(2)}%)
                                </span>
                              ) : '—'}
                            </td>
                            <td style={{ padding: '12px', color: '#a1a1aa', fontFamily: 'monospace' }}>
                              {q.volume > 0 ? formatVolume(q.volume) : '—'}
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                  onClick={() => {
                                    if (onSelectStock) onSelectStock(q.symbol);
                                  }}
                                  style={{
                                    padding: '5px 10px',
                                    backgroundColor: '#ffffff',
                                    color: '#000000',
                                    border: 'none',
                                    borderRadius: '4px',
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                >
                                  <span>Deep Dive</span>
                                  <ExternalLink size={11} />
                                </button>
                                <button
                                  onClick={() => handleRemoveSymbol(q.symbol)}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#ef4444',
                                    cursor: 'pointer',
                                    padding: '4px'
                                  }}
                                  title="Remove from Watchlist"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {(activeWl.symbols || []).length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                            No symbols in this watchlist. Enter a ticker above or bookmark from stock studio!
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div style={{ padding: '60px', textAlign: 'center', color: '#94a3b8' }}>
                Select or create a watchlist to begin.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SCREEN 2: OPTIONS CONTRACT PORTFOLIO & REAL-TIME MARK-TO-MARKET */}
      {/* ============================================================== */}
      {activeTab === 'portfolios' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Portfolio Header Bar & Switcher */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#181818',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            borderRadius: '12px',
            padding: '14px 20px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '0.84rem', color: '#94a3b8' }}>Active Portfolio:</span>
              <select
                value={activePortfolioId || ''}
                onChange={(e) => setActivePortfolioId(Number(e.target.value))}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#121212',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '0.85rem',
                  outline: 'none'
                }}
              >
                {portfolios.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>

              <button
                onClick={loadPlatformData}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '5px 10px',
                  backgroundColor: '#242424',
                  border: '1px solid #333333',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '0.74rem',
                  cursor: 'pointer'
                }}
                title="Refresh Mark-to-Market"
              >
                <RefreshCw size={12} />
                <span>Mark-to-Market</span>
              </button>

              {onOpenAnalytics && activePortfolioId && (
                <button
                  onClick={() => onOpenAnalytics(activePortfolioId)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 12px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #ffffff',
                    borderRadius: '6px',
                    color: '#000000',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                  title="View Sharpe, Drawdown, and Quantitative Portfolio Analytics"
                >
                  <BarChart2 size={12} />
                  <span>Analytics</span>
                </button>
              )}
            </div>

            {/* Create Portfolio Form */}
            <form onSubmit={handleCreatePortfolio} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="New portfolio name..."
                value={newPortfolioName}
                onChange={(e) => setNewPortfolioName(e.target.value)}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#121212',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '0.82rem',
                  outline: 'none'
                }}
              />
              <button
                type="submit"
                disabled={isSubmitting || !newPortfolioName.trim()}
                style={{
                  padding: '6px 14px',
                  backgroundColor: '#ffffff',
                  color: '#000000',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: isSubmitting || !newPortfolioName.trim() ? 'not-allowed' : 'pointer'
                }}
              >
                + Create
              </button>
            </form>
          </div>

          {activePort ? (
            <>
              {/* Financial Metrics Row (NO HARDCODED CASH RESERVES) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
                <div style={{
                  backgroundColor: '#181818',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '12px',
                  padding: '16px 20px'
                }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Open Position Value
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#ffffff', marginTop: '4px', fontFamily: 'monospace' }}>
                    {formatCurrency(activePort.total_open_value || 0)}
                  </div>
                </div>

                <div style={{
                  backgroundColor: '#181818',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '12px',
                  padding: '16px 20px'
                }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Unrealized P&L
                  </div>
                  <div style={{
                    fontSize: '1.45rem',
                    fontWeight: 800,
                    marginTop: '4px',
                    fontFamily: 'monospace',
                    color: (activePort.total_unrealized_pl || 0) >= 0 ? '#22c55e' : '#ef4444'
                  }}>
                    {(activePort.total_unrealized_pl || 0) >= 0 ? '+' : ''}
                    {formatCurrency(activePort.total_unrealized_pl || 0)}
                  </div>
                </div>

                <div style={{
                  backgroundColor: '#181818',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '12px',
                  padding: '16px 20px'
                }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Realized P&L (Closed)
                  </div>
                  <div style={{
                    fontSize: '1.45rem',
                    fontWeight: 800,
                    marginTop: '4px',
                    fontFamily: 'monospace',
                    color: (activePort.total_realized_pl || 0) >= 0 ? '#22c55e' : '#ef4444'
                  }}>
                    {(activePort.total_realized_pl || 0) >= 0 ? '+' : ''}
                    {formatCurrency(activePort.total_realized_pl || 0)}
                  </div>
                </div>

                <div style={{
                  backgroundColor: '#181818',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '12px',
                  padding: '16px 20px'
                }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Active Contracts
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#ffffff', marginTop: '4px', fontFamily: 'monospace' }}>
                    {activePort.open_positions_count || 0}
                  </div>
                </div>
              </div>

              {/* Options Positions Table */}
              <div style={{
                backgroundColor: '#181818',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '12px',
                padding: '20px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#ffffff' }}>
                      Active Option Contracts ({(activePort.positions || []).length})
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#888888', marginTop: '2px' }}>
                      To execute new positions, use the 1-click trade action directly in the Option Chain table.
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeletePortfolio(activePort.id)}
                    style={{
                      background: 'transparent',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      color: '#ef4444',
                      padding: '5px 10px',
                      borderRadius: '6px',
                      fontSize: '0.72rem',
                      cursor: 'pointer'
                    }}
                  >
                    Delete Portfolio
                  </button>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ color: '#888888', borderBottom: '1px solid #27272a' }}>
                        <th style={{ padding: '8px 12px' }}>Contract</th>
                        <th style={{ padding: '8px 12px' }}>Expiry / DTE</th>
                        <th style={{ padding: '8px 12px' }}>Side</th>
                        <th style={{ padding: '8px 12px' }}>Contracts</th>
                        <th style={{ padding: '8px 12px' }}>Entry Premium</th>
                        <th style={{ padding: '8px 12px' }}>Current Premium</th>
                        <th style={{ padding: '8px 12px' }}>Position Value</th>
                        <th style={{ padding: '8px 12px' }}>Unrealized P&L</th>
                        <th style={{ padding: '8px 12px', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activePort.positions || []).map(pos => {
                        const isCall = pos.option_type?.toUpperCase() === 'CALL';
                        const isGain = (pos.unrealized_pl || 0) >= 0;
                        return (
                          <tr key={pos.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                            <td style={{ padding: '12px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ fontWeight: 800, fontFamily: 'monospace', fontSize: '0.92rem' }}>{pos.symbol}</span>
                                <span
                                  style={{
                                    fontSize: '0.64rem',
                                    fontWeight: 800,
                                    padding: '1px 5px',
                                    borderRadius: '3px',
                                    backgroundColor: isCall ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                    color: isCall ? '#22c55e' : '#ef4444'
                                  }}
                                >
                                  {formatCurrency(pos.strike_price)} {pos.option_type}
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: '12px' }}>
                              <div style={{ fontSize: '0.8rem', fontFamily: 'monospace' }}>{pos.expiration_date}</div>
                              <div style={{ fontSize: '0.7rem', color: '#888888' }}>
                                {pos.status === 'EXPIRED' ? (
                                  <span style={{ color: '#ef4444', fontWeight: 700 }}>Expired</span>
                                ) : (
                                  `${pos.dte}d left`
                                )}
                              </div>
                            </td>
                            <td style={{ padding: '12px' }}>
                              <span
                                style={{
                                  fontSize: '0.7rem',
                                  fontWeight: 700,
                                  color: pos.action === 'BUY' ? '#ffffff' : '#f59e0b'
                                }}
                              >
                                {pos.action}
                              </span>
                            </td>
                            <td style={{ padding: '12px', fontFamily: 'monospace' }}>
                              {pos.contracts} ({pos.contracts * 100} Shs)
                            </td>
                            <td style={{ padding: '12px', fontFamily: 'monospace' }}>
                              {formatCurrency(pos.entry_price)}
                            </td>
                            <td style={{ padding: '12px', fontFamily: 'monospace', fontWeight: 600 }}>
                              {formatCurrency(pos.current_price || pos.entry_price)}
                            </td>
                            <td style={{ padding: '12px', fontFamily: 'monospace', fontWeight: 700 }}>
                              {formatCurrency(pos.current_value || 0)}
                            </td>
                            <td style={{ padding: '12px', fontFamily: 'monospace', fontWeight: 700, color: isGain ? '#22c55e' : '#ef4444' }}>
                              {isGain ? '+' : ''}{formatCurrency(pos.unrealized_pl || 0)} ({isGain ? '+' : ''}{pos.unrealized_pl_pct?.toFixed(1)}%)
                            </td>
                            <td style={{ padding: '12px', textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                {pos.status === 'OPEN' ? (
                                  <button
                                    onClick={() => handleOpenSquareOff(pos)}
                                    style={{
                                      padding: '4px 10px',
                                      backgroundColor: '#ffffff',
                                      color: '#000000',
                                      border: 'none',
                                      borderRadius: '4px',
                                      fontSize: '0.72rem',
                                      fontWeight: 700,
                                      cursor: 'pointer'
                                    }}
                                  >
                                    Square Off
                                  </button>
                                ) : (
                                  <span style={{ fontSize: '0.72rem', color: '#666666' }}>{pos.status}</span>
                                )}
                                <button
                                  onClick={() => handleDeletePosition(pos.id)}
                                  style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px' }}
                                  title="Delete Record"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {(activePort.positions || []).length === 0 && (
                        <tr>
                          <td colSpan={9} style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                            No active option contracts in this portfolio. Open the Option Chain on any stock to execute 1-click trades!
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '60px', color: '#94a3b8' }}>
              No options portfolios created yet. Create one above!
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* SCREEN 3: MONTHLY GAINS & LOSSES FINANCIAL JOURNAL             */}
      {/* ============================================================== */}
      {activeTab === 'monthly-pnl' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          {/* Top All-Time Performance Banner */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
            <div style={{
              backgroundColor: '#181818',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              padding: '18px 22px'
            }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                All-Time Realized P&L
              </div>
              <div style={{
                fontSize: '1.6rem',
                fontWeight: 800,
                marginTop: '4px',
                fontFamily: 'monospace',
                color: (monthlyPnL.all_time_realized_pl || 0) >= 0 ? '#22c55e' : '#ef4444'
              }}>
                {(monthlyPnL.all_time_realized_pl || 0) >= 0 ? '+' : ''}
                {formatCurrency(monthlyPnL.all_time_realized_pl || 0)}
              </div>
            </div>

            <div style={{
              backgroundColor: '#181818',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              padding: '18px 22px'
            }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Overall Win Rate
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ffffff', marginTop: '4px', fontFamily: 'monospace' }}>
                {monthlyPnL.all_time_win_rate_pct?.toFixed(1) || '0.0'}%
              </div>
            </div>

            <div style={{
              backgroundColor: '#181818',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              padding: '18px 22px'
            }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Completed Trades
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ffffff', marginTop: '4px', fontFamily: 'monospace' }}>
                {monthlyPnL.all_time_trades_count || 0}
              </div>
            </div>
          </div>

          {/* Month Cards Breakdown */}
          {loadingMonthlyPnL ? (
            <div style={{ padding: '60px', textAlign: 'center', color: '#888888' }}>
              Loading financial performance journal...
            </div>
          ) : (monthlyPnL.months || []).length === 0 ? (
            <div style={{
              backgroundColor: '#181818',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: '12px',
              padding: '60px',
              textAlign: 'center',
              color: '#94a3b8'
            }}>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff', marginBottom: '8px' }}>
                No Closed or Expired Trades Yet
              </div>
              <p style={{ fontSize: '0.82rem', color: '#888888', maxWidth: '420px', margin: '0 auto' }}>
                When you square off open options positions or contracts expire, their audited P&L will automatically appear grouped by month in this financial journal.
              </p>
            </div>
          ) : (
            monthlyPnL.months.map(m => {
              const isMonthGain = (m.net_realized_pl || 0) >= 0;
              return (
                <div
                  key={m.month}
                  style={{
                    backgroundColor: '#181818',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '12px',
                    padding: '22px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                    <div>
                      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#ffffff' }}>
                        {m.month} Financial Summary
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#888888', marginTop: '2px' }}>
                        {m.total_trades} trades closed / expired • {m.winning_trades} wins, {m.losing_trades} losses ({m.win_rate_pct.toFixed(1)}% win rate)
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.72rem', color: '#888888', textTransform: 'uppercase' }}>
                        Net Realized P&L
                      </div>
                      <div style={{
                        fontSize: '1.35rem',
                        fontWeight: 800,
                        fontFamily: 'monospace',
                        color: isMonthGain ? '#22c55e' : '#ef4444'
                      }}>
                        {isMonthGain ? '+' : ''}{formatCurrency(m.net_realized_pl)}
                      </div>
                    </div>
                  </div>

                  {/* Audit Ledger for the Month */}
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ color: '#777777', borderBottom: '1px solid #27272a' }}>
                          <th style={{ padding: '8px 10px' }}>Contract</th>
                          <th style={{ padding: '8px 10px' }}>Side</th>
                          <th style={{ padding: '8px 10px' }}>Qty</th>
                          <th style={{ padding: '8px 10px' }}>Entry</th>
                          <th style={{ padding: '8px 10px' }}>Exit / Payoff</th>
                          <th style={{ padding: '8px 10px' }}>Realized P&L</th>
                          <th style={{ padding: '8px 10px' }}>Status</th>
                          <th style={{ padding: '8px 10px', textAlign: 'right' }}>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(m.trades || []).map(t => {
                          const isTradeGain = (t.realized_pl || 0) >= 0;
                          return (
                            <tr key={t.id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                              <td style={{ padding: '10px', fontWeight: 700, fontFamily: 'monospace' }}>
                                {t.symbol} {formatCurrency(t.strike_price)} {t.option_type}
                              </td>
                              <td style={{ padding: '10px' }}>{t.action}</td>
                              <td style={{ padding: '10px', fontFamily: 'monospace' }}>{t.contracts}</td>
                              <td style={{ padding: '10px', fontFamily: 'monospace' }}>{formatCurrency(t.entry_price)}</td>
                              <td style={{ padding: '10px', fontFamily: 'monospace' }}>{formatCurrency(t.exit_price || 0)}</td>
                              <td style={{ padding: '10px', fontFamily: 'monospace', fontWeight: 700, color: isTradeGain ? '#22c55e' : '#ef4444' }}>
                                {isTradeGain ? '+' : ''}{formatCurrency(t.realized_pl || 0)}
                              </td>
                              <td style={{ padding: '10px' }}>
                                <span
                                  style={{
                                    fontSize: '0.66rem',
                                    fontWeight: 700,
                                    padding: '2px 6px',
                                    borderRadius: '3px',
                                    backgroundColor: t.status === 'CLOSED' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                    color: t.status === 'CLOSED' ? '#22c55e' : '#ef4444'
                                  }}
                                >
                                  {t.status}
                                </span>
                              </td>
                              <td style={{ padding: '10px', textAlign: 'right', color: '#888888', fontSize: '0.74rem' }}>
                                {(t.closed_at || t.expiration_date || '').split('T')[0]}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* SCREEN 4: CHANGE PASSWORD (PURE BLACK & WHITE)                 */}
      {/* ============================================================== */}
      {activeTab === 'password' && (
        <div style={{
          maxWidth: '480px',
          margin: '0 auto',
          width: '100%',
          backgroundColor: '#181818',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '14px',
          padding: '28px',
          boxSizing: 'border-box'
        }}>
          <div style={{ textAlign: 'center', marginBottom: '22px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '10px',
              backgroundColor: '#242424',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              marginBottom: '10px'
            }}>
              <KeyRound size={22} color="#ffffff" />
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#ffffff' }}>
              Change Password
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '4px' }}>
              Update credentials for account: <strong style={{ color: '#ffffff' }}>{user?.email || 'admin517@gmail.com'}</strong>
            </div>
          </div>

          {pwdError && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: '8px',
              color: '#fca5a5',
              fontSize: '0.82rem',
              marginBottom: '16px'
            }}>
              <AlertCircle size={15} color="#ef4444" style={{ flexShrink: 0 }} />
              <span>{pwdError}</span>
            </div>
          )}

          {pwdSuccess && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 14px',
              backgroundColor: 'rgba(16, 185, 129, 0.15)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '8px',
              color: '#6ee7b7',
              fontSize: '0.82rem',
              marginBottom: '16px'
            }}>
              <Check size={15} color="#10b981" style={{ flexShrink: 0 }} />
              <span>Password successfully updated!</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#94a3b8', marginBottom: '6px' }}>
                Current Password
              </label>
              <input
                type="password"
                placeholder="••••••••"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#121212',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#94a3b8', marginBottom: '6px' }}>
                New Password (minimum 6 characters)
              </label>
              <input
                type={showPwd ? 'text' : 'password'}
                placeholder="••••••••"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#121212',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#94a3b8', marginBottom: '6px' }}>
                Confirm New Password
              </label>
              <input
                type={showPwd ? 'text' : 'password'}
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#121212',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  fontSize: '0.85rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            <button
              type="submit"
              disabled={isUpdatingPwd}
              style={{
                marginTop: '10px',
                padding: '11px',
                backgroundColor: '#ffffff',
                color: '#000000',
                border: 'none',
                borderRadius: '8px',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: isUpdatingPwd ? 'not-allowed' : 'pointer',
                opacity: isUpdatingPwd ? 0.7 : 1,
                transition: 'background-color 0.15s ease'
              }}
            >
              {isUpdatingPwd ? 'Updating Password…' : 'Update Password'}
            </button>
          </form>
        </div>
      )}

      {/* Square Off Modal Popup */}
      {squareOffModal.isOpen && squareOffModal.position && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setSquareOffModal({ isOpen: false, position: null, exitPrice: 0 })}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              backgroundColor: '#161616',
              border: '1px solid #27272a',
              borderRadius: '14px',
              padding: '24px',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.9)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#ffffff', marginBottom: '6px' }}>
              Square Off Option Position
            </div>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: '16px' }}>
              Closing {squareOffModal.position.contracts} contract(s) of {squareOffModal.position.symbol} {formatCurrency(squareOffModal.position.strike_price)} {squareOffModal.position.option_type}
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.74rem', color: '#a1a1aa', fontWeight: 600, marginBottom: '6px' }}>
                Exit Premium ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.00"
                value={squareOffModal.exitPrice}
                onChange={(e) => setSquareOffModal(prev => ({ ...prev, exitPrice: parseFloat(e.target.value) || 0 }))}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  backgroundColor: '#121212',
                  border: '1px solid #333333',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontSize: '0.88rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Estimated Realized P&L */}
            {(() => {
              const diff = squareOffModal.position.action === 'BUY'
                ? squareOffModal.exitPrice - squareOffModal.position.entry_price
                : squareOffModal.position.entry_price - squareOffModal.exitPrice;
              const estPnL = diff * squareOffModal.position.contracts * 100;
              const isProfit = estPnL >= 0;
              return (
                <div style={{
                  padding: '12px',
                  backgroundColor: '#121212',
                  borderRadius: '8px',
                  border: '1px solid #242424',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}>
                  <span style={{ fontSize: '0.74rem', color: '#888888' }}>Est. Realized P&L:</span>
                  <span style={{ fontSize: '1rem', fontWeight: 800, fontFamily: 'monospace', color: isProfit ? '#22c55e' : '#ef4444' }}>
                    {isProfit ? '+' : ''}{formatCurrency(estPnL)}
                  </span>
                </div>
              );
            })()}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setSquareOffModal({ isOpen: false, position: null, exitPrice: 0 })}
                style={{
                  flex: 1,
                  padding: '10px',
                  backgroundColor: '#242424',
                  border: '1px solid #333333',
                  borderRadius: '6px',
                  color: '#ffffff',
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSquaringOff}
                onClick={handleConfirmSquareOff}
                style={{
                  flex: 1,
                  padding: '10px',
                  backgroundColor: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  color: '#000000',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: isSquaringOff ? 'not-allowed' : 'pointer'
                }}
              >
                {isSquaringOff ? 'Closing...' : 'Confirm Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
