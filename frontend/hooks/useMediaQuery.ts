'use client';

import { useSyncExternalStore } from 'react';

const lists = new Map<string, MediaQueryList>();

/** One `MediaQueryList` per query: constructing one on every render showed up in the CPU profile. */
function listFor(query: string): MediaQueryList {
  let list = lists.get(query);
  if (!list) {
    list = window.matchMedia(query);
    lists.set(query, list);
  }
  return list;
}

/**
 * Subscribes to a media query. The server snapshot is `false`, so anything that must match the
 * server render should be done in CSS; use this only for behaviour (focus, defaults, inert).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = listFor(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => listFor(query).matches,
    () => false,
  );
}

export const usePrefersReducedMotion = (): boolean =>
  useMediaQuery('(prefers-reduced-motion: reduce)');

/** Breakpoints from frontend/DESIGN.md: md starts at 48rem, lg at 80rem. */
export const useIsMd = (): boolean => useMediaQuery('(min-width: 48rem)');
export const useIsLg = (): boolean => useMediaQuery('(min-width: 80rem)');
