import React, { useState, useEffect, useMemo } from 'react';
import {
  Layers,
  Plus,
  Trash2,
  Copy,
  Check,
  Play,
  Bookmark,
  Share2,
  Sliders,
  Clock,
  Sparkles,
  ArrowLeft,
  Search,
  AlertCircle
} from 'lucide-react';
import {
  getBuiltinStrategyTemplates,
  getStrategyPresets,
  createStrategyPreset,
  updateStrategyPreset,
  deleteStrategyPreset,
  applyStrategyPreset
} from '../../services/api';

const AVAILABLE_INDICATORS_CATALOG = [
  { id: 'sma20', name: 'SMA 20', category: 'Moving Averages', desc: 'Simple Moving Average 20 periods' },
  { id: 'sma50', name: 'SMA 50', category: 'Moving Averages', desc: 'Simple Moving Average 50 periods' },
  { id: 'sma200', name: 'SMA 200', category: 'Moving Averages', desc: 'Long-term trend baseline (200 SMA)' },
  { id: 'ema9', name: 'EMA 9', category: 'Moving Averages', desc: 'Fast Exponential Moving Average' },
  { id: 'ema20', name: 'EMA 20', category: 'Moving Averages', desc: '20-period Exponential Moving Average' },
  { id: 'ema50', name: 'EMA 50', category: 'Moving Averages', desc: '50-period Exponential Moving Average' },
  { id: 'wma20', name: 'WMA 20', category: 'Moving Averages', desc: 'Weighted Moving Average' },
  { id: 'dema20', name: 'DEMA 20', category: 'Moving Averages', desc: 'Double Exponential Moving Average' },
  { id: 'tema20', name: 'TEMA 20', category: 'Moving Averages', desc: 'Triple Exponential Moving Average' },
  { id: 'hull_ma', name: 'Hull Moving Average', category: 'Moving Averages', desc: 'Low-lag responsive moving average' },
  { id: 'vwap', name: 'VWAP', category: 'Volume', desc: 'Volume-Weighted Average Price' },
  { id: 'rsi', name: 'RSI (14)', category: 'Oscillators', desc: 'Relative Strength Index (Wilder)' },
  { id: 'stoch', name: 'Stochastic Oscillator', category: 'Oscillators', desc: 'Fast / Slow %K and %D lines' },
  { id: 'stoch_rsi', name: 'Stochastic RSI', category: 'Oscillators', desc: 'Stochastic applied to RSI values' },
  { id: 'macd', name: 'MACD (12, 26, 9)', category: 'Momentum', desc: 'Moving Average Convergence Divergence' },
  { id: 'bollinger', name: 'Bollinger Bands', category: 'Volatility', desc: '20-period 2-std dev volatility envelope' },
  { id: 'keltner', name: 'Keltner Channels', category: 'Volatility', desc: 'EMA 20 with ATR-based bands' },
  { id: 'donchian', name: 'Donchian Channels', category: 'Volatility', desc: '20-period Highest High / Lowest Low' },
  { id: 'atr', name: 'ATR (14)', category: 'Volatility', desc: 'Average True Range volatility metric' },
  { id: 'supertrend', name: 'Supertrend', category: 'Trend', desc: 'Directional volatility trailing stop' },
  { id: 'adx', name: 'ADX Trend Strength', category: 'Trend', desc: 'Average Directional Index with +DI / -DI' },
  { id: 'ichimoku', name: 'Ichimoku Cloud', category: 'Trend', desc: 'Tenkan, Kijun, and Senkou Spans' },
  { id: 'obv', name: 'On-Balance Volume', category: 'Volume', desc: 'Cumulative volume flow indicator' },
  { id: 'mfi', name: 'Money Flow Index', category: 'Volume', desc: 'Volume-weighted RSI' },
  { id: 'cci', name: 'Commodity Channel Index', category: 'Oscillators', desc: 'Cyclical momentum oscillator' },
  { id: 'williams_r', name: 'Williams %R', category: 'Oscillators', desc: 'Overbought / oversold momentum bound' }
];

export default function StrategyPresetsPage({ onBack, onApplyToChart }) {
  const [templates, setTemplates] = useState([]);
  const [userPresets, setUserPresets] = useState([]);
  const [selectedPreset, setSelectedPreset] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  // Editing state
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTimeframe, setEditTimeframe] = useState('1d');
  const [editIndicators, setEditIndicators] = useState([]);
  const [isCreatingNew, setIsCreatingNew] = useState(false);

  // Load presets and templates
  const loadData = async () => {
    setLoading(true);
    try {
      const [tpls, custom] = await Promise.all([
        getBuiltinStrategyTemplates().catch(() => []),
        getStrategyPresets().catch(() => [])
      ]);
      setTemplates(tpls || []);
      setUserPresets(custom || []);
      if (!selectedPreset) {
        if (custom && custom.length > 0) {
          selectPreset(custom[0]);
        } else if (tpls && tpls.length > 0) {
          selectPreset(tpls[0]);
        }
      }
    } catch (err) {
      setErrorMsg('Failed to load strategy presets.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectPreset = (preset) => {
    setSelectedPreset(preset);
    setIsCreatingNew(false);
    setEditName(preset.name);
    setEditDescription(preset.description || '');
    setEditTimeframe(preset.timeframe || '1d');
    setEditIndicators(preset.indicators || []);
    setErrorMsg('');
  };

  const handleStartCreateNew = () => {
    setIsCreatingNew(true);
    setSelectedPreset(null);
    setEditName('My Custom Strategy');
    setEditDescription('Custom technical trading strategy.');
    setEditTimeframe('1d');
    setEditIndicators([
      { id: 'ema20', name: 'EMA 20' },
      { id: 'rsi', name: 'RSI (14)' }
    ]);
  };

  const toggleIndicatorInPreset = (ind) => {
    const exists = editIndicators.some((i) => (typeof i === 'string' ? i : i.id) === ind.id);
    if (exists) {
      setEditIndicators(editIndicators.filter((i) => (typeof i === 'string' ? i : i.id) !== ind.id));
    } else {
      setEditIndicators([...editIndicators, { id: ind.id, name: ind.name }]);
    }
  };

  const handleSave = async () => {
    if (!editName.trim()) {
      setErrorMsg('Strategy name is required.');
      return;
    }
    setErrorMsg('');
    try {
      if (isCreatingNew || selectedPreset?.id?.startsWith('tpl_')) {
        // Create new
        const created = await createStrategyPreset({
          name: editName.trim(),
          description: editDescription.trim(),
          timeframe: editTimeframe,
          indicators: editIndicators,
          is_default: false,
          is_shared: false
        });
        await loadData();
        selectPreset(created);
      } else {
        // Update existing
        const updated = await updateStrategyPreset(selectedPreset.id, {
          name: editName.trim(),
          description: editDescription.trim(),
          timeframe: editTimeframe,
          indicators: editIndicators
        });
        await loadData();
        selectPreset(updated);
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      setErrorMsg(err.message || 'Error saving strategy.');
    }
  };

  const handleDelete = async () => {
    if (!selectedPreset || selectedPreset.id.startsWith('tpl_')) return;
    if (!window.confirm(`Are you sure you want to delete "${selectedPreset.name}"?`)) return;
    try {
      await deleteStrategyPreset(selectedPreset.id);
      setSelectedPreset(null);
      await loadData();
    } catch (err) {
      setErrorMsg(err.message || 'Error deleting preset.');
    }
  };

  const handleApplyToChart = () => {
    // Map preset indicators into activeIndicators map
    const activeMap = {};
    editIndicators.forEach((ind) => {
      const key = typeof ind === 'string' ? ind : ind.id;
      activeMap[key] = true;
    });

    if (onApplyToChart) {
      onApplyToChart(activeMap, editTimeframe);
    }
  };

  const isTemplate = selectedPreset?.id?.startsWith('tpl_');

  return (
    <div className="strategy-presets-container" style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100%',
      minHeight: '100vh',
      backgroundColor: '#0c0c0e',
      color: '#ffffff',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    }}>
      {/* Top Header Bar */}
      <header style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px 24px',
        borderBottom: '1px solid #27272a',
        backgroundColor: '#121214'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {onBack && (
            <button
              onClick={onBack}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#18181b',
                border: '1px solid #27272a',
                color: '#ffffff',
                padding: '6px 12px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '13px'
              }}
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sliders size={20} color="#ffffff" />
            <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600, letterSpacing: '-0.01em' }}>
              Strategy Presets & Execution Blueprints
            </h1>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            onClick={handleStartCreateNew}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#18181b',
              border: '1px solid #3f3f46',
              color: '#ffffff',
              padding: '8px 14px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 500
            }}
          >
            <Plus size={16} /> New Preset
          </button>
          <button
            onClick={handleApplyToChart}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: '#ffffff',
              border: '1px solid #ffffff',
              color: '#000000',
              padding: '8px 16px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 600
            }}
          >
            <Play size={16} /> Apply to Chart
          </button>
        </div>
      </header>

      {/* Main Workspace Layout */}
      <div style={{ display: 'flex', flex: 1, minHeight: 'calc(100vh - 65px)' }}>
        {/* Left Sidebar: List of Presets */}
        <aside style={{
          width: '320px',
          borderRight: '1px solid #27272a',
          backgroundColor: '#101012',
          display: 'flex',
          flexDirection: 'column',
          padding: '16px'
        }}>
          {/* Search Box */}
          <div style={{
            position: 'relative',
            marginBottom: '16px'
          }}>
            <Search size={14} color="#71717a" style={{ position: 'absolute', left: '10px', top: '10px' }} />
            <input
              type="text"
              placeholder="Filter strategies..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                backgroundColor: '#18181b',
                border: '1px solid #27272a',
                borderRadius: '6px',
                padding: '8px 12px 8px 32px',
                color: '#ffffff',
                fontSize: '12px',
                outline: 'none'
              }}
            />
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            {/* Custom Presets Section */}
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#71717a', marginBottom: '8px', fontWeight: 600 }}>
                My Strategies ({userPresets.length})
              </div>
              {userPresets.length === 0 ? (
                <div style={{ fontSize: '12px', color: '#52525b', padding: '8px 0' }}>
                  No custom presets yet. Create one or duplicate a template.
                </div>
              ) : (
                userPresets
                  .filter((p) => !searchFilter || p.name.toLowerCase().includes(searchFilter.toLowerCase()))
                  .map((p) => {
                    const isSelected = selectedPreset?.id === p.id && !isCreatingNew;
                    return (
                      <div
                        key={p.id}
                        onClick={() => selectPreset(p)}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '6px',
                          backgroundColor: isSelected ? '#27272a' : '#18181b',
                          border: isSelected ? '1px solid #52525b' : '1px solid transparent',
                          marginBottom: '6px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 500, color: '#ffffff' }}>{p.name}</div>
                          <div style={{ fontSize: '11px', color: '#a1a1aa' }}>
                            {p.timeframe?.toUpperCase()} · {p.indicators?.length || 0} indicators
                          </div>
                        </div>
                        <Bookmark size={14} color={isSelected ? '#ffffff' : '#71717a'} />
                      </div>
                    );
                  })
              )}
            </div>

            {/* Built-in Templates Section */}
            <div>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#71717a', marginBottom: '8px', fontWeight: 600 }}>
                Institutional Templates ({templates.length})
              </div>
              {templates
                .filter((p) => !searchFilter || p.name.toLowerCase().includes(searchFilter.toLowerCase()))
                .map((p) => {
                  const isSelected = selectedPreset?.id === p.id && !isCreatingNew;
                  return (
                    <div
                      key={p.id}
                      onClick={() => selectPreset(p)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '6px',
                        backgroundColor: isSelected ? '#27272a' : '#141416',
                        border: isSelected ? '1px solid #52525b' : '1px solid #1c1c1f',
                        marginBottom: '6px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: 500, color: '#e4e4e7' }}>{p.name}</div>
                        <div style={{ fontSize: '11px', color: '#71717a' }}>
                          {p.timeframe?.toUpperCase()} · {p.indicators?.length || 0} indicators
                        </div>
                      </div>
                      <Sparkles size={14} color="#71717a" />
                    </div>
                  );
                })}
            </div>
          </div>
        </aside>

        {/* Right Editor & Blueprint Panel */}
        <main style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
          {errorMsg && (
            <div style={{
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid #ef4444',
              color: '#ef4444',
              padding: '10px 14px',
              borderRadius: '6px',
              fontSize: '13px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <AlertCircle size={16} /> {errorMsg}
            </div>
          )}

          {saveSuccess && (
            <div style={{
              backgroundColor: 'rgba(34, 197, 94, 0.1)',
              border: '1px solid #22c55e',
              color: '#22c55e',
              padding: '10px 14px',
              borderRadius: '6px',
              fontSize: '13px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <Check size={16} /> Strategy preset saved successfully.
            </div>
          )}

          {/* Strategy Details Box */}
          <div style={{
            backgroundColor: '#18181b',
            border: '1px solid #27272a',
            borderRadius: '8px',
            padding: '24px',
            marginBottom: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
              <div style={{ flex: 1, marginRight: '24px' }}>
                <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>
                  Strategy Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="e.g. Trend Follower & Breakout"
                  style={{
                    width: '100%',
                    backgroundColor: '#101012',
                    border: '1px solid #27272a',
                    borderRadius: '6px',
                    padding: '10px 14px',
                    color: '#ffffff',
                    fontSize: '15px',
                    fontWeight: 600,
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ width: '160px' }}>
                <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>
                  Default Timeframe
                </label>
                <select
                  value={editTimeframe}
                  onChange={(e) => setEditTimeframe(e.target.value)}
                  style={{
                    width: '100%',
                    backgroundColor: '#101012',
                    border: '1px solid #27272a',
                    borderRadius: '6px',
                    padding: '10px 14px',
                    color: '#ffffff',
                    fontSize: '13px',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="1m">1 Minute</option>
                  <option value="5m">5 Minutes</option>
                  <option value="15m">15 Minutes</option>
                  <option value="1h">1 Hour</option>
                  <option value="1d">Daily (1D)</option>
                  <option value="1wk">Weekly (1W)</option>
                </select>
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '11px', textTransform: 'uppercase', color: '#71717a', fontWeight: 600, marginBottom: '6px' }}>
                Rules & Description
              </label>
              <textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Describe execution rules, stop loss parameters, or trade rationale..."
                rows={3}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  backgroundColor: '#101012',
                  border: '1px solid #27272a',
                  borderRadius: '6px',
                  padding: '10px 14px',
                  color: '#d4d4d8',
                  fontSize: '13px',
                  outline: 'none',
                  resize: 'vertical'
                }}
              />
            </div>

            {isTemplate && (
              <div style={{ fontSize: '12px', color: '#a1a1aa', backgroundColor: '#101012', padding: '10px 14px', borderRadius: '6px', border: '1px solid #27272a' }}>
                💡 This is a built-in institutional template. Saving changes will automatically create your own editable copy.
              </div>
            )}
          </div>

          {/* Indicators Selection Grid */}
          <div style={{
            backgroundColor: '#18181b',
            border: '1px solid #27272a',
            borderRadius: '8px',
            padding: '24px',
            marginBottom: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Active Indicators ({editIndicators.length})</h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#71717a' }}>
                  Click any indicator to add or remove it from this strategy preset.
                </p>
              </div>
              <div style={{ fontSize: '12px', color: '#a1a1aa' }}>
                {editIndicators.map((i) => (typeof i === 'string' ? i : i.name || i.id)).join(', ') || 'None selected'}
              </div>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
              gap: '10px'
            }}>
              {AVAILABLE_INDICATORS_CATALOG.map((ind) => {
                const isSelected = editIndicators.some((i) => (typeof i === 'string' ? i : i.id) === ind.id);
                return (
                  <div
                    key={ind.id}
                    onClick={() => toggleIndicatorInPreset(ind)}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      backgroundColor: isSelected ? '#27272a' : '#101012',
                      border: isSelected ? '1px solid #ffffff' : '1px solid #27272a',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: isSelected ? '#ffffff' : '#d4d4d8' }}>
                        {ind.name}
                      </span>
                      {isSelected && <Check size={14} color="#ffffff" />}
                    </div>
                    <span style={{ fontSize: '11px', color: '#71717a' }}>{ind.desc}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Buttons Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              {!isTemplate && !isCreatingNew && selectedPreset && (
                <button
                  onClick={handleDelete}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid #ef4444',
                    color: '#ef4444',
                    padding: '8px 14px',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '13px'
                  }}
                >
                  <Trash2 size={16} /> Delete Strategy
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: '12px' }}>
              <button
                onClick={handleSave}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #ffffff',
                  color: '#000000',
                  padding: '10px 20px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600
                }}
              >
                <Bookmark size={16} /> {isTemplate || isCreatingNew ? 'Save as Custom Strategy' : 'Save Changes'}
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
