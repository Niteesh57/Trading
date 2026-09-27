import React, { useState } from 'react';

/**
 * ButtonCreativeTop component from UI-Layouts (https://www.ui-layouts.com/components/buttons)
 * Creative roll-up hover effect where text rolls up and reveals a vibrant colored action pill.
 */
export function ButtonCreativeTop({
  text = 'Button',
  hoverText,
  icon: Icon,
  variant = 'green', // 'green' | 'blue' | 'purple' | 'amber' | 'dark'
  onClick,
  active = false,
  className = '',
  style = {},
  size = 'md', // 'sm' | 'md' | 'lg'
}) {
  const [isHovered, setIsHovered] = useState(false);

  const displayHoverText = hoverText || text;

  const variantStyles = {
    green: {
      bg: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
      color: '#ffffff',
      shadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
    },
    blue: {
      bg: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
      color: '#ffffff',
      shadow: '0 4px 14px rgba(37, 99, 235, 0.35)',
    },
    purple: {
      bg: 'linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)',
      color: '#ffffff',
      shadow: '0 4px 14px rgba(168, 85, 247, 0.35)',
    },
    amber: {
      bg: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
      color: '#ffffff',
      shadow: '0 4px 14px rgba(245, 158, 11, 0.35)',
    },
    dark: {
      bg: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
      color: '#ffffff',
      shadow: '0 4px 14px rgba(15, 23, 42, 0.3)',
    },
  };

  const currentVariant = variantStyles[variant] || variantStyles.green;

  const sizeStyles = {
    sm: { padding: '4px 12px', fontSize: '0.74rem', height: '30px' },
    md: { padding: '6px 16px', fontSize: '0.8rem', height: '36px' },
    lg: { padding: '8px 20px', fontSize: '0.88rem', height: '42px' },
  };

  const currentSize = sizeStyles[size] || sizeStyles.md;

  return (
    <button
      type="button"
      className={`ui-creative-btn-top ${active ? 'active' : ''} ${className}`}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        overflow: 'hidden',
        borderRadius: '9999px',
        border: '1px solid rgba(226, 232, 240, 0.95)',
        background: active ? currentVariant.bg : 'rgba(255, 255, 255, 0.9)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        color: active ? '#ffffff' : '#1e293b',
        fontWeight: 600,
        boxShadow: active ? currentVariant.shadow : '0 1px 3px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        outline: 'none',
        ...currentSize,
        ...style,
      }}
    >
      {/* 1. Default State Text (slides up on hover) */}
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          transform: isHovered && !active ? 'translateY(-24px)' : 'translateY(0)',
          opacity: isHovered && !active ? 0 : 1,
          transition: 'all 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {Icon && <Icon size={14} />}
        <span>{text}</span>
      </span>

      {/* 2. Hover Reveal Layer (slides up from bottom on hover) */}
      {!active && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            background: currentVariant.bg,
            color: currentVariant.color,
            borderRadius: '9999px',
            transform: isHovered ? 'translateY(0)' : 'translateY(24px)',
            opacity: isHovered ? 1 : 0,
            transition: 'all 0.28s cubic-bezier(0.16, 1, 0.3, 1)',
            boxShadow: currentVariant.shadow,
            zIndex: 10,
          }}
        >
          {Icon && <Icon size={14} />}
          <span>{displayHoverText}</span>
        </div>
      )}
    </button>
  );
}

export default ButtonCreativeTop;
