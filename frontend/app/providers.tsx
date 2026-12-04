'use client';

import { LazyMotion, MotionConfig, domMax } from 'motion/react';
import type { ReactNode } from 'react';

/**
 * Motion is loaded lazily (`m.*` components only). `domMax` carries layout animations, which the
 * shared `layoutId` pills in the nav, the segmented controls and the track cards need. Every
 * animation honours the OS reduced-motion setting: transforms apply instantly.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMax}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
