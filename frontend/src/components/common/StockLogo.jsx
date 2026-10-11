import React, { useState } from 'react';

const GRADIENTS = [
  'linear-gradient(135deg, #2563eb, #1d4ed8)', // Royal Blue
  'linear-gradient(135deg, #7c3aed, #5b21b6)', // Purple
  'linear-gradient(135deg, #059669, #047857)', // Emerald
  'linear-gradient(135deg, #d97706, #92400e)', // Amber
  'linear-gradient(135deg, #db2777, #9d174d)', // Rose/Pink
  'linear-gradient(135deg, #0891b2, #0e7490)', // Cyan
  'linear-gradient(135deg, #4f46e5, #3730a3)', // Indigo
  'linear-gradient(135deg, #ea580c, #9a3412)', // Orange
];

function getSymbolGradient(sym) {
  let hash = 0;
  for (let i = 0; i < (sym || '').length; i++) {
    hash = sym.charCodeAt(i) + ((hash << 5) - hash);
  }
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length];
}

export default function StockLogo({ symbol = '', name = '', logoUrl = null, size = 38 }) {
  const [hasError, setHasError] = useState(false);

  React.useEffect(() => {
    setHasError(false);
  }, [logoUrl]);

  // If no logoUrl or image load fails, display clean typography naming badge
  if (!logoUrl || hasError) {
    const rawLabel = (symbol || name || 'US').trim();
    // Use up to 4 chars for ticker symbol (e.g. "BSP", "NVDA", "AAPL")
    const label = rawLabel.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase();
    const fontSize = label.length <= 2 
      ? Math.round(size * 0.38) 
      : label.length === 3 
        ? Math.round(size * 0.31) 
        : Math.round(size * 0.25);

    return (
      <div
        className="stock-naming-badge"
        style={{
          width: size,
          height: size,
          minWidth: size,
          background: getSymbolGradient(symbol),
          borderRadius: Math.round(size * 0.22),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 2px 6px rgba(0, 0, 0, 0.12)',
          border: '1px solid rgba(255, 255, 255, 0.2)',
          userSelect: 'none',
          flexShrink: 0,
        }}
        title={name ? `${symbol} — ${name}` : symbol}
      >
        <span
          className="stock-naming-text"
          style={{
            color: '#ffffff',
            fontWeight: 800,
            letterSpacing: '0.04em',
            fontSize: `${fontSize}px`,
            fontFamily: "'JetBrains Mono', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, monospace",
            lineHeight: 1,
          }}
        >
          {label}
        </span>
      </div>
    );
  }

  return (
    <div
      className="stock-logo-frame"
      style={{
        width: size,
        height: size,
        minWidth: size,
        borderRadius: Math.round(size * 0.22),
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
        flexShrink: 0,
      }}
    >
      <img
        src={logoUrl}
        alt={symbol}
        className="stock-logo-img"
        onError={() => setHasError(true)}
        loading="lazy"
        style={{
          width: `${Math.round(size * 0.75)}px`,
          height: `${Math.round(size * 0.75)}px`,
          objectFit: 'contain',
        }}
      />
    </div>
  );
}
