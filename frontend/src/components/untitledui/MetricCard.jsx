import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { IosGlassIcon } from '../ui_layouts/IosGlassIcon';

/**
 * MetricCard & TrendBadge components from Untitled UI & UI-Layouts Liquid Glass
 * Fintech stat tiles with Apple iOS-style frosted glassmorphism, specular top highlight,
 * typographic hierarchy, and status badge pills.
 */
export function TrendBadge({
  value,
  isPositive = true,
  size = 'md',
  className = '',
}) {
  const isSmall = size === 'sm';

  return (
    <span
      className={`untitledui-trend-badge ${isPositive ? 'positive' : 'negative'} ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: isSmall ? '2px 6px' : '4px 10px',
        borderRadius: '9999px',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: isSmall ? '0.72rem' : '0.8rem',
        fontWeight: 700,
        backgroundColor: isPositive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
        color: isPositive ? '#059669' : '#dc2626',
        border: `1px solid ${isPositive ? 'rgba(52, 211, 153, 0.4)' : 'rgba(248, 113, 113, 0.4)'}`,
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        boxShadow: `0 2px 8px ${isPositive ? 'rgba(5, 150, 105, 0.1)' : 'rgba(220, 38, 38, 0.1)'}`,
        lineHeight: 1.2,
      }}
    >
      {isPositive ? <ArrowUpRight size={isSmall ? 13 : 15} strokeWidth={2.5} /> : <ArrowDownRight size={isSmall ? 13 : 15} strokeWidth={2.5} />}
      <span>{value}</span>
    </span>
  );
}

export function MetricCard({
  label,
  value,
  hint,
  badge,
  icon: Icon,
  iconVariant = 'blue',
  className = '',
}) {
  return (
    <div
      className={`glass-metric-card-elevated ${className}`}
      style={{
        position: 'relative',
        background: 'rgba(255, 255, 255, 0.82)',
        backdropFilter: 'blur(16px) saturate(180%)',
        WebkitBackdropFilter: 'blur(16px) saturate(180%)',
        border: '1px solid rgba(226, 232, 240, 0.85)',
        borderRadius: '14px',
        padding: '0.95rem 1.15rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxShadow: '0 4px 16px -2px rgba(15, 23, 42, 0.05), inset 0 1px 1px rgba(255, 255, 255, 0.8)',
        transition: 'all 0.2s ease',
        overflow: 'hidden',
      }}
    >
      {/* Specular Highlight */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '40%',
          background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.5) 0%, rgba(255, 255, 255, 0) 100%)',
          pointerEvents: 'none',
          borderRadius: 'inherit',
          zIndex: 1,
        }}
      />

      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {label}
        </span>
        {Icon && <IosGlassIcon icon={Icon} variant={iconVariant} size={28} />}
      </div>

      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.5rem', marginTop: '2px' }}>
        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
          {value || '—'}
        </span>
        {badge}
      </div>

      {hint && (
        <span style={{ position: 'relative', zIndex: 2, fontSize: '0.7rem', color: '#94a3b8', marginTop: '4px' }}>
          {hint}
        </span>
      )}
    </div>
  );
}
