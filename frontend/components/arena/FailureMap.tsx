'use client';

import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import { useCallback, useEffect, useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import { EDGE_COUNT, STATE_COUNT } from '@/lib/fsm';
import type { Solo } from '@/hooks/useArenaUrl';
import { useIsMd } from '@/hooks/useMediaQuery';
import { useArena, useArenaUi } from './ArenaContext';
import { MapCanvas } from './map/FailureMap';

const SOLO_OPTIONS = [
  { value: 'both', label: 'Both' },
  { value: 'baseline', label: 'Baseline', ariaLabel: 'Baseline only' },
  { value: 'hardened', label: 'Hardened', ariaLabel: 'Hardened only' },
] as const;

const TOOL = 'btn btn-ghost px-2 type-micro pointer-coarse:min-w-11';

/** Fit, zoom, and Follow. Inside the provider, so they reach the canvas instance. */
function MapControls({
  follow,
  zoomButtons,
  onFollow,
  onFit,
  onJump,
}: {
  follow: boolean;
  /** Below md, pinch zoom is on while exploring, so the buttons are dropped to save width. */
  zoomButtons: boolean;
  onFollow: (on: boolean) => void;
  onFit: () => void;
  onJump: () => void;
}) {
  const rf = useReactFlow();
  const { state } = useArena();
  const ms = state.reducedMotion ? 0 : 140;
  return (
    <div role="group" aria-label="Map controls" className="flex items-center gap-0.5">
      {!follow && (
        <button type="button" className={`${TOOL} text-ink-primary`} onClick={onJump}>
          Jump to playhead
        </button>
      )}
      <button type="button" className={TOOL} aria-label="Fit the whole map" onClick={onFit}>
        Fit
      </button>
      {zoomButtons && (
        <>
      <button
        type="button"
        className={TOOL}
        aria-label="Zoom in"
        onClick={() => void rf.zoomIn({ duration: ms })}
      >
        +
      </button>
      <button
        type="button"
        className={TOOL}
        aria-label="Zoom out"
        onClick={() => void rf.zoomOut({ duration: ms })}
      >
        &minus;
      </button>
        </>
      )}
      <button
        type="button"
        className={`${TOOL} ${follow ? 'text-ink-primary' : ''}`}
        aria-pressed={follow}
        onClick={() => onFollow(!follow)}
      >
        Follow
      </button>
    </div>
  );
}

/** Baseline is a dashed crimson line and a dashed ring; hardened is a solid emerald line and a dot. */
function Legend() {
  return (
    <p
      className="type-micro text-ink-tertiary bg-obsidian-0 pointer-events-none absolute right-2 bottom-1 flex items-center gap-3 rounded-xs px-1.5"
      aria-hidden="true"
    >
      <span className="flex items-center gap-1.5">
        <svg width="22" height="6" viewBox="0 0 22 6" className="text-fault-crimson">
          <path d="M0 3h22" stroke="currentColor" strokeWidth="1.5" strokeDasharray="6 4" />
        </svg>
        Baseline
      </span>
      <span className="flex items-center gap-1.5">
        <svg width="22" height="6" viewBox="0 0 22 6" className="text-recovery-emerald">
          <path d="M0 3h22" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        Hardened
      </span>
      <span className="hidden md:inline">
        {STATE_COUNT} states &middot; {EDGE_COUNT} edges
      </span>
    </p>
  );
}

/**
 * The Failure Map region: the largest area at every breakpoint (Room For The Map). Pinned at
 * `42svh` (minimum 240px) under the sticky bars at sm. The 14 states and 29 edges of `ALLOWED`
 * render on an xyflow canvas, and the agents' positions, traversed edges, rings and dots are pure
 * functions of the event buffers and the playhead.
 */
export function FailureMap() {
  const { state } = useArena();
  const ui = useArenaUi();
  const isMd = useIsMd();
  const [mounted, setMounted] = useState(false);
  const [explore, setExplore] = useState(false);
  const [follow, setFollow] = useState(true);
  const [fitSignal, setFitSignal] = useState(0);
  const [jumpSignal, setJumpSignal] = useState(0);
  const showSolo = state.paired;
  const orientation = isMd ? 'landscape' : 'portrait';

  // xyflow measures the DOM, so it mounts after hydration. Until then the slot is just its frame.
  useEffect(() => setMounted(true), []);

  const onUserMove = useCallback(() => setFollow(false), []);
  const jump = useCallback(() => {
    setFollow(true);
    setJumpSignal((n) => n + 1);
  }, []);

  return (
    <section
      aria-label="Failure Map"
      data-slot="failure-map"
      // Its own layer and size-contained: at sm the page scrolls under this sticky map to follow the
      // ledger, and sharing a layer with that scroll re-rasterised the map on every tick.
      className="bg-obsidian-0 border-hairline contain-strict will-change-transform sticky top-[92px] z-10 flex h-[42svh] min-h-[240px] flex-col border-b md:static md:z-auto md:h-auto md:min-h-0 md:border-b-0"
    >
      <ReactFlowProvider>
        <div className="z-10 flex flex-wrap items-center justify-between gap-2 p-2">
          {showSolo ? (
            <Segmented<Solo>
              label="Agent shown"
              value={ui.solo}
              options={SOLO_OPTIONS}
              onChange={ui.setSolo}
            />
          ) : (
            <span />
          )}
          <div className="ml-auto flex items-center gap-1">
            {(isMd || explore) && (
              <MapControls
                follow={follow}
                zoomButtons={isMd}
                onFollow={setFollow}
                onFit={() => setFitSignal((n) => n + 1)}
                onJump={jump}
              />
            )}
            <button
              type="button"
              aria-pressed={explore}
              onClick={() => setExplore((on) => !on)}
              className="btn btn-ghost md:hidden"
            >
              {explore ? 'Done' : 'Tap to explore'}
            </button>
          </div>
        </div>

        <div
          className="fsm-map relative min-h-0 flex-1"
          data-explore={!isMd ? explore : true}
          data-testid="failure-map-canvas"
        >
          {mounted && (
            <MapCanvas
              key={orientation}
              orientation={orientation}
              explore={explore}
              follow={follow}
              onUserMove={onUserMove}
              fitSignal={fitSignal}
              jumpSignal={jumpSignal}
            />
          )}
          <Legend />
          {state.unlistedTransitions > 0 && (
            <p className="type-caption text-fault-amber bg-amber-wash absolute top-2 left-2 rounded-sm px-2 py-1">
              Unlisted transition seen in a stream: the topology export is stale. Run{' '}
              <code>npm run gen</code>.
            </p>
          )}
        </div>
      </ReactFlowProvider>
    </section>
  );
}
