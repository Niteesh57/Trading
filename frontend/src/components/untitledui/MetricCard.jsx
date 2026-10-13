import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { IosGlassIcon } from '../ui_layouts/IosGlassIcon';
import { GlassSkeleton } from '../ui_layouts/GlassSkeleton';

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
        backgroundColor: isPositive ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
        color: isPositive ? '#22c55e' : '#ef4444',
        border: `1px solid ${isPositive ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
        boxShadow: 'none',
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
  loading = false,
  className = '',
}) {
  return (
    <div
      className={`glass-metric-card-elevated ${className}`}
      style={{
        position: 'relative',
        background: 'var(--g-surface-card)',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
        border: '1px solid #222227',
        borderRadius: 'var(--g-r-md)',
        padding: '1.05rem 1.25rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxShadow: 'var(--g-shadow-card)',
        transition: 'all 0.15s ease',
        overflow: 'hidden',
      }}
    >
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary, #cbd5e1)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {label}
        </span>
        {Icon && <IosGlassIcon icon={Icon} variant={iconVariant} size={28} />}
      </div>

      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.5rem', marginTop: '2px' }}>
        {loading ? (
          <GlassSkeleton width="70px" height="22px" borderRadius="4px" />
        ) : (
          <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '1.15rem', fontWeight: 800, color: '#ffffff' }}>
            {value || '—'}
          </span>
        )}
        {badge}
      </div>

      {hint && (
        <span style={{ position: 'relative', zIndex: 2, fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted, #94a3b8)', marginTop: '4px' }}>
          {hint}
        </span>
      )}
    </div>
  );
}
