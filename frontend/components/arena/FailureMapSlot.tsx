'use client';

import { useMemo, useState } from 'react';
import { Segmented } from '@/components/ui/Segmented';
import type { State } from '@/lib/events';
import { EDGE_COUNT, STATE_COUNT, stateLabel } from '@/lib/fsm';
import type { Solo } from '@/hooks/useArenaUrl';
import { useArena, useArenaUi } from './ArenaContext';

const SOLO_OPTIONS = [
  { value: 'both', label: 'Both' },
  { value: 'baseline', label: 'Baseline', ariaLabel: 'Baseline only' },
  { value: 'hardened', label: 'Hardened', ariaLabel: 'Hardened only' },
] as const;

/** The state an agent occupies at the playhead: the `to_state` of its latest revealed transition. */
function useAgentPositions(): Record<'baseline' | 'hardened', State | null> {
  const { state } = useArena();
  return useMemo(() => {
    const out: Record<'baseline' | 'hardened', State | null> = { baseline: null, hardened: null };
    for (const stream of state.streams) {
      if (!stream.variant) continue;
      const upTo = state.revealed[stream.runId] ?? 0;
      for (let i = stream.events.length - 1; i >= 0; i -= 1) {
        const event = stream.events[i]!;
        if (event.seq <= upTo && event.type === 'state.transition') {
          out[stream.variant] = event.to_state;
          break;
        }
      }
    }
    return out;
  }, [state.streams, state.revealed]);
}

/**
 * The Failure Map region: the largest area at every breakpoint (Room For The Map). Pinned at
 * `42svh` (minimum 240px) under the sticky bars at sm. The `@xyflow/react` graph mounts here; until
 * then the slot reports where each agent stands at the playhead, straight from the buffers.
 */
export function FailureMapSlot() {
  const { state } = useArena();
  const ui = useArenaUi();
  const positions = useAgentPositions();
  const [explore, setExplore] = useState(false);
  const showSolo = state.paired;

  return (
    <section
      aria-label="Failure Map"
      data-slot="failure-map"
      data-explore={explore}
      className="bg-obsidian-0 border-hairline sticky top-[92px] z-10 flex h-[42svh] min-h-[240px] flex-col border-b md:static md:z-auto md:h-auto md:min-h-0 md:border-b-0"
    >
      <div className="z-10 flex items-center justify-between gap-2 p-2">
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
        <button
          type="button"
          aria-pressed={explore}
          onClick={() => setExplore((on) => !on)}
          className="btn btn-ghost md:hidden"
        >
          {explore ? 'Done' : 'Tap to explore'}
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="type-label text-ink-tertiary">
          <span className="font-mono">{STATE_COUNT}</span> states ·{' '}
          <span className="font-mono">{EDGE_COUNT}</span> edges
        </p>
        <dl className="type-data grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-left">
          {(['baseline', 'hardened'] as const)
            .filter((v) => ui.solo === 'both' || ui.solo === v)
            .filter((v) => state.variantRunIds[v] !== null || state.streams.length === 0)
            .map((variant) => (
              <div key={variant} className="contents">
                <dt className="text-ink-secondary flex items-center gap-1.5">
                  <span aria-hidden="true" className="font-mono">
                    {variant === 'baseline' ? '◌' : '●'}
                  </span>
                  {variant === 'baseline' ? 'Baseline' : 'Hardened'}
                </dt>
                <dd className="text-ink-primary">
                  {positions[variant] ? stateLabel(positions[variant]) : '—'}
                </dd>
              </div>
            ))}
        </dl>
        {state.unlistedTransitions > 0 && (
          <p className="type-caption text-fault-amber">
            Unlisted transition seen in a stream: the topology export is stale. Run{' '}
            <code>npm run gen</code>.
          </p>
        )}
      </div>
    </section>
  );
}
