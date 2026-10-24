import React, { useState, useEffect } from 'react';
import {
  X,
  Star,
  Briefcase,
  Sliders,
  Plus,
  Trash2,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  Check,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { userPlatformService } from '../../services/userPlatformService';
import { formatCurrency, formatPercent } from '../../utils/formatters';

export default function UserPlatformModal({
  isOpen,
  onClose,
  initialTab = 'watchlists', // 'watchlists' | 'portfolios' | 'presets'
  onSelectStock,
  onApplyPreset,
  activeIndicators,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);

  // Watchlists state
  const [watchlists, setWatchlists] = useState([]);
  const [loadingWatchlists, setLoadingWatchlists] = useState(false);
  const [newWatchlistName, setNewWatchlistName] = useState('');
  const [newSymbolInput, setNewSymbolInput] = useState('');
  const [activeWatchlistId, setActiveWatchlistId] = useState(null);

  // Portfolios state
  const [portfolios, setPortfolios] = useState([]);
  const [loadingPortfolios, setLoadingPortfolios] = useState(false);
  const [activePortfolioId, setActivePortfolioId] = useState(null);
  const [showAddPosition, setShowAddPosition] = useState(false);
  const [newPortfolioName, setNewPortfolioName] = useState('');
  const [posSymbol, setPosSymbol] = useState('');
  const [posShares, setPosShares] = useState('');
  const [posPrice, setPosPrice] = useState('');
  const [posNotes, setPosNotes] = useState('');

  // Presets state
  const [presets, setPresets] = useState([]);
  const [loadingPresets, setLoadingPresets] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    loadAll();
  }, [isOpen]);

  const loadAll = async () => {
    setError(null);
    try {
      setLoadingWatchlists(true);
      const wlData = await userPlatformService.getWatchlists();
      setWatchlists(wlData);
      if (wlData.length > 0 && !activeWatchlistId) {
        setActiveWatchlistId(wlData[0].id);
      }
    } catch (e) {
      // ignore initial load error
    } finally {
      setLoadingWatchlists(false);
    }

    try {
      setLoadingPortfolios(true);
      const pData = await userPlatformService.getPortfolios();
      setPortfolios(pData);
      if (pData.length > 0 && !activePortfolioId) {
        setActivePortfolioId(pData[0].id);
      }
    } catch (e) {
      // ignore
    } finally {
      setLoadingPortfolios(false);
    }

    try {
      setLoadingPresets(true);
      const prData = await userPlatformService.getPresets();
      setPresets(prData);
    } catch (e) {
      // ignore
    } finally {
      setLoadingPresets(false);
    }
  };

  if (!isOpen) return null;

  // --- Watchlist Handlers ---
  const handleCreateWatchlist = async (e) => {
    e.preventDefault();
    if (!newWatchlistName.trim()) return;
    try {
      setIsSubmitting(true);
      const created = await userPlatformService.createWatchlist(newWatchlistName.trim());
      setWatchlists([...watchlists, created]);
      setActiveWatchlistId(created.id);
      setNewWatchlistName('');
    } catch (err) {
      setError(err.message);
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
      setWatchlists(watchlists.map(w => w.id === activeWatchlistId ? updated : w));
      setNewSymbolInput('');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveSymbol = async (symbol) => {
    if (!activeWatchlistId) return;
    try {
      const updated = await userPlatformService.removeSymbol(activeWatchlistId, symbol);
      setWatchlists(watchlists.map(w => w.id === activeWatchlistId ? updated : w));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteWatchlist = async (id) => {
    try {
      await userPlatformService.deleteWatchlist(id);
      const remaining = watchlists.filter(w => w.id !== id);
      setWatchlists(remaining);
      if (activeWatchlistId === id) {
        setActiveWatchlistId(remaining.length > 0 ? remaining[0].id : null);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  // --- Portfolio Handlers ---
  const handleCreatePortfolio = async (e) => {
    e.preventDefault();
    if (!newPortfolioName.trim()) return;
    try {
      setIsSubmitting(true);
      const created = await userPlatformService.createPortfolio(newPortfolioName.trim(), 'USD', 100000);
      setPortfolios([...portfolios, created]);
      setActivePortfolioId(created.id);
      setNewPortfolioName('');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddPosition = async (e) => {
    e.preventDefault();
    if (!activePortfolioId || !posSymbol.trim() || !posShares || !posPrice) return;
    try {
      setIsSubmitting(true);
      await userPlatformService.addPosition(activePortfolioId, {
        symbol: posSymbol.trim(),
        shares: posShares,
        average_buy_price: posPrice,
        notes: posNotes
      });
      // Refresh portfolios
      const refreshed = await userPlatformService.getPortfolios();
      setPortfolios(refreshed);
      setShowAddPosition(false);
      setPosSymbol('');
      setPosShares('');
      setPosPrice('');
      setPosNotes('');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemovePosition = async (positionId) => {
    if (!activePortfolioId) return;
    try {
      await userPlatformService.removePosition(activePortfolioId, positionId);
      const refreshed = await userPlatformService.getPortfolios();
      setPortfolios(refreshed);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeletePortfolio = async (id) => {
    try {
      await userPlatformService.deletePortfolio(id);
      const remaining = portfolios.filter(p => p.id !== id);
      setPortfolios(remaining);
      if (activePortfolioId === id) {
        setActivePortfolioId(remaining.length > 0 ? remaining[0].id : null);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeletePreset = async (presetId) => {
    try {
      await userPlatformService.deletePreset(presetId);
      setPresets(presets.filter(p => p.preset_id !== presetId));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSavePreset = async (e) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    try {
      setIsSubmitting(true);
      const created = await userPlatformService.createPreset({
        name: newPresetName.trim(),
        indicators: activeIndicators || { sma20: true, sma50: true, rsi: true, volume_sma20: true },
        timeframe: '1d'
      });
      setPresets([...presets, created]);
      setNewPresetName('');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeWl = watchlists.find(w => w.id === activeWatchlistId) || watchlists[0];
  const activePort = portfolios.find(p => p.id === activePortfolioId) || portfolios[0];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.8)',
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '680px',
          maxHeight: '85vh',
          backgroundColor: '#181818',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '14px',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.9)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: '#141414'
          }}
        >
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => { setActiveTab('watchlists'); setError(null); }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: activeTab === 'watchlists' ? '#242424' : 'transparent',
                color: activeTab === 'watchlists' ? '#ffffff' : '#94a3b8',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Star size={14} color={activeTab === 'watchlists' ? '#ffffff' : '#94a3b8'} />
              <span>Watchlists</span>
            </button>

            <button
              onClick={() => { setActiveTab('portfolios'); setError(null); }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: activeTab === 'portfolios' ? '#242424' : 'transparent',
                color: activeTab === 'portfolios' ? '#ffffff' : '#94a3b8',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Briefcase size={14} color={activeTab === 'portfolios' ? '#ffffff' : '#94a3b8'} />
              <span>Portfolios</span>
            </button>

            <button
              onClick={() => { setActiveTab('presets'); setError(null); }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: activeTab === 'presets' ? '#242424' : 'transparent',
                color: activeTab === 'presets' ? '#ffffff' : '#94a3b8',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Sliders size={14} color={activeTab === 'presets' ? '#ffffff' : '#94a3b8'} />
              <span>Strategy Presets</span>
            </button>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              display: 'flex',
              padding: '4px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            style={{
              padding: '8px 16px',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              color: '#ef4444',
              fontSize: '0.8rem',
              borderBottom: '1px solid rgba(239, 68, 68, 0.2)'
            }}
          >
            {error}
          </div>
        )}

        {/* Content Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
          {/* ================= TAB 1: WATCHLISTS ================= */}
          {activeTab === 'watchlists' && (
            <div>
              {/* Watchlist Picker / Creator */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {watchlists.map(w => (
                    <button
                      key={w.id}
                      onClick={() => setActiveWatchlistId(w.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        backgroundColor: activeWatchlistId === w.id ? '#ffffff' : '#1e1e1e',
                        color: activeWatchlistId === w.id ? '#000000' : '#e2e8f0',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {w.name} ({w.symbols?.length || 0})
                    </button>
                  ))}
                </div>

                <form onSubmit={handleCreateWatchlist} style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    placeholder="New list name..."
                    value={newWatchlistName}
                    onChange={(e) => setNewWatchlistName(e.target.value)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      backgroundColor: '#111111',
                      border: '1px solid rgba(255, 255, 255, 0.12)',
                      color: '#ffffff',
                      fontSize: '0.8rem',
                      width: '130px'
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || !newWatchlistName.trim()}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#ffffff',
                      color: '#000000',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </form>
              </div>

              {/* Active Watchlist Symbols */}
              {activeWl ? (
                <div style={{ backgroundColor: '#141414', borderRadius: '10px', padding: '16px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                    <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#ffffff' }}>
                      {activeWl.name}
                    </div>
                    {watchlists.length > 1 && (
                      <button
                        onClick={() => handleDeleteWatchlist(activeWl.id)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#ef4444',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '0.74rem'
                        }}
                      >
                        <Trash2 size={13} />
                        <span>Delete List</span>
                      </button>
                    )}
                  </div>

                  {/* Add Symbol Input */}
                  <form onSubmit={handleAddSymbol} style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                    <input
                      type="text"
                      placeholder="Enter ticker (e.g. AAPL, NVDA, TSLA)..."
                      value={newSymbolInput}
                      onChange={(e) => setNewSymbolInput(e.target.value.toUpperCase())}
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        borderRadius: '6px',
                        backgroundColor: '#111111',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        color: '#ffffff',
                        fontSize: '0.85rem'
                      }}
                    />
                    <button
                      type="submit"
                      disabled={isSubmitting || !newSymbolInput.trim()}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: '#ffffff',
                        color: '#000000',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Add Ticker
                    </button>
                  </form>

                  {/* Ticker Badges */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {(activeWl.symbols || []).map(sym => (
                      <div
                        key={sym}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          backgroundColor: '#202020',
                          border: '1px solid rgba(255, 255, 255, 0.12)',
                          color: '#ffffff',
                          fontSize: '0.85rem',
                          fontWeight: 700
                        }}
                      >
                        <span
                          onClick={() => {
                            if (onSelectStock) onSelectStock(sym);
                            onClose();
                          }}
                          style={{ cursor: 'pointer' }}
                          title={`Inspect ${sym}`}
                        >
                          {sym}
                        </span>
                        <button
                          onClick={() => handleRemoveSymbol(sym)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#94a3b8',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'flex'
                          }}
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ))}
                    {(activeWl.symbols || []).length === 0 && (
                      <div style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                        No tickers added yet. Type a ticker symbol above to start tracking.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '0.86rem' }}>
                  No watchlists created yet. Create your first watchlist above!
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 2: PORTFOLIOS ================= */}
          {activeTab === 'portfolios' && (
            <div>
              {/* Portfolio Switcher / Creator */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '10px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {portfolios.map(p => (
                    <button
                      key={p.id}
                      onClick={() => setActivePortfolioId(p.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: '1px solid rgba(255, 255, 255, 0.1)',
                        backgroundColor: activePortfolioId === p.id ? '#ffffff' : '#1e1e1e',
                        color: activePortfolioId === p.id ? '#000000' : '#e2e8f0',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleCreatePortfolio} style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    placeholder="New portfolio..."
                    value={newPortfolioName}
                    onChange={(e) => setNewPortfolioName(e.target.value)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      backgroundColor: '#111111',
                      border: '1px solid rgba(255, 255, 255, 0.12)',
                      color: '#ffffff',
                      fontSize: '0.8rem',
                      width: '130px'
                    }}
                  />
                  <button
                    type="submit"
                    disabled={isSubmitting || !newPortfolioName.trim()}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: '#ffffff',
                      color: '#000000',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </form>
              </div>

              {activePort ? (
                <div>
                  {/* Summary Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '16px' }}>
                    <div style={{ padding: '12px', backgroundColor: '#141414', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>TOTAL VALUE</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#ffffff', marginTop: '4px' }}>
                        {formatCurrency(activePort.total_portfolio_value || 0)}
                      </div>
                    </div>
                    <div style={{ padding: '12px', backgroundColor: '#141414', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>CASH BALANCE</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#ffffff', marginTop: '4px' }}>
                        {formatCurrency(activePort.cash_balance || 0)}
                      </div>
                    </div>
                    <div style={{ padding: '12px', backgroundColor: '#141414', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>UNREALIZED P&L</div>
                      <div style={{
                        fontSize: '1.05rem',
                        fontWeight: 700,
                        color: (activePort.total_unrealized_pl || 0) >= 0 ? '#1aff75' : '#ef4444',
                        marginTop: '4px'
                      }}>
                        {(activePort.total_unrealized_pl || 0) >= 0 ? '+' : ''}{formatCurrency(activePort.total_unrealized_pl || 0)}
                      </div>
                    </div>
                  </div>

                  {/* Add Position Toggle Button */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#ffffff' }}>
                      Positions ({activePort.positions?.length || 0})
                    </div>
                    <button
                      onClick={() => setShowAddPosition(!showAddPosition)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        backgroundColor: '#242424',
                        color: '#ffffff',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {showAddPosition ? 'Cancel' : '+ Add Position'}
                    </button>
                  </div>

                  {/* Add Position Form */}
                  {showAddPosition && (
                    <form onSubmit={handleAddPosition} style={{ backgroundColor: '#121212', padding: '14px', borderRadius: '8px', marginBottom: '14px', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '10px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>Symbol</label>
                          <input
                            type="text"
                            placeholder="AAPL"
                            value={posSymbol}
                            onChange={(e) => setPosSymbol(e.target.value.toUpperCase())}
                            style={{ width: '100%', padding: '6px 10px', borderRadius: '6px', backgroundColor: '#1c1c1c', border: '1px solid rgba(255, 255, 255, 0.1)', color: '#ffffff', fontSize: '0.82rem' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>Shares</label>
                          <input
                            type="number"
                            step="any"
                            placeholder="10"
                            value={posShares}
                            onChange={(e) => setPosShares(e.target.value)}
                            style={{ width: '100%', padding: '6px 10px', borderRadius: '6px', backgroundColor: '#1c1c1c', border: '1px solid rgba(255, 255, 255, 0.1)', color: '#ffffff', fontSize: '0.82rem' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', marginBottom: '4px' }}>Buy Price ($)</label>
                          <input
                            type="number"
                            step="any"
                            placeholder="150.00"
                            value={posPrice}
                            onChange={(e) => setPosPrice(e.target.value)}
                            style={{ width: '100%', padding: '6px 10px', borderRadius: '6px', backgroundColor: '#1c1c1c', border: '1px solid rgba(255, 255, 255, 0.1)', color: '#ffffff', fontSize: '0.82rem' }}
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={isSubmitting || !posSymbol.trim() || !posShares || !posPrice}
                        style={{
                          width: '100%',
                          padding: '8px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#ffffff',
                          color: '#000000',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        Buy Position
                      </button>
                    </form>
                  )}

                  {/* Positions Table */}
                  <div style={{ backgroundColor: '#141414', borderRadius: '8px', overflow: 'hidden', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', color: '#94a3b8', textAlign: 'left' }}>
                          <th style={{ padding: '8px 12px' }}>Symbol</th>
                          <th style={{ padding: '8px 12px' }}>Shares</th>
                          <th style={{ padding: '8px 12px' }}>Avg Price</th>
                          <th style={{ padding: '8px 12px' }}>Market Value</th>
                          <th style={{ padding: '8px 12px' }}>P&L</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(activePort.positions || []).map(pos => (
                          <tr key={pos.position_id} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.04)' }}>
                            <td style={{ padding: '10px 12px', fontWeight: 700, color: '#ffffff' }}>
                              <span
                                onClick={() => {
                                  if (onSelectStock) onSelectStock(pos.symbol);
                                  onClose();
                                }}
                                style={{ cursor: 'pointer' }}
                              >
                                {pos.symbol}
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px', color: '#e2e8f0' }}>{pos.shares}</td>
                            <td style={{ padding: '10px 12px', color: '#e2e8f0' }}>{formatCurrency(pos.average_buy_price)}</td>
                            <td style={{ padding: '10px 12px', color: '#ffffff', fontWeight: 600 }}>{formatCurrency(pos.market_value || (pos.shares * pos.average_buy_price))}</td>
                            <td style={{ padding: '10px 12px', color: (pos.unrealized_pl || 0) >= 0 ? '#1aff75' : '#ef4444' }}>
                              {(pos.unrealized_pl || 0) >= 0 ? '+' : ''}{formatCurrency(pos.unrealized_pl || 0)}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                              <button
                                onClick={() => handleRemovePosition(pos.position_id)}
                                style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                                title="Sell / Close Position"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {(activePort.positions || []).length === 0 && (
                          <tr>
                            <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                              No positions in this portfolio. Click "+ Add Position" to execute your first virtual trade.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '0.86rem' }}>
                  No portfolios created yet. Create one above!
                </div>
              )}
            </div>
          )}

          {/* ================= TAB 3: PRESETS ================= */}
          {activeTab === 'presets' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#ffffff' }}>
                  Saved Indicator Presets ({presets.length})
                </div>
              </div>

              {/* Save current indicators as new preset */}
              <form onSubmit={handleSavePreset} style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                <input
                  type="text"
                  placeholder="Save current setup as preset (e.g. Swing Momentum)..."
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '7px 12px',
                    backgroundColor: '#141414',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    borderRadius: '6px',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  disabled={isSubmitting || !newPresetName.trim()}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    backgroundColor: '#ffffff',
                    color: '#000000',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: isSubmitting || !newPresetName.trim() ? 'not-allowed' : 'pointer',
                    opacity: isSubmitting || !newPresetName.trim() ? 0.5 : 1
                  }}
                >
                  <Plus size={14} />
                  <span>Save Setup</span>
                </button>
              </form>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {presets.map(pr => (
                  <div
                    key={pr.preset_id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 14px',
                      borderRadius: '8px',
                      backgroundColor: '#141414',
                      border: '1px solid rgba(255, 255, 255, 0.08)'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#ffffff' }}>
                        {pr.name}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '3px' }}>
                        Timeframe: {pr.timeframe} • Active Indicators: {Object.keys(pr.indicators || {}).filter(k => pr.indicators[k]).join(', ') || 'Default'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => {
                          if (onApplyPreset) onApplyPreset(pr.indicators);
                          onClose();
                        }}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          border: 'none',
                          backgroundColor: '#ffffff',
                          color: '#000000',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        Apply Strategy
                      </button>
                      <button
                        onClick={() => handleDeletePreset(pr.preset_id)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#ef4444',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center'
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
                {presets.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '0.86rem' }}>
                    No strategy presets saved yet. You can save your indicator setups in the Indicator modal.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
