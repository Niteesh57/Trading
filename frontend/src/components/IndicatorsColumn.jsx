import React, { useState, useMemo } from 'react';
import {
  Search,
  Sliders,
  CheckCircle2,
  Layers,
  Sparkles,
  RotateCcw,
  X,
  Info,
  Activity,
  TrendingUp,
  Settings,
  ChevronRight
} from 'lucide-react';
import { INDICATORS_REGISTRY, INDICATOR_CATEGORIES } from '../data/indicatorsRegistry';
import { calculateIndicator } from '../utils/indicatorsEngine';
import IndicatorModal from './IndicatorModal';
import { isIndicatorActive, getActiveCount } from '../hooks/useIndicatorSettings';

export default function IndicatorsColumn({
  activeIndicators = {},
  onToggleIndicator,
  onResetIndicators,
  onApplyPreset,
  stockSignals = {},
  candles = [],
  symbol = 'NVDA',
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [modalIndicator, setModalIndicator] = useState(null);

  // Count active indicators
  const activeCount = useMemo(() => {
    return getActiveCount(activeIndicators);
  }, [activeIndicators]);

  // Filter indicators
  const filteredIndicators = useMemo(() => {
    return INDICATORS_REGISTRY.filter((ind) => {
      if (selectedCategory !== 'All' && ind.category !== selectedCategory) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        ind.name.toLowerCase().includes(q) ||
        ind.shortName.toLowerCase().includes(q) ||
        ind.tvCode.toLowerCase().includes(q) ||
        ind.category.toLowerCase().includes(q) ||
        ind.description.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedCategory]);

  return (
    <div className="indicators-column-container">
      {/* 1. Header with Active Counter & Reset */}
      <div className="indicators-col-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Sliders size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
              Indicators
            </h3>
            <span className="badge-pill badge-tier" style={{ fontWeight: 700 }}>
              {activeCount} Active
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            56 Standard Technical Analysis Indicators
          </div>
        </div>

        {activeCount > 0 && (
          <button
            onClick={onResetIndicators}
            className="indicators-reset-btn"
            title="Reset to default indicators"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* 2. Quick Strategy Presets */}
      <div className="indicators-presets-strip">
        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>Presets:</span>
        <button
          className="preset-pill-btn"
          onClick={() => onApplyPreset('classic')}
        >
          Classic (SMA/RSI)
        </button>
        <button
          className="preset-pill-btn"
          onClick={() => onApplyPreset('volatility')}
        >
          Volatility (BB/ATR)
        </button>
        <button
          className="preset-pill-btn"
          onClick={() => onApplyPreset('momentum')}
        >
          Momentum (MACD/CCI)
        </button>
      </div>

      {/* 3. Search Bar */}
      <div className="indicators-search-box">
        <Search size={14} color="var(--text-muted)" />
        <input
          type="text"
          className="indicators-search-input"
          placeholder="Search indicators (e.g. ATR, EMA, Bollinger, MACD)..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
          >
            <X size={13} />
          </button>
        )}
      </div>

      {/* 4. Category Filter Chips */}
      <div className="indicators-category-chips">
        {INDICATOR_CATEGORIES.map((cat) => {
          const count = cat === 'All'
            ? INDICATORS_REGISTRY.length
            : INDICATORS_REGISTRY.filter((i) => i.category === cat).length;
          return (
            <button
              key={cat}
              className={`category-chip-btn ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* 5. Indicators Scrollable Cards List */}
      <div className="indicators-cards-list">
        {filteredIndicators.length === 0 ? (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            No indicators match "{searchQuery}".
          </div>
        ) : (
          filteredIndicators.map((ind) => {
            const isActive = isIndicatorActive(ind.id, activeIndicators);
            // Compute real-time live value from candle data
            const calc = calculateIndicator(ind.id, candles);

            return (
              <div
                key={ind.id}
                className={`indicator-item-card ${isActive ? 'active' : ''}`}
                onClick={() => setModalIndicator(ind)}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div style={{ flex: 1 }}>
                    {/* Title & Short Name */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      <span className="indicator-title-text">{ind.name}</span>
                      <span className="indicator-short-pill">{ind.shortName}</span>
                    </div>

                    {/* TV Code Pill in JetBrains Mono */}
                    <div className="indicator-tvcode-tag">
                      {ind.tvCode}
                    </div>

                    {/* Live Calculated Reading Badge on Card */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.4rem' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>Reading:</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', fontWeight: 700, color: calc.signal === 'bullish' ? '#15803d' : calc.signal === 'bearish' ? '#b91c1c' : 'var(--text-main)', background: 'var(--bg-well)', padding: '1px 6px', borderRadius: '4px', border: '1px solid var(--border)' }}>
                        {calc.value}
                      </span>
                      <span style={{ fontSize: '0.67rem', color: calc.signal === 'bullish' ? '#15803d' : calc.signal === 'bearish' ? '#b91c1c' : 'var(--text-muted)', fontWeight: 600 }}>
                        {calc.status}
                      </span>
                    </div>

                    {/* Description */}
                    <div className="indicator-desc-text">
                      {ind.description}
                    </div>

                    {/* Meta Badges + Settings Trigger */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <span className="badge-pill" style={{ fontSize: '0.65rem' }}>
                          {ind.category}
                        </span>
                        <span className="badge-pill" style={{ fontSize: '0.65rem', background: ind.type === 'overlay' ? '#eff6ff' : '#f5f3ff', color: ind.type === 'overlay' ? 'var(--primary)' : '#7c3aed' }}>
                          {ind.type === 'overlay' ? 'Overlay' : 'Oscillator'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '0.72rem', color: 'var(--primary)', fontWeight: 600 }}>
                        <Settings size={12} />
                        <span>Settings</span>
                        <ChevronRight size={12} />
                      </div>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <div
                    className={`indicator-switch ${isActive ? 'checked' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleIndicator(ind.id);
                    }}
                    title={isActive ? "Deactivate indicator" : "Activate indicator on chart"}
                  >
                    <div className="indicator-switch-knob" />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Interactive Indicator Settings & Inspector Popup Modal */}
      {modalIndicator && (
        <IndicatorModal
          indicator={modalIndicator}
          candles={candles}
          symbol={symbol}
          isActive={!!activeIndicators[modalIndicator.id]}
          onToggle={(id) => onToggleIndicator(id)}
          onClose={() => setModalIndicator(null)}
        />
      )}
    </div>
  );
}
