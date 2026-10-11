import React, { useState } from 'react';

/**
 * AvatarLogo component from Untitled UI (https://www.untitledui.com/react/docs/introduction)
 * Featured Icon / Company Logo Squircle with graceful fallback monogram.
 */
function getTickerGradient(symbol = '') {
  const gradients = [
    'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
    'linear-gradient(135deg, #10b981 0%, #047857 100%)',
    'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
    'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
    'linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)',
  ];
  let hash = 0;
  for (let i = 0; i < symbol.length; i++) {
    hash = symbol.charCodeAt(i) + ((hash << 5) - hash);
  }
  return gradients[Math.abs(hash) % gradients.length];
}

export function AvatarLogo({
  src,
  alt = '',
  symbol = '',
  size = 48,
  borderRadius = 10,
  className = '',
}) {
  const [hasError, setHasError] = useState(false);
  const rawLabel = (symbol || alt || 'US').trim().replace(/[^A-Za-z0-9]/g, '');
  const label = rawLabel.slice(0, 4).toUpperCase();
  const fontSize = label.length <= 2 
    ? Math.round(size * 0.38) 
    : label.length === 3 
      ? Math.round(size * 0.31) 
      : Math.round(size * 0.25);

  React.useEffect(() => {
    setHasError(false);
  }, [src]);

  return (
    <div
      className={`untitledui-avatar-squircle ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: `${borderRadius}px`,
        border: '1px solid #e2e8f0',
        backgroundColor: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)',
        flexShrink: 0,
      }}
    >
      {src && !hasError ? (
        <img
          src={src}
          alt={alt}
          onError={() => setHasError(true)}
          style={{
            width: `${Math.round(size * 0.75)}px`,
            height: `${Math.round(size * 0.75)}px`,
            objectFit: 'contain',
          }}
          loading="lazy"
        />
      ) : (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: getTickerGradient(symbol),
            color: '#ffffff',
            fontFamily: "'JetBrains Mono', -apple-system, BlinkMacSystemFont, monospace",
            fontWeight: 800,
            fontSize: `${fontSize}px`,
            letterSpacing: '0.03em',
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
}
