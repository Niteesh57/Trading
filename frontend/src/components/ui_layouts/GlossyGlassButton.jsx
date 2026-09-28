import React, { useState } from 'react';

/**
 * GlossyGlassButton — Frosted Convex Glossy Pill Button
 * Inspired by Image 2 (soft mint "Send" button with convex glass reflection).
 * Replaces plain action buttons across TradingChart, Sidebar, UniverseGrid.
 *
 * Variants: 'green' | 'blue' | 'purple' | 'amber' | 'neutral' | 'dark'
 * Sizes: 'xs' | 'sm' | 'md' | 'lg'
 */
export function GlossyGlassButton({
  children,
  icon: Icon,
  iconRight: IconRight,
  variant = 'blue',
  size = 'md',
  onClick,
  active = false,
  disabled = false,
  className = '',
  style = {},
  title,
  type = 'button',
  pill = true,
}) {
  const [isPressed, setIsPressed] = useState(false);

  const variantMap = {
    green: {
      bg: 'rgba(200, 232, 210, 0.78)',
      bgHover: 'rgba(184, 226, 197, 0.90)',
      bgActive: 'rgba(167, 219, 183, 0.95)',
      border: 'rgba(134, 198, 155, 0.65)',
      text: '#166534',
      glow: 'rgba(16, 185, 129, 0.14)',
      specular: 'rgba(255, 255, 255, 0.70)',
    },
    blue: {
      bg: 'rgba(219, 234, 254, 0.78)',
      bgHover: 'rgba(199, 219, 254, 0.90)',
      bgActive: 'rgba(191, 219, 254, 0.95)',
      border: 'rgba(147, 197, 253, 0.65)',
      text: '#1d4ed8',
      glow: 'rgba(59, 130, 246, 0.14)',
      specular: 'rgba(255, 255, 255, 0.72)',
    },
    purple: {
      bg: 'rgba(237, 233, 254, 0.78)',
      bgHover: 'rgba(221, 214, 254, 0.90)',
      bgActive: 'rgba(209, 200, 254, 0.95)',
      border: 'rgba(196, 181, 253, 0.65)',
      text: '#6d28d9',
      glow: 'rgba(139, 92, 246, 0.14)',
      specular: 'rgba(255, 255, 255, 0.68)',
    },
    amber: {
      bg: 'rgba(254, 243, 199, 0.78)',
      bgHover: 'rgba(253, 230, 138, 0.88)',
      bgActive: 'rgba(252, 211, 77, 0.92)',
      border: 'rgba(251, 191, 36, 0.65)',
      text: '#92400e',
      glow: 'rgba(245, 158, 11, 0.14)',
      specular: 'rgba(255, 255, 255, 0.72)',
    },
    neutral: {
      bg: 'rgba(248, 250, 252, 0.85)',
      bgHover: 'rgba(241, 245, 249, 0.92)',
      bgActive: 'rgba(226, 232, 240, 0.95)',
      border: 'rgba(203, 213, 225, 0.70)',
      text: '#334155',
      glow: 'rgba(71, 85, 105, 0.08)',
      specular: 'rgba(255, 255, 255, 0.80)',
    },
    dark: {
      bg: 'rgba(15, 23, 42, 0.88)',
      bgHover: 'rgba(30, 41, 59, 0.92)',
      bgActive: 'rgba(15, 23, 42, 0.96)',
      border: 'rgba(255, 255, 255, 0.14)',
      text: '#f1f5f9',
      glow: 'rgba(0, 0, 0, 0.25)',
      specular: 'rgba(255, 255, 255, 0.12)',
    },
  };

  const sizeMap = {
    xs: { height: '24px', padding: '0 9px', fontSize: '0.68rem', gap: '4px', iconSz: 11, radius: pill ? '9999px' : '6px' },
    sm: { height: '28px', padding: '0 11px', fontSize: '0.73rem', gap: '5px', iconSz: 12, radius: pill ? '9999px' : '7px' },
    md: { height: '34px', padding: '0 16px', fontSize: '0.80rem', gap: '6px', iconSz: 14, radius: pill ? '9999px' : '9px' },
    lg: { height: '40px', padding: '0 20px', fontSize: '0.88rem', gap: '7px', iconSz: 16, radius: pill ? '9999px' : '11px' },
  };

  const v = variantMap[variant] || variantMap.blue;
  const sz = sizeMap[size] || sizeMap.md;

  const currentBg = isPressed || active
    ? v.bgActive
    : v.bg;

  return (
    <button
      type={type}
      className={`glossy-glass-btn ${variant} ${size} ${active ? 'active' : ''} ${className}`}
      onClick={!disabled ? onClick : undefined}
      title={title}
      disabled={disabled}
      onMouseDown={() => setIsPressed(true)}
      onMouseUp={() => setIsPressed(false)}
      onMouseLeave={() => setIsPressed(false)}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: sz.gap,
        height: sz.height,
        padding: sz.padding,
        borderRadius: sz.radius,
        border: `1px solid ${v.border}`,
        background: currentBg,
        backdropFilter: 'var(--g-blur-1)',
        WebkitBackdropFilter: 'var(--g-blur-1)',
        color: v.text,
        fontWeight: 600,
        fontSize: sz.fontSize,
        fontFamily: 'inherit',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        overflow: 'hidden',
        outline: 'none',
        boxShadow: `0 2px 10px ${v.glow}, inset 0 1px 0 ${v.specular}, 0 1px 3px rgba(0,0,0,0.04)`,
        transform: isPressed ? 'scale(0.975)' : 'scale(1)',
        transition: 'all 0.18s cubic-bezier(0.34, 1.56, 0.64, 1)',
        whiteSpace: 'nowrap',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        ...style,
      }}
    >
      {/* Top convex gloss reflection (Image 2 characteristic) */}
      <div
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          top: 0,
          left: '10%',
          right: '10%',
          height: '50%',
          background: `linear-gradient(180deg, ${v.specular} 0%, rgba(255,255,255,0.0) 100%)`,
          borderRadius: '9999px 9999px 50% 50% / 60% 60% 40% 40%',
          zIndex: 1,
        }}
      />

      {/* Content */}
      <span
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'inline-flex',
          alignItems: 'center',
          gap: sz.gap,
          lineHeight: 1,
        }}
      >
        {Icon && <Icon size={sz.iconSz} strokeWidth={2.2} />}
        {children}
        {IconRight && <IconRight size={sz.iconSz} strokeWidth={2.2} />}
      </span>
    </button>
  );
}

export default GlossyGlassButton;
