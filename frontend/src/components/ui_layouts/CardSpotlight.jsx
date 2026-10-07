import React, { useRef, useState } from 'react';

/**
 * CardSpotlight component from UI-Layouts (https://www.ui-layouts.com/components/spotlight-cards & liquid-glass)
 * High-performance spotlight card with frosted liquid-glass aesthetics, specular light reflection,
 * and CSS-variable cursor spotlight (zero React re-renders on mouse move).
 */
export function CardSpotlight({
  children,
  className = '',
  spotlightColor = 'rgba(59, 130, 246, 0.14)',
  borderColor = 'rgba(59, 130, 246, 0.45)',
  onClick,
  ...props
}) {
  const divRef = useRef(null);
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e) => {
    if (!divRef.current) return;
    const rect = divRef.current.getBoundingClientRect();
    divRef.current.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    divRef.current.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  };

  return (
    <div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onClick}
      className={`ui-layouts-spotlight-card ${className}`}
      style={{
        position: 'relative',
        overflow: 'hidden',
        cursor: 'pointer',
        transition: 'transform 0.18s ease-out, box-shadow 0.18s ease-out',
        transform: isHovered ? 'translateY(-3px)' : 'none',
      }}
      {...props}
    >
      {/* Liquid Glass Top Specular Highlight */}
      <div
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '42%',
          background: 'linear-gradient(180deg, rgba(255, 255, 255, 0.45) 0%, rgba(255, 255, 255, 0) 100%)',
          zIndex: 1,
          borderRadius: 'inherit',
        }}
      />

      {/* Dynamic Cursor Spotlight Layer via CSS Variables */}
      <div
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          inset: 0,
          opacity: isHovered ? 1 : 0,
          transition: 'opacity 0.2s ease',
          background: `radial-gradient(320px circle at var(--spot-x, 50%) var(--spot-y, 50%), ${spotlightColor}, transparent 70%)`,
          zIndex: 2,
        }}
      />

      {/* Subtle Active Border Highlight Effect */}
      <div
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          inset: 0,
          opacity: isHovered ? 1 : 0,
          transition: 'opacity 0.2s ease',
          borderRadius: 'inherit',
          border: `1.5px solid ${borderColor}`,
          zIndex: 3,
        }}
      />

      {/* Card Content Layer */}
      <div style={{ position: 'relative', zIndex: 4, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        {children}
      </div>
    </div>
  );
}
