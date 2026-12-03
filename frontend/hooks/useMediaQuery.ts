'use client';

import { useSyncExternalStore } from 'react';

/**
 * Subscribes to a media query. The server snapshot is `false`, so anything that must match the
 * server render should be done in CSS; use this only for behaviour (focus, defaults, inert).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const usePrefersReducedMotion = (): boolean =>
  useMediaQuery('(prefers-reduced-motion: reduce)');

/** Breakpoints from frontend/DESIGN.md: md starts at 48rem, lg at 80rem. */
export const useIsMd = (): boolean => useMediaQuery('(min-width: 48rem)');
export const useIsLg = (): boolean => useMediaQuery('(min-width: 80rem)');
