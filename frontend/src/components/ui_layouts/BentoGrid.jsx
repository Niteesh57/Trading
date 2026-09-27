import React from 'react';
import { motion } from 'framer-motion';

/**
 * BentoGrid & BentoGridItem components from UI-Layouts (https://www.ui-layouts.com/)
 * Responsive, modern grid for bento cards with Framer Motion animations.
 */
export function BentoGrid({
  children,
  className = '',
  ...props
}) {
  return (
    <div
      className={`ui-layouts-bento-grid ${className}`}
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))',
        gap: '1rem',
        width: '100%',
      }}
      {...props}
    >
      {children}
    </div>
  );
}

export function BentoGridItem({
  children,
  className = '',
  ...props
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.2 }}
      className={`ui-layouts-bento-item ${className}`}
      {...props}
    >
      {children}
    </motion.div>
  );
}
