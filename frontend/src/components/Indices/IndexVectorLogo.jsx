import React from 'react';

/**
 * High-fidelity, self-contained SVG Vector Badges for Benchmark Indices
 * Guarantees zero 403 Forbidden errors, zero network requests, and pristine rendering across all screen densities.
 */
export default function IndexVectorLogo({ indexId = 'SP500', size = 40, className = '' }) {
  const normId = (indexId || 'SP500').toUpperCase().replace('^', '');

  // S&P 500 Index: Iconic S&P badge with blue & red brand ribbon
  if (normId === 'SP500' || normId === 'GSPC' || normId === 'SPX' || normId === 'SPY') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'block', borderRadius: '10px' }}
      >
        <rect width="48" height="48" rx="10" fill="#0f172a" />
        {/* Upper Blue S&P Accent Band */}
        <path d="M6 12C6 8.68629 8.68629 6 12 6H36C39.3137 6 42 8.68629 42 12V20H6V12Z" fill="#1d4ed8" />
        {/* Lower Red Accent Line */}
        <rect x="6" y="20" width="36" height="3" fill="#ef4444" />
        {/* Dark Slate Base */}
        <path d="M6 23H42V36C42 39.3137 39.3137 42 36 42H12C8.68629 42 6 39.3137 6 36V23Z" fill="#1e293b" />
        {/* S&P Lettering */}
        <text
          x="24"
          y="16"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="9.5"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="0.05em"
        >
          S&P
        </text>
        {/* 500 Numbering */}
        <text
          x="24"
          y="35"
          textAnchor="middle"
          fill="#38bdf8"
          fontSize="11.5"
          fontWeight="900"
          fontFamily="'JetBrains Mono', monospace, sans-serif"
          letterSpacing="0.02em"
        >
          500
        </text>
      </svg>
    );
  }

  // Nasdaq: Modern Cyan/Teal Tech Ribbon
  if (normId === 'NASDAQ100' || normId === 'NDX' || normId === 'QQQ' || normId === 'NASDAQ') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'block', borderRadius: '10px' }}
      >
        <rect width="48" height="48" rx="10" fill="#042f2e" />
        <defs>
          <linearGradient id="nasdaqGrad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="40" height="40" rx="8" fill="url(#nasdaqGrad)" fillOpacity="0.15" stroke="#0891b2" strokeWidth="1.5" />
        {/* Tech Geometric Chevron */}
        <path d="M12 28L24 14L36 28" stroke="#06b6d4" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="24" cy="14" r="3" fill="#22d3ee" />
        <text
          x="24"
          y="39"
          textAnchor="middle"
          fill="#e0f2fe"
          fontSize="7.5"
          fontWeight="800"
          fontFamily="'JetBrains Mono', monospace, sans-serif"
          letterSpacing="0.04em"
        >
          NASDAQ
        </text>
      </svg>
    );
  }

  // Dow Jones Industrial Average: Classic Navy & Gold 30 Monogram
  if (normId === 'DJIA' || normId === 'DJI' || normId === 'DIA') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'block', borderRadius: '10px' }}
      >
        <rect width="48" height="48" rx="10" fill="#0f172a" />
        {/* Shield Frame */}
        <path
          d="M24 7L38 12V24C38 33 24 41 24 41C24 41 10 33 10 24V12L24 7Z"
          fill="#1e3a8a"
          stroke="#f59e0b"
          strokeWidth="1.5"
        />
        <text
          x="24"
          y="23"
          textAnchor="middle"
          fill="#fef3c7"
          fontSize="10"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="0.05em"
        >
          DOW
        </text>
        <text
          x="24"
          y="34"
          textAnchor="middle"
          fill="#fbbf24"
          fontSize="10.5"
          fontWeight="900"
          fontFamily="'JetBrains Mono', monospace, sans-serif"
        >
          30
        </text>
      </svg>
    );
  }

  // S&P MidCap 400: Amber / Honeycomb badge
  if (normId === 'SP400' || normId === 'MID' || normId === 'IJH') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'block', borderRadius: '10px' }}
      >
        <rect width="48" height="48" rx="10" fill="#1c1917" />
        <rect x="5" y="5" width="38" height="38" rx="7" fill="#78350f" fillOpacity="0.4" stroke="#d97706" strokeWidth="1.5" />
        <text
          x="24"
          y="18"
          textAnchor="middle"
          fill="#fef3c7"
          fontSize="9"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="0.05em"
        >
          MIDCAP
        </text>
        <text
          x="24"
          y="35"
          textAnchor="middle"
          fill="#fbbf24"
          fontSize="12.5"
          fontWeight="900"
          fontFamily="'JetBrains Mono', monospace, sans-serif"
        >
          400
        </text>
      </svg>
    );
  }

  // S&P SmallCap 600: Emerald Growth Badge
  if (normId === 'SP600' || normId === 'IJR') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'block', borderRadius: '10px' }}
      >
        <rect width="48" height="48" rx="10" fill="#064e3b" />
        <rect x="5" y="5" width="38" height="38" rx="7" fill="#047857" fillOpacity="0.35" stroke="#10b981" strokeWidth="1.5" />
        <text
          x="24"
          y="18"
          textAnchor="middle"
          fill="#ecfdf5"
          fontSize="8.5"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="0.05em"
        >
          SMALLCAP
        </text>
        <text
          x="24"
          y="35"
          textAnchor="middle"
          fill="#34d399"
          fontSize="12.5"
          fontWeight="900"
          fontFamily="'JetBrains Mono', monospace, sans-serif"
        >
          600
        </text>
      </svg>
    );
  }

  // CBOE Volatility Index (VIX): Purple Volatility Sine Wave Gauge
  if (normId === 'VIX') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'block', borderRadius: '10px' }}
      >
        <rect width="48" height="48" rx="10" fill="#2e1065" />
        <rect x="5" y="5" width="38" height="38" rx="7" fill="#581c87" fillOpacity="0.4" stroke="#a855f7" strokeWidth="1.5" />
        {/* Volatility Pulse Wave */}
        <path
          d="M10 26L16 26L20 14L26 34L30 20L34 26L38 26"
          stroke="#c084fc"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text
          x="24"
          y="42"
          textAnchor="middle"
          fill="#f3e8ff"
          fontSize="9.5"
          fontWeight="900"
          fontFamily="'JetBrains Mono', monospace, sans-serif"
          letterSpacing="0.08em"
        >
          VIX
        </text>
      </svg>
    );
  }

  // Generic Default Vector Badge
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: 'block', borderRadius: '10px' }}
    >
      <rect width="48" height="48" rx="10" fill="#1e293b" />
      <rect x="5" y="5" width="38" height="38" rx="7" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
      <text
        x="24"
        y="29"
        textAnchor="middle"
        fill="#94a3b8"
        fontSize="11"
        fontWeight="800"
        fontFamily="'JetBrains Mono', monospace, sans-serif"
      >
        {normId.slice(0, 4)}
      </text>
    </svg>
  );
}
