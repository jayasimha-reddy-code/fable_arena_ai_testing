'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { parseSpeed, type Speed } from '@/lib/playhead';

export type Solo = 'both' | 'baseline' | 'hardened';
export type PanelTab = 'ledger' | 'faults' | 'closed';
export type ArenaView = 'story' | 'map';

export interface ArenaUrlState {
  run: string | null;
  pair: string | null;
  s: string | null;
  step: number | null;
  speed: Speed;
  solo: Solo;
  /** `null` means the per-breakpoint default (ledger at lg, closed at md, inline at sm). */
  panel: PanelTab | null;
  lattice: boolean;
  /** Center stage mode: the plain-English Story Replay (default) or the State Flow Map. */
  view: ArenaView;
}

type Patch = Partial<Record<keyof ArenaUrlState, string | number | boolean | null>>;

function parse(params: URLSearchParams): ArenaUrlState {
  const step = params.get('step');
  const solo = params.get('solo');
  const panel = params.get('panel');
  const view = params.get('view');
  return {
    run: params.get('run'),
    pair: params.get('pair'),
    s: params.get('s'),
    step: step !== null && /^\d+$/.test(step) ? Number(step) : null,
    speed: parseSpeed(params.get('speed')),
    solo: solo === 'baseline' || solo === 'hardened' ? solo : 'both',
    panel: panel === 'ledger' || panel === 'faults' || panel === 'closed' ? panel : null,
    lattice: params.get('lattice') === '1',
    view: view === 'map' ? 'map' : 'story',
  };
}

/**
 * `/` URL state: run, pair, s, step, speed, solo, panel, lattice, view. Reads come from the router;
 * writes merge into the live query string so rapid updates compose. `step` and `speed` use
 * `router.replace` so playback never fills the history stack.
 */
export function useArenaUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const state = useMemo(() => parse(new URLSearchParams(params.toString())), [params]);

  const update = useCallback(
    (patch: Patch, mode: 'push' | 'replace' = 'replace') => {
      const next = new URLSearchParams(window.location.search);
      for (const [key, value] of Object.entries(patch)) {
        if (value === null || value === undefined || value === false) next.delete(key);
        else next.set(key, value === true ? '1' : String(value));
      }
      const query = next.toString();
      const href = query ? `${pathname}?${query}` : pathname;
      if (mode === 'push') router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    },
    [pathname, router],
  );

  return { state, update };
}
