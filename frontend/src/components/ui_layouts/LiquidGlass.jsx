import React from 'react';

/**
 * LiquidGlass component from UI-Layouts (https://www.ui-layouts.com/components/liquid-glass)
 * Frosted glassmorphism effect featuring dynamic specular highlights, transparency, and backdrop blur.
 */
export function LiquidGlass({
  children,
  className = '',
  style = {},
  intensity = 'medium', // 'subtle' | 'medium' | 'high'
  onClick,
  ...props
}) {
  return (
    <div
      className={`ui-liquid-glass ${intensity} ${className}`}
      style={style}
      onClick={onClick}
      {...props}
    >
      {/* Specular light highlight */}
      <div className="liquid-glass-specular" />
      <div className="liquid-glass-content">{children}</div>
    </div>
  );
}
