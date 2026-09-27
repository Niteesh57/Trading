import React from 'react';

/**
 * IosGlassIcon Component
 * Renders an Apple iOS-style frosted glassmorphic squircle icon
 * with specular light arc, tailored vibrant gradient tint, and crisp Lucide SVG icon.
 *
 * Inspired by iOS Control Center / Settings & UI-Layouts Liquid Glass.
 */
export function IosGlassIcon({
  icon: Icon,
  variant = 'blue', // 'blue' | 'green' | 'red' | 'purple' | 'amber' | 'cyan' | 'indigo' | 'slate' | 'dark'
  size = 36,
  iconSize,
  className = '',
  style = {},
}) {
  if (!Icon) return null;

  const actualIconSize = iconSize || Math.round(size * 0.52);

  // Variant color definitions (background tint, border shine, icon color, drop glow)
  const variants = {
    blue: {
      bg: 'linear-gradient(135deg, rgba(59, 130, 246, 0.22) 0%, rgba(37, 99, 235, 0.10) 100%)',
      border: 'rgba(96, 165, 250, 0.45)',
      icon: '#2563eb',
      glow: 'rgba(37, 99, 235, 0.15)',
    },
    green: {
      bg: 'linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(5, 150, 105, 0.10) 100%)',
      border: 'rgba(52, 211, 153, 0.45)',
      icon: '#059669',
      glow: 'rgba(5, 150, 105, 0.15)',
    },
    red: {
      bg: 'linear-gradient(135deg, rgba(239, 68, 68, 0.22) 0%, rgba(220, 38, 38, 0.10) 100%)',
      border: 'rgba(248, 113, 113, 0.45)',
      icon: '#dc2626',
      glow: 'rgba(220, 38, 38, 0.15)',
    },
    purple: {
      bg: 'linear-gradient(135deg, rgba(168, 85, 247, 0.22) 0%, rgba(126, 34, 206, 0.10) 100%)',
      border: 'rgba(192, 132, 252, 0.45)',
      icon: '#9333ea',
      glow: 'rgba(147, 51, 234, 0.18)',
    },
    amber: {
      bg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.22) 0%, rgba(217, 119, 6, 0.10) 100%)',
      border: 'rgba(251, 191, 36, 0.45)',
      icon: '#d97706',
      glow: 'rgba(217, 119, 6, 0.15)',
    },
    cyan: {
      bg: 'linear-gradient(135deg, rgba(6, 182, 212, 0.22) 0%, rgba(8, 145, 178, 0.10) 100%)',
      border: 'rgba(34, 211, 238, 0.45)',
      icon: '#0891b2',
      glow: 'rgba(8, 145, 178, 0.15)',
    },
    indigo: {
      bg: 'linear-gradient(135deg, rgba(99, 102, 241, 0.22) 0%, rgba(67, 56, 202, 0.10) 100%)',
      border: 'rgba(129, 140, 248, 0.45)',
      icon: '#4f46e5',
      glow: 'rgba(79, 70, 229, 0.16)',
    },
    slate: {
      bg: 'linear-gradient(135deg, rgba(148, 163, 184, 0.22) 0%, rgba(71, 85, 105, 0.10) 100%)',
      border: 'rgba(203, 213, 225, 0.65)',
      icon: '#475569',
      glow: 'rgba(100, 116, 139, 0.12)',
    },
    dark: {
      bg: 'linear-gradient(135deg, rgba(30, 41, 59, 0.9) 0%, rgba(15, 23, 42, 0.95) 100%)',
      border: 'rgba(255, 255, 255, 0.2)',
      icon: '#ffffff',
      glow: 'rgba(0, 0, 0, 0.25)',
    },
  };

  const currentVariant = variants[variant] || variants.blue;
  const borderRadius = Math.round(size * 0.28); // Standard iOS squircle ratio

  return (
    <div
      className={`ios-glass-icon-wrapper ${className}`}
      style={{
        position: 'relative',
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${borderRadius}px`,
        background: currentVariant.bg,
        backdropFilter: 'blur(12px) saturate(180%)',
        WebkitBackdropFilter: 'blur(12px) saturate(180%)',
        border: `1px solid ${currentVariant.border}`,
        boxShadow: `0 3px 10px ${currentVariant.glow}, inset 0 1px 1px rgba(255, 255, 255, 0.6)`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
        ...style,
      }}
    >
      {/* iOS Top Specular Arc Highlight */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '48%',
          background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0.05) 100%)',
          borderRadius: `${borderRadius}px ${borderRadius}px 0 0`,
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      {/* SVG Icon */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: currentVariant.icon,
        }}
      >
        <Icon size={actualIconSize} strokeWidth={2.2} />
      </div>
    </div>
  );
}
