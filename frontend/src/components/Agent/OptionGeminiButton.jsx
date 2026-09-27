import React from 'react';
import { Sparkles } from 'lucide-react';

export default function OptionGeminiButton({
  onClick,
  size = 'sm',
  label = 'AI',
  title = 'Analyze option with Gemini AI (Risk, Can Buy, Green/Red Factors)',
}) {
  const isSmall = size === 'sm';

  return (
    <button
      type="button"
      className="gemini-ai-btn"
      onClick={(e) => {
        e.stopPropagation();
        if (onClick) onClick();
      }}
      title={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: isSmall ? '3px' : '6px',
        padding: isSmall ? '2px 7px' : '5px 12px',
        fontSize: isSmall ? '0.68rem' : '0.78rem',
        fontWeight: 700,
        color: '#ffffff',
        background: 'linear-gradient(135deg, #4f46e5 0%, #7c3aed 50%, #db2777 100%)',
        border: 'none',
        borderRadius: '6px',
        cursor: 'pointer',
        boxShadow: '0 2px 5px rgba(124, 58, 237, 0.28)',
        transition: 'all 0.15s ease-in-out',
        whiteSpace: 'nowrap',
        lineHeight: 1.2,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-1px) scale(1.04)';
        e.currentTarget.style.boxShadow = '0 4px 10px rgba(124, 58, 237, 0.45)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0) scale(1)';
        e.currentTarget.style.boxShadow = '0 2px 5px rgba(124, 58, 237, 0.28)';
      }}
    >
      <Sparkles size={isSmall ? 11 : 14} color="#fef08a" />
      {label && <span>{label}</span>}
    </button>
  );
}
