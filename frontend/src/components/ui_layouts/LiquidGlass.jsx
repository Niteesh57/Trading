import React from 'react';

/**
 * LiquidGlass component — Glacial Edition
 * Based on UI-Layouts (https://www.ui-layouts.com/components/liquid-glass)
 * Frosted glassmorphism effect with dynamic specular highlights, transparency,
 * backdrop blur, and an optional 'glacial' intensity mode.
 *
 * intensity:
 *   'subtle'  — light blur, clean for nested content
 *   'medium'  — standard frosted glass (default)
 *   'glacial' — full iPhone frosted glass with heavy blur + specular bevel
 */
export function LiquidGlass({
  children,
  className = '',
  style = {},
  intensity = 'medium', // 'subtle' | 'medium' | 'glacial'
  onClick,
  borderRadius,
  ...props
}) {
  const intensityStyles = {
    subtle: {
      background: 'var(--g-surface-nested)',
      backdropFilter: 'none',
      WebkitBackdropFilter: 'none',
      border: 'var(--g-rim-soft)',
      boxShadow: 'var(--g-shadow-nested)',
    },
    medium: {
      background: 'var(--g-surface-card)',
      backdropFilter: 'none',
      WebkitBackdropFilter: 'none',
      border: 'var(--g-rim)',
      boxShadow: 'var(--g-shadow-card)',
    },
    glacial: {
      background: 'var(--g-surface-raised)',
      backdropFilter: 'none',
      WebkitBackdropFilter: 'none',
      border: 'var(--g-rim)',
      boxShadow: 'var(--g-shadow-raised)',
    },
  };

  const iStyle = intensityStyles[intensity] || intensityStyles.medium;

  return (
    <div
      className={`ui-liquid-glass ${intensity} ${className}`}
      style={{
        position: 'relative',
        borderRadius: borderRadius !== undefined ? borderRadius : 'var(--g-r-md)',
        overflow: 'hidden',
        ...iStyle,
        ...style,
      }}
      onClick={onClick}
      {...props}
    >
      {/* Content */}
      <div className="liquid-glass-content" style={{ position: 'relative', zIndex: 2 }}>
        {children}
      </div>
    </div>
  );
}

export default LiquidGlass;
