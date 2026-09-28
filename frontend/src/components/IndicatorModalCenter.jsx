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
            backdropFilter: 'blur(8px)',
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
          },
        },
      }}
      PaperProps={{
        sx: {
          borderRadius: '16px',
          boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.25)',
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
    >
      {/* MUI Dialog Header */}
      <DialogTitle
        sx={{
          m: 0,
          p: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '8px',
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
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
                Indicators & Overlays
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
                sx={{ height: 22, fontSize: '0.68rem', fontWeight: 700 }}
              />
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px', fontWeight: 400 }}>
              56 Standard TradingView technical indicators with real-time math analysis
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {activeCount > 0 && (
            <Button
              size="small"
              variant="outlined"
              onClick={onResetIndicators}
              startIcon={<RotateCcw size={13} />}
              sx={{ textTransform: 'none', fontSize: '0.75rem', fontWeight: 600, color: '#64748b', borderColor: '#cbd5e1' }}
            >
              Reset All
            </Button>
          )}
          <IconButton onClick={onClose} size="small" sx={{ color: '#94a3b8' }}>
            <X size={20} />
          </IconButton>
        </div>
      </DialogTitle>

      {/* Quick Strategy Presets Strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          padding: '0.85rem 1.5rem',
          backgroundColor: '#f8fafc',
          borderBottom: '1px solid #e2e8f0',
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
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '9999px',
            px: 0.5,
            transition: 'all 0.15s ease',
            '&:hover': {
              backgroundColor: '#f1f5f9',
              borderColor: '#cbd5e1',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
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
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '9999px',
            px: 0.5,
            transition: 'all 0.15s ease',
            '&:hover': {
              backgroundColor: '#f1f5f9',
              borderColor: '#cbd5e1',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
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
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '9999px',
            px: 0.5,
            transition: 'all 0.15s ease',
            '&:hover': {
              backgroundColor: '#f1f5f9',
              borderColor: '#cbd5e1',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
            },
          }}
        />
      </div>

      {/* Search & Category Filter Toolbar */}
      <div style={{ padding: '0.85rem 1.5rem', borderBottom: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '0.45rem 0.85rem' }}>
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
                    border: isActive ? '1px solid #2563eb' : '1px solid #e2e8f0',
                    backgroundColor: isActive ? '#eff6ff' : '#ffffff',
                    borderRadius: '10px',
                    padding: '0.85rem',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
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

      {/* MUI Dialog Actions Footer */}
      <DialogActions sx={{ p: '1rem 1.5rem', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#475569' }}>
          <CheckCircle2 size={16} color="#2563eb" />
          <span>
            <strong>{activeCount}</strong> of 56 indicators active on <strong>{symbol}</strong>
          </span>
        </div>

        <Button
          variant="contained"
          onClick={onClose}
          sx={{ textTransform: 'none', fontWeight: 700, backgroundColor: '#2563eb', '&:hover': { backgroundColor: '#1d4ed8' } }}
        >
          Apply & Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
