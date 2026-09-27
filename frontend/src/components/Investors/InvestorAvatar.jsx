import React, { useState, useEffect, useMemo } from 'react';

/**
 * InvestorAvatar component with resilient fallback.
 * Displays photo if available and loads successfully.
 * If photo fails (or is missing), displays the company ticker symbol (e.g. "DJT", "TSLA", "NVDA")
 * or 2-letter name initials (e.g. "NP", "WB", "EM") in a styled badge.
 */
export default function InvestorAvatar({
  photoUrl,
  name = '',
  companySymbol = '',
  size = 40,
  borderRadius = 10,
  fontSize = null,
  style = {},
}) {
  const [hasError, setHasError] = useState(false);

  // Reset error if URL changes
  useEffect(() => {
    setHasError(false);
  }, [photoUrl]);

  // Compute initials or ticker symbol
  const { label, isSymbol } = useMemo(() => {
    if (companySymbol && companySymbol.trim()) {
      return { label: companySymbol.trim().toUpperCase().slice(0, 4), isSymbol: true };
    }
    if (!name || !name.trim()) {
      return { label: 'P', isSymbol: false };
    }
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return {
        label: (parts[0][0] + parts[parts.length - 1][0]).toUpperCase(),
        isSymbol: false,
      };
    }
    return {
      label: name.trim().slice(0, 2).toUpperCase(),
      isSymbol: false,
    };
  }, [name, companySymbol]);

  // Calculate proportional font size if not explicitly provided
  const computedFontSize = fontSize || (isSymbol ? `${Math.round(size * 0.32)}px` : `${Math.round(size * 0.38)}px`);

  const containerRadius = typeof borderRadius === 'number' ? `${borderRadius}px` : borderRadius;

  // Fallback badge if no photo or if image load failed
  if (!photoUrl || hasError) {
    return (
      <div
        className="investor-avatar-fallback"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          minWidth: `${size}px`,
          borderRadius: containerRadius,
          background: isSymbol
            ? 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)'
            : 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 800,
          fontFamily: isSymbol ? 'var(--font-mono, monospace)' : 'inherit',
          fontSize: computedFontSize,
          letterSpacing: isSymbol ? '0.04em' : '0.02em',
          border: isSymbol ? '1.5px solid rgba(59, 130, 246, 0.4)' : '1.5px solid rgba(255, 255, 255, 0.3)',
          boxShadow: isSymbol ? '0 2px 8px rgba(30, 41, 59, 0.3)' : '0 2px 8px rgba(29, 78, 216, 0.25)',
          flexShrink: 0,
          userSelect: 'none',
          ...style,
        }}
        title={`${name}${companySymbol ? ` (${companySymbol})` : ''}`}
      >
        {label}
      </div>
    );
  }

  // Render photo with no-referrer policy so Wikimedia / external CDNs do not 403-block requests
  return (
    <div
      className="investor-avatar-container"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        borderRadius: containerRadius,
        overflow: 'hidden',
        flexShrink: 0,
        background: '#f1f5f9',
        border: '1.5px solid rgba(255, 255, 255, 0.85)',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...style,
      }}
    >
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setHasError(true)}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />
    </div>
  );
}
