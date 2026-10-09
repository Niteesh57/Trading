import React, { useState, useRef, useEffect } from 'react';
import {
  BarChart2,
  TrendingUp,
  Activity,
  Layers,
  ChevronDown,
  Check
} from 'lucide-react';

export const CANDLE_STYLES = [
  { id: 'candles', label: 'Candles', icon: BarChart2, description: 'Traditional solid bodies with wicks' },
  { id: 'hollow', label: 'Hollow Candles', icon: BarChart2, description: 'Highlights intraday trend vs prior close' },
  { id: 'heikin_ashi', label: 'Heikin-Ashi', icon: Activity, description: 'Smoothed trend averaging' },
  { id: 'bars', label: 'OHLC Bars', icon: Layers, description: 'Classic American tick bars' },
  { id: 'line', label: 'Line', icon: TrendingUp, description: 'Clean closing price spline' },
  { id: 'area', label: 'Area', icon: Layers, description: 'Gradient elevation under price' },
  { id: 'baseline', label: 'Baseline', icon: Activity, description: 'Two-tone relative to base level' },
];

export function CandleStyleSelector({
  value = 'candles',
  onChange,
  size = 'sm',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const selected = CANDLE_STYLES.find((s) => s.id === value) || CANDLE_STYLES[0];
  const IconComp = selected.icon;

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        display: 'inline-block',
        zIndex: isOpen ? 60 : 'auto',
      }}
    >
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={`Chart Style: ${selected.label}`}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          height: size === 'sm' ? '30px' : '36px',
          padding: '0 10px',
          background: 'rgba(255, 255, 255, 0.82)',
          backdropFilter: 'blur(10px)',
          border: '1px solid rgba(226, 232, 240, 0.85)',
          borderRadius: '8px',
          color: '#1e293b',
          fontSize: '0.8rem',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          transition: 'all 0.18s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = '#93c5fd';
          e.currentTarget.style.boxShadow = '0 2px 8px rgba(37, 99, 235, 0.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = 'rgba(226, 232, 240, 0.85)';
          e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.04)';
        }}
      >
        <IconComp size={14} color="#2563eb" strokeWidth={2.2} />
        <span>{selected.label}</span>
        <ChevronDown size={12} color="#64748b" style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>

      {/* Glass Popover Menu */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            width: '210px',
            backgroundColor: 'rgba(255, 255, 255, 0.98)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(226, 232, 240, 0.95)',
            borderRadius: '10px',
            padding: '4px',
            boxShadow: '0 16px 36px -6px rgba(15, 23, 42, 0.22), 0 10px 14px -6px rgba(15, 23, 42, 0.12)',
            zIndex: 1000,
            animation: 'fadeInMenu 0.15s ease-out',
          }}
        >
          {CANDLE_STYLES.map((style) => {
            const ItemIcon = style.icon;
            const isCurrent = style.id === value;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => {
                  if (onChange) onChange(style.id);
                  setIsOpen(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  background: isCurrent ? 'rgba(37, 99, 235, 0.08)' : 'transparent',
                  color: isCurrent ? '#1d4ed8' : '#334155',
                  fontSize: '0.78rem',
                  fontWeight: isCurrent ? 700 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!isCurrent) e.currentTarget.style.backgroundColor = 'rgba(241, 245, 249, 0.7)';
                }}
                onMouseLeave={(e) => {
                  if (!isCurrent) e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ItemIcon size={14} color={isCurrent ? '#2563eb' : '#64748b'} strokeWidth={2} />
                  <span>{style.label}</span>
                </div>
                {isCurrent && <Check size={13} color="#2563eb" strokeWidth={2.5} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
