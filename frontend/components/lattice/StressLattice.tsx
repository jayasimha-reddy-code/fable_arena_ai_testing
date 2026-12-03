'use client';

import dynamic from 'next/dynamic';
import { Component, useCallback, useMemo, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import type { Scenario } from '@/lib/api-types';
import {
  BANDS,
  VIEW_ASPECT,
  buildLatticeGrid,
  latticeGridKey,
  rowFraction,
  type LatticeGrid,
  type LatticePlayhead,
  type LatticeState,
} from './latticeModel';
import { StressLatticePoster } from './StressLatticePoster';

/** three and R3F load only on clients that will actually draw the canvas. */
const StressLatticeCanvas = dynamic(() => import('./StressLatticeCanvas'), { ssr: false, loading: () => null });

/* ---------------------------------------------------------------- poster or canvas */

export type PosterReason = 'server' | 'reduced-motion' | 'hidden' | 'save-data' | 'coarse-sm' | 'no-webgl2';

const REDUCED = '(prefers-reduced-motion: reduce)';
/** sm is everything below 48rem. */
const COARSE_SM = '(pointer: coarse) and (max-width: 47.9375rem)';

const lists = new Map<string, MediaQueryList>();
function listFor(query: string): MediaQueryList {
  let list = lists.get(query);
  if (!list) {
    list = window.matchMedia(query);
    lists.set(query, list);
  }
  return list;
}

interface NetworkInformationLike extends EventTarget {
  saveData?: boolean;
}
const connection = (): NetworkInformationLike | undefined =>
  (navigator as Navigator & { connection?: NetworkInformationLike }).connection;

let webgl2: boolean | undefined;
/** Probed once per page; the probe context is released straight away. */
function hasWebGL2(): boolean {
  if (webgl2 === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      webgl2 = gl !== null;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webgl2 = false;
    }
  }
  return webgl2;
}

function posterReason(): PosterReason | null {
  if (listFor(REDUCED).matches) return 'reduced-motion';
  if (document.visibilityState !== 'visible') return 'hidden';
  if (connection()?.saveData === true) return 'save-data';
  if (listFor(COARSE_SM).matches) return 'coarse-sm';
  if (!hasWebGL2()) return 'no-webgl2';
  return null;
}

function subscribe(notify: () => void): () => void {
  const queries = [listFor(REDUCED), listFor(COARSE_SM)];
  for (const q of queries) q.addEventListener('change', notify);
  document.addEventListener('visibilitychange', notify);
  const net = connection();
  net?.addEventListener?.('change', notify);
  return () => {
    for (const q of queries) q.removeEventListener('change', notify);
    document.removeEventListener('visibilitychange', notify);
    net?.removeEventListener?.('change', notify);
  };
}

/**
 * Why the lattice shows its poster, or null when the canvas may draw. The server snapshot is
 * `server`, so the hydrated markup is always the poster and the canvas mounts after hydration.
 */
export function useLatticePosterReason(): PosterReason | null {
  return useSyncExternalStore(subscribe, posterReason, () => 'server');
}

class CanvasBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/* ---------------------------------------------------------------- grid hook */

const NO_IDS: readonly string[] = [];

/** The grid for a suite, stable for as long as the suite's slots and schedules are the same. */
export function useLatticeGrid(scenarios: readonly Scenario[] | null, fallbackIds: readonly string[] = NO_IDS): LatticeGrid {
  const key = latticeGridKey(scenarios, fallbackIds);
  const [grid, setGrid] = useState(() => buildLatticeGrid(scenarios, fallbackIds));
  if (grid.key !== key) {
    const next = buildLatticeGrid(scenarios, fallbackIds);
    setGrid(next);
    return next;
  }
  return grid;
}

/* ---------------------------------------------------------------- the lattice */

/**
 * The view box keeps the world box's aspect, so the poster, the canvas and the band labels share
 * one mapping. Its width is the smaller of the stage width (less the label column when it shows)
 * and the stage height times the aspect.
 */
const BOX_STYLE = {
  aspectRatio: VIEW_ASPECT,
  width: `min(calc(100cqw - var(--lattice-labels)), calc(100cqh * ${VIEW_ASPECT.toFixed(4)}))`,
};

export interface StressLatticeProps {
  grid: LatticeGrid;
  state: LatticeState;
  /** The arena playhead, for one-shot impulses on ticks. Omitted on the idle Command Header. */
  playhead?: LatticePlayhead | null;
  /** Idle Command Header: camera tilt and node impulses on fine hover pointers at md and lg. */
  interactive?: boolean;
  /** The element whose pointer movement tilts the camera. Defaults to the lattice itself. */
  pointerRegion?: RefObject<HTMLElement | null>;
  className?: string;
}

/**
 * The stress lattice in a sized slot: the WebGL canvas where it may draw, the SVG poster of the
 * same state everywhere else, and the four band labels when the slot is wide enough. The slot owns
 * its size, so swapping poster and canvas moves nothing around it.
 */
export function StressLattice({
  grid,
  state,
  playhead = null,
  interactive = false,
  pointerRegion,
  className = '',
}: StressLatticeProps) {
  const reason = useLatticePosterReason();
  const [failed, setFailed] = useState(false);
  const [covered, setCovered] = useState(false);
  const webgl = reason === null && !failed;
  const onFailed = useCallback(() => setFailed(true), []);

  const labels = useMemo(
    () =>
      BANDS.map((band, row) => (
        <li
          key={band}
          className="type-micro text-ink-tertiary absolute left-0 -translate-y-1/2 whitespace-nowrap"
          style={{ top: `${(rowFraction(row) * 100).toFixed(3)}%` }}
        >
          {band}
        </li>
      )),
    [],
  );

  return (
    <div
      data-slot="stress-lattice"
      data-lattice-mode={webgl ? 'webgl' : 'poster'}
      data-poster-reason={webgl ? undefined : (reason ?? (failed ? 'context-lost' : undefined))}
      className={`border-hairline bg-obsidian-0 relative overflow-hidden border ${className}`}
    >
      <div className="absolute inset-4 grid place-items-center [container-type:size]">
        <div className="flex items-stretch gap-3 [--lattice-labels:0rem] @min-[34rem]:[--lattice-labels:9.75rem]">
          <div data-lattice-box="" className="relative self-center" style={BOX_STYLE}>
            {(!webgl || !covered) && (
              <StressLatticePoster grid={grid} state={state} className="absolute inset-0 h-full w-full" />
            )}
            {webgl && (
              <CanvasBoundary onError={onFailed}>
                <StressLatticeCanvas
                  grid={grid}
                  state={state}
                  playhead={playhead}
                  interactive={interactive}
                  pointerRegion={pointerRegion}
                  onCovered={setCovered}
                  onLost={onFailed}
                />
              </CanvasBoundary>
            )}
          </div>
          <ul aria-hidden="true" className="relative hidden w-[9rem] @min-[34rem]:block">
            {labels}
          </ul>
        </div>
      </div>
    </div>
  );
}
