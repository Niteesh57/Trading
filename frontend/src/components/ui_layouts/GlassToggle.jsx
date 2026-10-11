import React from 'react';
import { motion } from 'framer-motion';

/**
 * GlassToggle — a minimal frosted-glass on/off switch.
 *
 * Monochrome by default: a soft grey recessed track when off, a soft graphite
 * track when on, with a top-lit frosted disc thumb. A `tone` can tint the on
 * state when a colour is genuinely meaningful (gain/loss).
 */
const SIZES = {
  sm: { w: 38, h: 22, pad: 2.5, disc: 17 },
  md: { w: 46, h: 26, pad: 3, disc: 20 },
  lg: { w: 56, h: 32, pad: 4, disc: 24 },
};

const TRACK_TONES = {
  ink: 'linear-gradient(180deg, #5b6675 0%, #414b59 100%)',
  green: 'linear-gradient(180deg, #34a37e 0%, #1f7a5c 100%)',
  red: 'linear-gradient(180deg, #d4636b 0%, #b23a44 100%)',
  blue: 'linear-gradient(180deg, #6b8cba 0%, #456a9c 100%)',
};

export function GlassToggle({
  checked = false,
  onChange,
  disabled = false,
  size = 'md',
  tone = 'ink',
  label,
  labelPosition = 'right',
  icons = null,
  ariaLabel,
  className = '',
  style = {},
}) {
  const s = SIZES[size] || SIZES.md;
  const travel = s.w - s.disc - s.pad * 2;

  const track = (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label || 'Toggle'}
      disabled={disabled}
      className={`gtoggle-track ${checked ? 'is-on' : ''}`}
      style={{
        position: 'relative',
        width: `${s.w}px`,
        height: `${s.h}px`,
        minWidth: `${s.w}px`,
        padding: `${s.pad}px`,
        borderRadius: '9999px',
        border: 'var(--g-control-rim)',
        background: checked ? TRACK_TONES[tone] || TRACK_TONES.ink : 'var(--g-control-track)',
        boxShadow: checked
          ? 'inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 0 1px 3px rgba(0, 0, 0, 0.18)'
          : 'inset 0 1px 3px rgba(15, 23, 42, 0.07), inset 0 0 0 1px rgba(255, 255, 255, 0.55)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'background 0.32s var(--g-ease), box-shadow 0.32s var(--g-ease)',
        WebkitTapHighlightColor: 'transparent',
        flexShrink: 0,
        ...style,
      }}
      onClick={() => !disabled && onChange && onChange(!checked)}
    >
      <motion.span
        className="gtoggle-disc"
        animate={{ x: checked ? travel : 0 }}
        transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.6 }}
        style={{
          position: 'absolute',
          top: `${s.pad}px`,
          left: `${s.pad}px`,
          width: `${s.disc}px`,
          height: `${s.disc}px`,
          borderRadius: '50%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--g-control-thumb)',
          backdropFilter: 'var(--g-blur-icon)',
          WebkitBackdropFilter: 'var(--g-blur-icon)',
          boxShadow:
            '0 1px 3px rgba(15, 23, 42, 0.20), 0 0 0 0.5px rgba(15, 23, 42, 0.05), inset 0 1px 1.5px rgba(255, 255, 255, 1)',
        }}
      >
        {icons && (
          <span
            aria-hidden="true"
            style={{
              display: 'flex',
              color: checked ? '#3b4553' : '#94a3b8',
              transition: 'color 0.25s ease',
            }}
          >
            {checked ? icons.on : icons.off}
          </span>
        )}
      </motion.span>
    </button>
  );

  if (!label) return track;

  return (
    <label
      className={`gtoggle-root ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.55rem',
        flexDirection: labelPosition === 'left' ? 'row-reverse' : 'row',
        cursor: disabled ? 'not-allowed' : 'pointer',
        userSelect: 'none',
      }}
    >
      {track}
      <span className="gtoggle-label">{label}</span>
    </label>
  );
}

export default GlassToggle;
