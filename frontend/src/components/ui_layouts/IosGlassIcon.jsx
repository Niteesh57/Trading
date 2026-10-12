import React from 'react';

/**
 * Institutional Clean Icon Component
 * Renders a crisp vector icon with an optional flat matte container,
 * completely free of glassy specular arcs, inset glares, or glowing drop-shadows.
 * Integrates cleanly with pure black institutional dashboards.
 */
export function IosGlassIcon({
  icon: Icon,
  variant = 'blue', // 'blue' | 'green' | 'red' | 'purple' | 'amber' | 'cyan' | 'indigo' | 'slate' | 'dark'
  size = 36,
  iconSize,
  className = '',
  style = {},
  flat = false,
}) {
  if (!Icon) return null;

  const actualIconSize = iconSize || Math.round(size * 0.52);

  // Variant color definitions: flat, matte tints with high-contrast icons for dark themes
  const variants = {
    blue: {
      bg: 'rgba(56, 189, 248, 0.08)',
      border: 'rgba(56, 189, 248, 0.22)',
      icon: '#38bdf8',
    },
    green: {
      bg: 'rgba(34, 197, 94, 0.08)',
      border: 'rgba(34, 197, 94, 0.22)',
      icon: '#22c55e',
    },
    red: {
      bg: 'rgba(239, 68, 68, 0.08)',
      border: 'rgba(239, 68, 68, 0.22)',
      icon: '#ef4444',
    },
    purple: {
      bg: 'rgba(192, 132, 252, 0.08)',
      border: 'rgba(192, 132, 252, 0.22)',
      icon: '#c084fc',
    },
    amber: {
      bg: 'rgba(245, 158, 11, 0.08)',
      border: 'rgba(245, 158, 11, 0.22)',
      icon: '#f59e0b',
    },
    cyan: {
      bg: 'rgba(34, 211, 238, 0.08)',
      border: 'rgba(34, 211, 238, 0.22)',
      icon: '#22d3ee',
    },
    indigo: {
      bg: 'rgba(129, 140, 248, 0.08)',
      border: 'rgba(129, 140, 248, 0.22)',
      icon: '#818cf8',
    },
    slate: {
      bg: 'rgba(255, 255, 255, 0.04)',
      border: 'rgba(255, 255, 255, 0.12)',
      icon: '#a1a1aa',
    },
    dark: {
      bg: '#141418',
      border: '#27272a',
      icon: '#ffffff',
    },
  };

  const currentVariant = variants[variant] || variants.blue;
  const borderRadius = Math.max(6, Math.round(size * 0.22));

  return (
    <div
      className={`ios-glass-icon-wrapper ${className}`}
      style={{
        position: 'relative',
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${borderRadius}px`,
        background: flat ? 'transparent' : currentVariant.bg,
        border: flat ? 'none' : `1px solid ${currentVariant.border}`,
        boxShadow: 'none',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        ...style,
      }}
    >
      <div
        className="icon-inner-glyph"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: currentVariant.icon,
        }}
      >
        <Icon size={actualIconSize} strokeWidth={2} />
      </div>
    </div>
  );
}
