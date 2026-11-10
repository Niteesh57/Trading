import React, { useState, useEffect } from 'react';
import {
  X,
  Star,
  Sliders,
  Plus,
  Trash2,
  AlertCircle
} from 'lucide-react';
import { userPlatformService } from '../../services/userPlatformService';

export default function UserPlatformModal({
  isOpen,
  onClose,
  initialTab = 'watchlists', // 'watchlists' | 'presets'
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
