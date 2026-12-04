import type { ReactNode } from 'react';

interface ArenaFrameProps {
  header: ReactNode;
  /** Scenario rail (lg), band strip (md) or chip bar (sm): one element, three placements. */
  rail: ReactNode;
  map: ReactNode;
  panel: ReactNode;
  track: ReactNode;
}

/**
 * The arena frame, one DOM tree for three layouts.
 *
 * - lg (1440): header 56, then rail 72 | map | panel 360 (collapsible), then a 168px track.
 * - md (1024): header 56, a 44px band strip, the full-width map with the 360px non-modal drawer
 *   over it, then a 144px track.
 * - sm (390): a 48px sticky header, a 44px sticky chip bar, the pinned 42svh map, the inline
 *   ledger in normal page scroll, and a sticky bottom scrubber and transport. No sheets.
 *
 * Below lg the middle wrapper is `display: contents`, so rail, map and panel take part in the
 * outer grid (md) or the normal flow (sm). At lg it becomes the three-column row.
 */
export function ArenaFrame({ header, rail, map, panel, track }: ArenaFrameProps) {
  return (
    <div className="bg-canvas relative flex min-h-svh flex-col md:mx-3 md:grid md:h-[calc(100svh-var(--nav-h)-12px-var(--dev-inset))] md:min-h-[560px] md:grid-cols-[minmax(0,1fr)] md:grid-rows-[auto_44px_minmax(0,1fr)_144px] md:overflow-hidden md:rounded-[20px] md:border md:border-line md:shadow-card lg:mx-4 lg:grid-rows-[auto_minmax(0,1fr)_168px]">
      {header}
      <div className="contents lg:grid lg:min-h-0 lg:grid-cols-[72px_minmax(0,1fr)_auto]">
        {rail}
        {map}
        {panel}
      </div>
      {track}
    </div>
  );
}
