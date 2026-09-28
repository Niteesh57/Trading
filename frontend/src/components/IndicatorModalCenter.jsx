import React, { useState, useMemo, useEffect } from 'react';
import {
  X,
  Search,
  Sliders,
  CheckCircle2,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Switch,
  Chip,
  Button,
  IconButton,
  Tooltip
} from '@mui/material';
import { INDICATORS_REGISTRY, INDICATOR_CATEGORIES } from '../data/indicatorsRegistry';
import { calculateIndicator } from '../utils/indicatorsEngine';
import { GlossyGlassButton } from './ui_layouts/GlossyGlassButton';

export default function IndicatorModalCenter({
  isOpen = false,
  onClose,
  activeIndicators = {},
  onToggleIndicator,
  onResetIndicators,
  onApplyPreset,
  candles = [],
  symbol = 'NVDA',
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Count active indicators
  const activeCount = useMemo(() => {
    return Object.values(activeIndicators).filter(Boolean).length;
  }, [activeIndicators]);

  // Filter indicators
  const filteredIndicators = useMemo(() => {
    return INDICATORS_REGISTRY.filter((ind) => {
      if (selectedCategory !== 'All' && ind.category !== selectedCategory) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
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
    <Dialog
      open={isOpen}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      slotProps={{
        backdrop: {
          sx: {
            backdropFilter: 'blur(16px) saturate(180%)',
            backgroundColor: 'rgba(15, 23, 42, 0.30)',
          },
        },
      }}
      PaperProps={{
        sx: {
          borderRadius: '24px',
          background: 'rgba(255, 255, 255, 0.97)',
          backdropFilter: 'blur(32px) saturate(200%)',
          WebkitBackdropFilter: 'blur(32px) saturate(200%)',
          border: '1px solid rgba(226, 232, 240, 0.60)',
          boxShadow: '0 40px 80px -20px rgba(15, 23, 42, 0.15), 0 16px 32px -8px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255,255,255,1)',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
    >
      {/* Dialog Header — specular bevel at top (Image 3 style) */}
      <DialogTitle
        sx={{
          m: 0,
          p: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid rgba(226,232,240,0.55)',
          background: 'linear-gradient(180deg, rgba(255,255,255,0.60) 0%, rgba(255,255,255,0) 100%)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: '13px',
              background: 'rgba(219,234,254,0.80)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(147,197,253,0.55)',
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.90)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Sliders size={20} color="#2563eb" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                Indicators &amp; Overlays
              </span>
              <Chip
                label={`${activeCount} Active`}
                size="small"
                color="primary"
                sx={{ height: 22, fontSize: '0.68rem', fontWeight: 700 }}
              />
              <Chip
                label={symbol}
                size="small"
                variant="outlined"
                sx={{
                  height: 22,
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  borderColor: 'rgba(226,232,240,0.75)',
                  background: 'rgba(241,245,249,0.70)',
                }}
              />
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px', fontWeight: 400 }}>
              56 Standard TradingView technical indicators with real-time math analysis
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {activeCount > 0 && (
            <GlossyGlassButton
              size="sm"
              variant="neutral"
              icon={RotateCcw}
              onClick={onResetIndicators}
            >
              Reset All
            </GlossyGlassButton>
          )}
          <IconButton onClick={onClose} size="small" sx={{ color: '#94a3b8' }}>
            <X size={20} />
          </IconButton>
        </div>
      </DialogTitle>

      {/* Quick Strategy Presets Strip — frosted glass tray */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          padding: '0.85rem 1.5rem',
          background: 'rgba(248,250,252,0.75)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderBottom: '1px solid rgba(226,232,240,0.55)',
          overflowX: 'auto',
          scrollbarWidth: 'none',
        }}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.76rem',
            fontWeight: 700,
            color: '#475569',
            whiteSpace: 'nowrap',
            marginRight: '0.2rem',
          }}
        >
          <Sparkles size={14} color="#2563eb" />
          Quick Presets:
        </span>
        <Chip
          label="Classic Trend (SMA 20/50, RSI)"
          clickable
          onClick={() => onApplyPreset('classic')}
          sx={{
            height: 30,
            fontSize: '0.76rem',
            fontWeight: 600,
            backgroundColor: 'var(--g-surface-card)',
            backdropFilter: 'var(--g-blur-1)',
            WebkitBackdropFilter: 'var(--g-blur-1)',
            border: 'var(--g-rim)',
            borderRadius: 'var(--g-r-pill)',
            px: 0.5,
            transition: 'all 0.15s ease',
            '&:hover': {
              backgroundColor: 'var(--g-surface-float)',
              borderColor: 'rgba(147, 197, 253, 0.55)',
              boxShadow: 'var(--g-shadow-card)',
            },
          }}
        />
        <Chip
          label="Volatility (Bollinger, ATR)"
          clickable
          onClick={() => onApplyPreset('volatility')}
          sx={{
            height: 30,
            fontSize: '0.76rem',
            fontWeight: 600,
            backgroundColor: 'var(--g-surface-card)',
            backdropFilter: 'var(--g-blur-1)',
            WebkitBackdropFilter: 'var(--g-blur-1)',
            border: 'var(--g-rim)',
            borderRadius: 'var(--g-r-pill)',
            px: 0.5,
            transition: 'all 0.15s ease',
            '&:hover': {
              backgroundColor: 'var(--g-surface-float)',
              borderColor: 'rgba(147, 197, 253, 0.55)',
              boxShadow: 'var(--g-shadow-card)',
            },
          }}
        />
        <Chip
          label="Momentum (MACD, RSI, CCI)"
          clickable
          onClick={() => onApplyPreset('momentum')}
          sx={{
            height: 30,
            fontSize: '0.76rem',
            fontWeight: 600,
            backgroundColor: 'var(--g-surface-card)',
            backdropFilter: 'var(--g-blur-1)',
            WebkitBackdropFilter: 'var(--g-blur-1)',
            border: 'var(--g-rim)',
            borderRadius: 'var(--g-r-pill)',
            px: 0.5,
            transition: 'all 0.15s ease',
            '&:hover': {
              backgroundColor: 'var(--g-surface-float)',
              borderColor: 'rgba(147, 197, 253, 0.55)',
              boxShadow: 'var(--g-shadow-card)',
            },
          }}
        />
      </div>

      {/* Search & Category Filter Toolbar — frosted glass panel */}
      <div style={{ padding: '0.85rem 1.5rem', borderBottom: '1px solid rgba(226,232,240,0.55)', display: 'flex', flexDirection: 'column', gap: '0.6rem', background: 'rgba(255,255,255,0.60)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(241,245,249,0.75)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', border: '1px solid rgba(226,232,240,0.70)', borderRadius: '12px', padding: '0.5rem 0.85rem', boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.85)' }}>
          <Search size={15} color="#94a3b8" />
          <input
            type="text"
            autoFocus
            placeholder="Search 56 indicators (e.g. RSI, MACD, Bollinger, ATR, EMA)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '0.85rem', fontFamily: 'inherit', color: '#0f172a' }}
          />
          {searchQuery && (
            <IconButton size="small" onClick={() => setSearchQuery('')} sx={{ p: 0.2 }}>
              <X size={13} />
            </IconButton>
          )}
        </div>

        {/* Category Chips */}
        <div style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', paddingBottom: '2px' }}>
          {INDICATOR_CATEGORIES.map((cat) => {
            const count = cat === 'All'
              ? INDICATORS_REGISTRY.length
              : INDICATORS_REGISTRY.filter((i) => i.category === cat).length;
            const isSelected = selectedCategory === cat;
            return (
              <Chip
                key={cat}
                label={`${cat} (${count})`}
                clickable
                size="small"
                onClick={() => setSelectedCategory(cat)}
                color={isSelected ? "primary" : "default"}
                variant={isSelected ? "filled" : "outlined"}
                sx={{
                  fontWeight: 600,
                  fontSize: '0.72rem',
                  borderColor: isSelected ? 'transparent' : '#e2e8f0',
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Dialog Content: Indicator Items Grid */}
      <DialogContent sx={{ p: '1rem 1.5rem', flex: 1, overflowY: 'auto' }}>
        {filteredIndicators.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#94a3b8' }}>
            <Sliders size={32} style={{ margin: '0 auto 0.5rem auto', opacity: 0.5 }} />
            <p style={{ margin: 0, fontSize: '0.9rem' }}>No indicators match "{searchQuery}"</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
            {filteredIndicators.map((ind) => {
              const isActive = !!activeIndicators[ind.id];
              const calc = calculateIndicator(ind.id, candles);

              return (
                <div
                  key={ind.id}
                  onClick={() => onToggleIndicator(ind.id)}
                  style={{
                    position: 'relative',
                    border: isActive
                      ? '1px solid rgba(59,130,246,0.50)'
                      : '1px solid rgba(226,232,240,0.70)',
                    background: isActive
                      ? 'rgba(239,246,255,0.88)'
                      : 'rgba(255,255,255,0.82)',
                    backdropFilter: 'blur(14px)',
                    WebkitBackdropFilter: 'blur(14px)',
                    borderRadius: '14px',
                    padding: '0.85rem',
                    cursor: 'pointer',
                    transition: 'all 0.22s cubic-bezier(0.16,1,0.3,1)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxShadow: isActive
                      ? '0 4px 16px -2px rgba(37,99,235,0.12), inset 0 1px 0 rgba(255,255,255,0.95)'
                      : '0 2px 8px -1px rgba(15,23,42,0.04), inset 0 1px 0 rgba(255,255,255,0.85)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                      <div
                        style={{
                          width: '4px',
                          height: '32px',
                          borderRadius: '2px',
                          backgroundColor: ind.color || '#2563eb',
                          marginTop: '2px',
                          flexShrink: 0,
                        }}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                            {ind.name}
                          </span>
                          <Chip
                            label={ind.shortName}
                            size="small"
                            sx={{ height: 18, fontSize: '0.65rem', fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", backgroundColor: '#f1f5f9' }}
                          />
                        </div>
                        <div style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '0.65rem', color: '#94a3b8', marginTop: '2px' }}>
                          {ind.tvCode}
                        </div>
                      </div>
                    </div>

                    {/* MUI Switch Component */}
                    <Switch
                      checked={isActive}
                      onChange={() => onToggleIndicator(ind.id)}
                      size="small"
                      color="primary"
                      onClick={(e) => e.stopPropagation()}
                    />
                  </div>

                  {/* Live Calculation Signal Preview */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', margin: '0.5rem 0 0.35rem 0', backgroundColor: '#f8fafc', padding: '0.25rem 0.5rem', borderRadius: '4px', border: '1px solid #f1f5f9' }}>
                    <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#64748b' }}>Live Signal:</span>
                    <span
                      style={{
                        fontFamily: "'JetBrains Mono', monospace",
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        color: calc.signal === 'bullish' ? '#15803d' : calc.signal === 'bearish' ? '#b91c1c' : '#0f172a',
                      }}
                    >
                      {calc.value}
                    </span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        color: calc.signal === 'bullish' ? '#15803d' : calc.signal === 'bearish' ? '#b91c1c' : '#64748b',
                      }}
                    >
                      {calc.status}
                    </span>
                  </div>

                  {/* Description */}
                  <p style={{ fontSize: '0.72rem', color: '#64748b', lineHeight: 1.4, margin: 0 }}>
                    {ind.description}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </DialogContent>

      {/* Modal Footer — glass tray with GlossyGlassButton */}
      <DialogActions sx={{ p: '1rem 1.5rem', borderTop: '1px solid rgba(226,232,240,0.55)', background: 'rgba(248,250,252,0.80)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#475569' }}>
          <CheckCircle2 size={16} color="#2563eb" />
          <span>
            <strong>{activeCount}</strong> of 56 indicators active on <strong>{symbol}</strong>
          </span>
        </div>

        <GlossyGlassButton
          variant="blue"
          size="md"
          onClick={onClose}
        >
          Apply &amp; Close
        </GlossyGlassButton>
      </DialogActions>
    </Dialog>
  );
}
