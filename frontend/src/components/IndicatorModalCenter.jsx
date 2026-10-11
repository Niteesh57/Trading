import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  CheckCircle2,
  RotateCcw,
  Star,
} from 'lucide-react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tooltip,
  IconButton,
} from '@mui/material';
import { INDICATORS_REGISTRY } from '../data/indicatorsRegistry';
import { calculateIndicator } from '../utils/indicatorsEngine';
import { GlossyGlassButton } from './ui_layouts/GlossyGlassButton';

// TradingView style category tabs
const TRADINGVIEW_TABS = [
  { id: 'Indicators', label: 'Indicators' },
  { id: 'Strategies', label: 'Strategies' },
  { id: 'Profiles', label: 'Profiles' },
  { id: 'Patterns', label: 'Patterns' },
  { id: 'Options', label: 'Options' },
];

// High-performance TradingView style Indicator List Row:
// Shows: Favorite Star / Active Toggle | Name | Live Signal | ? (help button on hover)
const IndicatorRow = React.memo(function IndicatorRow({
  ind,
  isActive,
  onToggle,
  calc,
}) {
  const [isHovered, setIsHovered] = useState(false);

  // Live signal formatting
  const signalType = calc?.signal || 'neutral';
  const signalColor =
    signalType === 'bullish'
      ? '#15803d'
      : signalType === 'bearish'
      ? '#b91c1c'
      : '#475569';
  const signalBg =
    signalType === 'bullish'
      ? '#f0fdf4'
      : signalType === 'bearish'
      ? '#fef2f2'
      : '#f8fafc';
  const signalBorder =
    signalType === 'bullish'
      ? 'rgba(187, 247, 208, 0.85)'
      : signalType === 'bearish'
      ? 'rgba(254, 202, 202, 0.85)'
      : 'rgba(226, 232, 240, 0.85)';

  return (
    <div
      onClick={() => onToggle(ind.id)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.48rem 0.75rem',
        borderRadius: '6px',
        cursor: 'pointer',
        transition: 'background-color 0.12s ease',
        backgroundColor: isHovered
          ? '#f3f4f6'
          : isActive
          ? 'rgba(239, 246, 255, 0.65)'
          : 'transparent',
      }}
    >
      {/* Left: Star / Active Toggle + Name */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          minWidth: 0,
          flex: 1,
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle(ind.id);
          }}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isActive ? '#f59e0b' : '#9ca3af',
            transition: 'color 0.15s ease, transform 0.15s ease',
          }}
          title={isActive ? 'Active indicator (click to disable)' : 'Click to activate'}
        >
          <Star
            size={16}
            fill={isActive ? '#f59e0b' : 'none'}
            stroke={isActive ? '#f59e0b' : isHovered ? '#6b7280' : '#9ca3af'}
            strokeWidth={1.8}
          />
        </button>

        <span
          style={{
            fontSize: '0.86rem',
            fontWeight: isActive ? 600 : 500,
            color: isActive ? '#1d4ed8' : '#111827',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {ind.name}
        </span>

        {/* Optional BETA/QUANT pill badge matching TradingView screenshot */}
        {(ind.id === 'Valeyre_Optimal_Trend' ||
          ind.id?.includes('Fib') ||
          ind.id?.includes('Trendlines') ||
          ind.id?.includes('Auto')) && (
          <span
            style={{
              fontSize: '0.6rem',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              padding: '1px 5px',
              borderRadius: '3px',
              backgroundColor: '#e5e7eb',
              color: '#4b5563',
              marginLeft: '0.15rem',
              flexShrink: 0,
            }}
          >
            {ind.id === 'Valeyre_Optimal_Trend' ? 'QUANT' : 'BETA'}
          </span>
        )}
      </div>

      {/* Right: Live Signal + ? Help Button (shown on hover) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          flexShrink: 0,
        }}
      >
        {/* Live Signal Badge */}
        {calc && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.18rem 0.45rem',
              borderRadius: '5px',
              backgroundColor: signalBg,
              border: `1px solid ${signalBorder}`,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: '0.72rem',
              fontWeight: 600,
              color: signalColor,
            }}
          >
            <span>{calc.value ?? '—'}</span>
            {calc.status && (
              <span
                style={{
                  fontSize: '0.65rem',
                  opacity: 0.85,
                  fontWeight: 500,
                }}
              >
                {calc.status}
              </span>
            )}
          </div>
        )}

        {/* ? Question Mark Help Icon — appears on row hover */}
        <div
          style={{
            width: 22,
            height: 22,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            opacity: isHovered ? 1 : 0,
            pointerEvents: isHovered ? 'auto' : 'none',
            transition: 'opacity 0.15s ease',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <Tooltip
            title={
              <div style={{ padding: '0.35rem 0.2rem', maxWidth: 280 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    marginBottom: '0.25rem',
                    color: '#ffffff',
                  }}
                >
                  {ind.name}
                  {ind.shortName && (
                    <span
                      style={{
                        opacity: 0.75,
                        fontWeight: 400,
                        marginLeft: '0.35rem',
                        fontSize: '0.75rem',
                      }}
                    >
                      ({ind.shortName})
                    </span>
                  )}
                </div>
                <div
                  style={{
                    fontSize: '0.74rem',
                    color: '#cbd5e1',
                    lineHeight: 1.45,
                    marginBottom: '0.4rem',
                  }}
                >
                  {ind.description}
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.68rem',
                    color: '#94a3b8',
                    borderTop: '1px solid rgba(255,255,255,0.15)',
                    paddingTop: '0.35rem',
                  }}
                >
                  <span>Category: {ind.category}</span>
                  {ind.tvCode && <span>{ind.tvCode}</span>}
                </div>
              </div>
            }
            arrow
            placement="left"
            enterDelay={50}
            leaveDelay={150}
            slotProps={{
              tooltip: {
                sx: {
                  backgroundColor: 'rgba(15, 23, 42, 0.96)',
                  backdropFilter: 'blur(8px)',
                  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.35)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '8px',
                  p: 1.2,
                },
              },
              arrow: {
                sx: {
                  color: 'rgba(15, 23, 42, 0.96)',
                },
              },
            }}
          >
            <button
              type="button"
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                backgroundColor: '#e5e7eb',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                color: '#6b7280',
                fontSize: '0.72rem',
                fontWeight: 700,
                lineHeight: 1,
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#d1d5db';
                e.currentTarget.style.color = '#1f2937';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#e5e7eb';
                e.currentTarget.style.color = '#6b7280';
              }}
            >
              ?
            </button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
});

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
  const [selectedTab, setSelectedTab] = useState('Indicators');

  // Pre-calculate live preview signals ONCE per candle update using bounded 60-candle slice
  const indicatorSignals = useMemo(() => {
    if (!candles || candles.length === 0) return {};
    const sample = candles.length > 60 ? candles.slice(-60) : candles;
    const map = {};
    for (let i = 0; i < INDICATORS_REGISTRY.length; i++) {
      const ind = INDICATORS_REGISTRY[i];
      try {
        map[ind.id] = calculateIndicator(ind.id, sample, { summaryOnly: true });
      } catch {
        map[ind.id] = { value: '—', status: 'Active', signal: 'neutral' };
      }
    }
    return map;
  }, [candles]);

  // Count active indicators
  const activeCount = useMemo(() => {
    return Object.values(activeIndicators).filter(Boolean).length;
  }, [activeIndicators]);

  // Tab category matching logic
  const matchesTab = (ind, tab) => {
    switch (tab) {
      case 'Strategies':
        return (
          ind.category === 'Quantitative & Academic' ||
          ind.id?.toLowerCase().includes('strategy') ||
          ind.type === 'strategy'
        );
      case 'Profiles':
        return (
          ind.category === 'Volume & Flow' ||
          ind.category === 'Breadth' ||
          ind.id?.toLowerCase().includes('volume')
        );
      case 'Patterns':
        return (
          ind.category === 'Bands & Channels' ||
          ind.category === 'Drawing' ||
          ind.id?.toLowerCase().includes('fib') ||
          ind.id?.toLowerCase().includes('pattern')
        );
      case 'Options':
        return (
          ind.category === 'Volatility' ||
          ind.id?.toLowerCase().includes('volatility') ||
          ind.id?.toLowerCase().includes('greeks')
        );
      case 'Indicators':
      default:
        return true; // All technical indicators
    }
  };

  // Filter and sort indicators alphabetically (matching TradingView list order)
  const filteredIndicators = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return INDICATORS_REGISTRY.filter((ind) => {
      // If user typed a search query, search globally across all indicators
      if (q) {
        return (
          ind.name.toLowerCase().includes(q) ||
          ind.shortName.toLowerCase().includes(q) ||
          ind.tvCode.toLowerCase().includes(q) ||
          ind.category.toLowerCase().includes(q) ||
          ind.description.toLowerCase().includes(q)
        );
      }
      // Otherwise filter by active TradingView tab
      return matchesTab(ind, selectedTab);
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [searchQuery, selectedTab]);

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      slotProps={{
        backdrop: {
          sx: {
            backdropFilter: 'blur(8px)',
            backgroundColor: 'rgba(15, 23, 42, 0.40)',
          },
        },
      }}
      PaperProps={{
        sx: {
          borderRadius: '16px',
          background: '#ffffff',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          maxHeight: '84vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        },
      }}
    >
      {/* Dialog Header — TradingView Style Pills */}
      <DialogTitle
        sx={{
          m: 0,
          p: '1.1rem 1.4rem 0.6rem 1.4rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
          borderBottom: '1px solid #f1f5f9',
        }}
      >
        {/* Top row: Title, Active status, Close X */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              style={{
                fontSize: '1.05rem',
                fontWeight: 700,
                color: '#0f172a',
              }}
            >
              Indicators &amp; Strategies
            </span>
            {activeCount > 0 && (
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  backgroundColor: '#eff6ff',
                  color: '#2563eb',
                  padding: '2px 8px',
                  borderRadius: '12px',
                  border: '1px solid #bfdbfe',
                }}
              >
                {activeCount} Active
              </span>
            )}
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 600,
                color: '#64748b',
                backgroundColor: '#f1f5f9',
                padding: '2px 6px',
                borderRadius: '4px',
              }}
            >
              {symbol}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onResetIndicators}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  color: '#64748b',
                  background: 'none',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '3px 8px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#f1f5f9';
                  e.currentTarget.style.color = '#0f172a';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.color = '#64748b';
                }}
              >
                <RotateCcw size={12} />
                Reset
              </button>
            )}
            <IconButton onClick={onClose} size="small" sx={{ color: '#94a3b8' }}>
              <X size={18} />
            </IconButton>
          </div>
        </div>

        {/* Category Pills (TradingView Style: Dark Active Pill, Gray Inactive) */}
        <div
          style={{
            display: 'flex',
            gap: '0.5rem',
            overflowX: 'auto',
            paddingBottom: '2px',
            scrollbarWidth: 'none',
          }}
        >
          {TRADINGVIEW_TABS.map((tab) => {
            const isSelected = selectedTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedTab(tab.id);
                  setSearchQuery('');
                }}
                style={{
                  border: 'none',
                  outline: 'none',
                  padding: '0.4rem 1.05rem',
                  borderRadius: '9999px',
                  fontSize: '0.8rem',
                  fontWeight: isSelected ? 700 : 500,
                  backgroundColor: isSelected ? '#1f2937' : '#f3f4f6',
                  color: isSelected ? '#ffffff' : '#374151',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) e.currentTarget.style.backgroundColor = '#e5e7eb';
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) e.currentTarget.style.backgroundColor = '#f3f4f6';
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Clean Search Input */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '0.45rem 0.75rem',
          }}
        >
          <Search size={15} color="#94a3b8" />
          <input
            type="text"
            placeholder="Search indicators (e.g. RSI, MACD, Volume, Bollinger)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: '0.84rem',
              fontFamily: 'inherit',
              color: '#0f172a',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                border: 'none',
                background: 'none',
                padding: 0,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                color: '#94a3b8',
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Column Header: SCRIPT NAME / LIVE SIGNAL */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.3rem 0.75rem 0.1rem 0.75rem',
            marginTop: '0.2rem',
          }}
        >
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: '#9ca3af',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            SCRIPT NAME
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              color: '#9ca3af',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              marginRight: '2.5rem',
            }}
          >
            LIVE SIGNAL
          </span>
        </div>
      </DialogTitle>

      {/* Dialog Content: Single Column Alphabetical List */}
      <DialogContent sx={{ p: '0.4rem 0.85rem', flex: 1, overflowY: 'auto' }}>
        {filteredIndicators.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '3rem 1rem',
              color: '#94a3b8',
            }}
          >
            <p style={{ margin: 0, fontSize: '0.88rem' }}>
              No indicators match "{searchQuery}"
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {filteredIndicators.map((ind) => (
              <IndicatorRow
                key={ind.id}
                ind={ind}
                isActive={!!activeIndicators[ind.id]}
                onToggle={onToggleIndicator}
                calc={indicatorSignals[ind.id]}
              />
            ))}
          </div>
        )}
      </DialogContent>

      {/* Modal Footer */}
      <DialogActions
        sx={{
          p: '0.85rem 1.4rem',
          borderTop: '1px solid #f1f5f9',
          background: '#f8fafc',
          display: 'flex',
          justifyContent: 'space-between',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            fontSize: '0.78rem',
            color: '#475569',
          }}
        >
          <CheckCircle2 size={15} color="#2563eb" />
          <span>
            <strong>{activeCount}</strong> of 56 indicators active on{' '}
            <strong>{symbol}</strong>
          </span>
        </div>

        <GlossyGlassButton variant="blue" size="sm" onClick={onClose}>
          Apply &amp; Close
        </GlossyGlassButton>
      </DialogActions>
    </Dialog>
  );
}
