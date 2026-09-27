import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';

/**
 * CardSpotlight component from UI-Layouts (https://www.ui-layouts.com/components/spotlight-cards & liquid-glass)
 * Renders a card with frosted liquid-glass aesthetics, specular light reflection,
 * and an interactive cursor-following radial gradient spotlight.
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
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);

  const handleMouseMove = (e) => {
    if (!divRef.current) return;
    const rect = divRef.current.getBoundingClientRect();
    setPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  const handleMouseEnter = () => {
    setOpacity(1);
  };

  const handleMouseLeave = () => {
    setOpacity(0);
  };

  return (
    <motion.div
      ref={divRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      whileHover={{ y: -3, transition: { duration: 0.18, ease: 'easeOut' } }}
      className={`ui-layouts-spotlight-card ${className}`}
      style={{
        position: 'relative',
        overflow: 'hidden',
        cursor: 'pointer',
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

      {/* Dynamic Cursor Spotlight Layer */}
      <div
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          inset: 0,
          opacity,
          transition: 'opacity 0.2s ease',
          background: `radial-gradient(350px circle at ${position.x}px ${position.y}px, ${spotlightColor}, transparent 70%)`,
          zIndex: 2,
        }}
      />

      {/* Subtle Active Border Highlight Effect */}
      <div
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          inset: 0,
          opacity,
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
    </motion.div>
  );
}
