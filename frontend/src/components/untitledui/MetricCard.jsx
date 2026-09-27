import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';

/**
 * MetricCard & TrendBadge components from Untitled UI (https://www.untitledui.com/react/docs/introduction)
 * Fintech stat tiles with typographic hierarchy and status badge pills.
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
        gap: '3px',
        padding: isSmall ? '1px 5px' : '2px 8px',
        borderRadius: '9999px',
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: isSmall ? '0.7rem' : '0.78rem',
        fontWeight: 700,
        backgroundColor: isPositive ? '#ecfdf5' : '#fef2f2',
        color: isPositive ? '#047857' : '#b91c1c',
        border: `1px solid ${isPositive ? '#a7f3d0' : '#fecaca'}`,
        lineHeight: 1.2,
      }}
    >
      {isPositive ? <ArrowUpRight size={isSmall ? 13 : 15} /> : <ArrowDownRight size={isSmall ? 13 : 15} />}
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
  className = '',
}) {
  return (
    <div
      className={`untitledui-metric-card ${className}`}
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '0.85rem 1rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.15s ease',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
          {label}
        </span>
        {Icon && <Icon size={16} color="#94a3b8" />}
      </div>

      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.5rem', marginTop: '2px' }}>
        <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>
          {value || '—'}
        </span>
        {badge}
      </div>

      {hint && (
        <span style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: '3px' }}>
          {hint}
        </span>
      )}
    </div>
  );
}
