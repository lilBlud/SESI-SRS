import React from 'react';
import { m } from 'motion/react';
import { SPRING_PILL, EASE_OUT_EXPO } from '../../utils/motionConfig';

/**
 * Shared spring-animated backdrop pill for segmented tabs & nav items.
 */
export function SlidingPill({ layoutId, className = '' }) {
  return (
    <m.span
      layoutId={layoutId}
      transition={SPRING_PILL}
      className={`absolute inset-0 ${className}`}
      aria-hidden="true"
    />
  );
}

/**
 * Consistent keyed entrance container for tab/section panel transitions.
 */
export function TabPanelTransition({ panelKey, className = '', children }) {
  return (
    <m.div
      key={panelKey}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
      className={className}
    >
      {children}
    </m.div>
  );
}
