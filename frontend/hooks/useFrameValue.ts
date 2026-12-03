'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * Follows `value`, but commits at most once per animation frame. The playhead reveals events a few
 * milliseconds apart; the map only needs the state each frame will show, so intermediate values
 * are dropped instead of rendered. Under test or without `requestAnimationFrame` it passes the
 * value straight through.
 */
export function useFrameValue<T>(value: T): T {
  const [shown, setShown] = useState(value);
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
    if (typeof requestAnimationFrame === 'undefined') {
      setShown(value);
      return;
    }
    const id = requestAnimationFrame(() => setShown(latest.current));
    return () => cancelAnimationFrame(id);
  }, [value]);
  return shown;
}

/**
 * Reuses the previous object while its signature is unchanged. Components downstream compare by
 * identity, so a stable object means no re-render.
 */
export function reuseBySignature<T>(
  cache: Map<string, { sig: string; value: T }>,
  id: string,
  sig: string,
  make: () => T,
): T {
  const hit = cache.get(id);
  if (hit && hit.sig === sig) return hit.value;
  const value = make();
  cache.set(id, { sig, value });
  return value;
}
