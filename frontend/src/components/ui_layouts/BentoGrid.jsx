import React from 'react';
import { motion } from 'framer-motion';

/**
 * BentoGrid & BentoGridItem components from UI-Layouts (https://www.ui-layouts.com/)
 * 7-column grid layout with smooth Framer Motion animations.
 */
export function BentoGrid({
  children,
  className = '',
  style = {},
  ...props
}) {
  return (
    <div
      className={`bento-stocks-grid ui-layouts-bento-grid ${className}`}
      style={style}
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
