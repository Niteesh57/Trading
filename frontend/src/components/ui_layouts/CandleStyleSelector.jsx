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
          background: '#141418',
          border: '1px solid #27272a',
          borderRadius: '8px',
          color: '#ffffff',
          fontSize: '0.8rem',
          fontWeight: 600,
          cursor: 'pointer',
          boxShadow: 'none',
          transition: 'border-color 0.12s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.borderColor = '#3f3f46';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.borderColor = '#27272a';
        }}
      >
        <IconComp size={14} color="#ffffff" strokeWidth={2.2} />
        <span>{selected.label}</span>
        <ChevronDown size={12} color="#a1a1aa" style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            width: '210px',
            backgroundColor: '#141418',
            border: '1px solid #28282e',
            borderRadius: '10px',
            padding: '4px',
            boxShadow: '0 16px 36px -6px rgba(0, 0, 0, 0.8)',
            zIndex: 1000,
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
                  border: isCurrent ? '1px solid #3b82f6' : '1px solid transparent',
                  background: isCurrent ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                  color: isCurrent ? '#ffffff' : '#e4e4e7',
                  fontSize: '0.78rem',
                  fontWeight: isCurrent ? 700 : 500,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background 0.15s, border-color 0.15s',
                }}
                onMouseEnter={(e) => {
                  if (!isCurrent) e.currentTarget.style.backgroundColor = '#1f1f26';
                }}
                onMouseLeave={(e) => {
                  if (!isCurrent) e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ItemIcon size={14} color={isCurrent ? '#60a5fa' : '#a1a1aa'} strokeWidth={2} />
                  <span>{style.label}</span>
                </div>
                {isCurrent && <Check size={13} color="#60a5fa" strokeWidth={2.5} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
