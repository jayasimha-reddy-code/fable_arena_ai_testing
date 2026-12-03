'use client';

import { useSearchParams } from 'next/navigation';
import { CommandHeader } from '@/components/header/CommandHeader';
import { ArenaScreen } from './ArenaScreen';

/**
 * `/`: the expanded Command Header when no run is loaded, the arena once `?run=` is set. The two
 * swap inside the router's navigation transition, which is what lets `<ViewTransition>` collapse
 * the lattice into the docked header mark.
 */
export function HomeRoute() {
  const params = useSearchParams();
  const run = params.get('run');
  const pair = params.get('pair');
  if (!run) return <CommandHeader />;
  return <ArenaScreen key={`${run}:${pair ?? ''}`} runId={run} pairId={pair} />;
}

/** Shown while the search params resolve: sized like the idle header, static, no shimmer. */
export function HomeFallback() {
  return (
    <div className="bg-obsidian-1 min-h-svh md:min-h-[max(100svh,440px)] lg:min-h-[max(100svh,560px)]">
      <div className="border-hairline h-12 border-b md:h-14" />
      <div className="flex flex-col gap-4 p-4 lg:p-8">
        <div className="skeleton h-14 w-64 max-w-full" />
        <div className="skeleton h-5 w-80 max-w-full" />
        <div className="skeleton h-12 w-72 max-w-full" />
      </div>
    </div>
  );
}
