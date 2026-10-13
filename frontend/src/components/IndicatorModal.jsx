import React, { useState, useMemo } from 'react';
import {
  X,
  Sliders,
  CheckCircle2,
  TrendingUp,
  Activity,
  Layers,
  BookOpen,
  Palette,
  Info,
  RotateCcw,
  Plus,
  Trash2
} from 'lucide-react';
import { calculateIndicator } from '../utils/indicatorsEngine';

export default function IndicatorModal({
  indicator,
  candles = [],
  symbol = 'NVDA',
  isActive = false,
  onToggle,
  onClose,
}) {
  const [activeTab, setActiveTab] = useState('inputs'); // 'inputs', 'style', 'about'
  const [params, setParams] = useState(indicator?.defaultParams || {});
  const [selectedColor, setSelectedColor] = useState(indicator?.color || '#2563eb');
  const [lineStyle, setLineStyle] = useState('solid'); // 'solid', 'dashed'

  // Calculate live values with current parameters
  const calculation = useMemo(() => {
    if (!indicator?.id) return null;
    return calculateIndicator(indicator.id, candles, params);
  }, [indicator?.id, candles, params]);

  if (!indicator) return null;

  const handleParamChange = (key, value) => {
    setParams((prev) => ({
      ...prev,
      [key]: Number(value) || value,
    }));
  };

  const handleResetParams = () => {
    setParams(indicator.defaultParams || {});
  };

  const getSignalBadgeClass = (signal) => {
    if (signal === 'bullish') return 'badge-pill positive';
    if (signal === 'bearish') return 'badge-pill negative';
    return 'badge-pill';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="indicator-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: `${selectedColor}15`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: selectedColor,
              }}
            >
              <Activity size={20} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                  {indicator.name}
                </h2>
                <span className="indicator-short-pill">{indicator.shortName}</span>
              </div>
              <div className="indicator-tvcode-tag" style={{ marginTop: '2px' }}>
                {indicator.tvCode}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="modal-close-btn"
            title="Close popup"
          >
            <X size={18} />
          </button>
        </div>

        {/* Live Indicator Reading Banner */}
        <div className="modal-reading-banner">
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Live Calculated Reading ({symbol})
              </div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1.1, marginTop: '2px' }}>
                {calculation.value}
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  backgroundColor: calculation.signal === 'bullish' ? '#dcfce7' : calculation.signal === 'bearish' ? '#fee2e2' : '#f1f5f9',
                  color: calculation.signal === 'bullish' ? '#15803d' : calculation.signal === 'bearish' ? '#b91c1c' : '#475569',
                  border: `1px solid ${calculation.signal === 'bullish' ? '#86efac' : calculation.signal === 'bearish' ? '#fca5a5' : '#cbd5e1'}`,
                }}
              >
                {calculation.status}
              </span>
            </div>
          </div>

          {calculation.detail && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.5rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.4rem' }}>
              💡 {calculation.detail}
            </div>
          )}
        </div>

        {/* Tabs Strip */}
        <div className="modal-tabs-strip">
          <button
            className={`modal-tab-btn ${activeTab === 'inputs' ? 'active' : ''}`}
            onClick={() => setActiveTab('inputs')}
          >
            <Sliders size={14} />
            <span>Inputs & Parameters</span>
          </button>

          <button
            className={`modal-tab-btn ${activeTab === 'style' ? 'active' : ''}`}
            onClick={() => setActiveTab('style')}
          >
            <Palette size={14} />
            <span>Style & Appearance</span>
          </button>

          <button
            className={`modal-tab-btn ${activeTab === 'about' ? 'active' : ''}`}
            onClick={() => setActiveTab('about')}
          >
            <BookOpen size={14} />
            <span>About & Formula</span>
          </button>
        </div>

        {/* Tab 1: Inputs & Parameters */}
        {activeTab === 'inputs' && (
          <div className="modal-tab-content">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {Object.keys(indicator.defaultParams || {}).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  This indicator uses standard zero-parameter price/volume formulations.
                </div>
              ) : (
                Object.entries(params).map(([key, val]) => (
                  <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid var(--border-subtle)' }}>
                    <div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)', textTransform: 'capitalize' }}>
                        {key.replace(/([A-Z])/g, ' $1')}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        Default: {indicator.defaultParams[key]}
                      </div>
                    </div>

                    <input
                      type="number"
                      step={typeof val === 'number' && val % 1 !== 0 ? '0.1' : '1'}
                      className="modal-number-input"
                      value={val}
                      onChange={(e) => handleParamChange(key, e.target.value)}
                    />
                  </div>
                ))
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem 0' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Source Price
                </span>
                <select className="watchlist-select" style={{ width: 'auto' }} defaultValue="close">
                  <option value="close">Close</option>
                  <option value="hl2">(High + Low) / 2</option>
                  <option value="hlc3">(High + Low + Close) / 3</option>
                  <option value="open">Open</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Style & Appearance */}
        {activeTab === 'style' && (
          <div className="modal-tab-content">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>
                  Plot Color
                </label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {['#2563eb', '#10b981', '#8b5cf6', '#f59e0b', '#ef4444', '#06b6d4', '#475569'].map((c) => (
                    <button
                      key={c}
                      onClick={() => setSelectedColor(c)}
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        backgroundColor: c,
                        border: selectedColor === c ? '3px solid #0f172a' : '2px solid #ffffff',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                        cursor: 'pointer',
                      }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '0.5rem' }}>
                  Line Style
                </label>
                <div className="timeframe-button-group" style={{ width: 'fit-content' }}>
                  <button
                    className={`timeframe-btn ${lineStyle === 'solid' ? 'active' : ''}`}
                    onClick={() => setLineStyle('solid')}
                  >
                    Solid Line
                  </button>
                  <button
                    className={`timeframe-btn ${lineStyle === 'dashed' ? 'active' : ''}`}
                    onClick={() => setLineStyle('dashed')}
                  >
                    Dashed Line
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 0', borderTop: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Display Placement
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {indicator.type === 'overlay' ? 'Directly on Candlestick Price Scale' : 'Synchronized Sub-Panel Below Chart'}
                  </div>
                </div>
                <span className="badge-pill badge-tier" style={{ textTransform: 'capitalize' }}>
                  {indicator.type}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: About & Formula */}
        {activeTab === 'about' && (
          <div className="modal-tab-content">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
                  Overview & Purpose
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {indicator.description}
                </p>
              </div>

              <div style={{ background: 'var(--bg-well)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border)' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>
                  PineScript / TradingView Native Code
                </div>
                <code style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600 }}>
                  {indicator.tvCode}
                </code>
              </div>

              <div>
                <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
                  How Professional Traders Interpret It
                </h4>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {indicator.category === 'Trend' && 'Used to define market direction, filter counter-trend noise, and identify entry pullbacks.'}
                  {indicator.category === 'Bands & Channels' && 'Monitors volatility expansion and contraction. Price touching outer boundaries often signals overextended conditions.'}
                  {indicator.category === 'Momentum' && 'Measures velocity of price shifts to detect divergence prior to major trend reversals.'}
                  {indicator.category === 'Volatility' && 'Essential for setting dynamic risk-reward stops and adapting position sizes to market swings.'}
                  {indicator.category === 'Volume & Flow' && 'Tracks institutional accumulation vs distribution to ensure moves have genuine volume support.'}
                  {indicator.category === 'Cycles & Custom' && 'Identifies cyclical turning zones, price detachment, and multi-timeframe boundaries.'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="modal-footer">
          <button
            onClick={handleResetParams}
            className="modal-secondary-btn"
            title="Reset parameters to factory defaults"
          >
            <RotateCcw size={14} />
            <span>Reset Inputs</span>
          </button>

          <button
            onClick={() => onToggle(indicator.id)}
            className={`modal-primary-btn ${isActive ? 'active-btn' : ''}`}
          >
            {isActive ? (
              <>
                <CheckCircle2 size={16} />
                <span>Active on Chart (Click to Remove)</span>
              </>
            ) : (
              <>
                <Plus size={16} />
                <span>Apply to Chart</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
