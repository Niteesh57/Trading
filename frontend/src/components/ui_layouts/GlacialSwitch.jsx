import React, { useId } from 'react';
import { motion } from 'framer-motion';

/**
 * GlacialSwitch — Tactile Sliding Glass Toggle Switch
 * Inspired by UI-Layouts Liquid Glass & Image 1 (iPhone-style Weather Toggle).
 *
 * Modes:
 *  - 'pill'  : Oblong pill with sliding glass disc thumb (Image 1 style)
 *  - 'segment': Rectangular segmented control (toolbar/timeframe style)
 *
 * Each option can have: { value, label, icon: LucideIconComponent }
 */
export function GlacialSwitch({
  options = [],
  value,
  onChange,
  mode = 'pill',       // 'pill' | 'segment'
  size = 'md',         // 'xs' | 'sm' | 'md' | 'lg'
  accentColor = 'blue',// 'blue' | 'green' | 'purple' | 'amber' | 'neutral'
  className = '',
  style = {},
  iconOnly = false,    // true = icons only (Image 1 style)
}) {
  const layoutId = useId();

  const sizeMap = {
    xs: { height: 26, padding: 2, gap: 1, fontSize: '0.68rem', iconSz: 12 },
    sm: { height: 30, padding: 3, gap: 2, fontSize: '0.72rem', iconSz: 13 },
    md: { height: 34, padding: 3, gap: 3, fontSize: '0.78rem', iconSz: 14 },
    lg: { height: 40, padding: 4, gap: 4, fontSize: '0.84rem', iconSz: 16 },
  };
  const s = sizeMap[size] || sizeMap.md;
  const thumbHeight = s.height - s.padding * 2;

  const accentMap = {
    blue:    { glow: 'rgba(59, 130, 246, 0.18)',  activeText: '#1d4ed8' },
    green:   { glow: 'rgba(16, 185, 129, 0.18)', activeText: '#059669' },
    purple:  { glow: 'rgba(139, 92, 246, 0.18)', activeText: '#7c3aed' },
    amber:   { glow: 'rgba(245, 158, 11, 0.18)', activeText: '#b45309' },
    neutral: { glow: 'rgba(71, 85, 105, 0.12)',  activeText: '#1e293b' },
  };
  const accent = accentMap[accentColor] || accentMap.blue;

  const isPill = mode === 'pill';

  const trackStyle = isPill
    ? {
        display: 'inline-flex',
        alignItems: 'center',
        gap: `${s.gap}px`,
        height: `${s.height}px`,
        padding: `${s.padding}px`,
        borderRadius: '9999px',
        background: 'var(--g-control-track)',
        backdropFilter: 'var(--g-blur-1)',
        WebkitBackdropFilter: 'var(--g-blur-1)',
        border: 'var(--g-control-rim)',
        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.04), inset 0 0 0 1px rgba(255,255,255,0.6)',
        position: 'relative',
      }
    : {
        display: 'inline-flex',
        alignItems: 'center',
        height: `${s.height}px`,
        padding: `${s.padding}px`,
        gap: `${s.gap}px`,
        borderRadius: '10px',
        background: 'var(--g-control-track)',
        backdropFilter: 'var(--g-blur-1)',
        WebkitBackdropFilter: 'var(--g-blur-1)',
        border: 'var(--g-control-rim)',
        boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.04)',
        position: 'relative',
      };

  return (
    <div
      className={`glacial-switch-root ${mode} ${className}`}
      style={{ ...trackStyle, ...style }}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        const Icon = opt.icon;
        const minW = iconOnly ? thumbHeight : undefined;

        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange && onChange(opt.value)}
            style={{
              position: 'relative',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
              height: `${thumbHeight}px`,
              minWidth: minW ? `${minW}px` : undefined,
              padding: iconOnly ? '0' : `0 ${Math.round(thumbHeight * 0.45)}px`,
              borderRadius: isPill ? '9999px' : '7px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              outline: 'none',
              fontSize: s.fontSize,
              fontWeight: isActive ? 600 : 500,
              color: isActive ? accent.activeText : '#64748b',
              transition: 'color 0.2s ease',
              zIndex: 1,
              WebkitTapHighlightColor: 'transparent',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            {/* Animated sliding glass thumb — rendered only for active option */}
            {isActive && (
              <motion.div
                layoutId={`glacial-thumb-${layoutId}`}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.6 }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 'inherit',
                  background: 'var(--g-control-thumb)',
                  backdropFilter: 'var(--g-blur-icon)',
                  WebkitBackdropFilter: 'var(--g-blur-icon)',
                  boxShadow: `0 2px 8px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04), inset 0 1px 1.5px rgba(255,255,255,1), inset 0 -1px 1px rgba(0,0,0,0.02), 0 0 0 0.5px rgba(0,0,0,0.04)`,
                  zIndex: -1,
                }}
              />
            )}

            {Icon && (
              <Icon
                size={s.iconSz}
                strokeWidth={isActive ? 2.4 : 1.9}
                style={{ flexShrink: 0 }}
              />
            )}
            {!iconOnly && opt.label && (
              <span style={{ lineHeight: 1 }}>{opt.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default GlacialSwitch;
