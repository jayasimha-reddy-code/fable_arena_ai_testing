'use client';

import { AnimatePresence, m } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { LandingPage } from '@/components/home/LandingPage';
import { ArenaScreen } from './ArenaScreen';

const FADE = { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] } as const;

/**
 * `/`: the landing when no run is loaded, the arena once `?run=` is set. The two crossfade, so a
 * launch reads as one continuous move from the hero into the live race.
 */
export function HomeRoute() {
  const params = useSearchParams();
  const run = params.get('run');
  const pair = params.get('pair');
  const key = run ? `${run}:${pair ?? ''}` : 'landing';
  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={key}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: FADE }}
        exit={{ opacity: 0, transition: { duration: 0.16 } }}
      >
        {run ? <ArenaScreen runId={run} pairId={pair} /> : <LandingPage />}
      </m.div>
    </AnimatePresence>
  );
}

/** Shown while the search params resolve: sized like the hero, static, no shimmer. */
export function HomeFallback() {
  return (
    <div className="mx-auto grid min-h-[calc(100svh-var(--nav-h))] max-w-[1320px] items-center gap-8 px-5 md:grid-cols-12 md:px-8">
      <div className="flex flex-col gap-5 md:col-span-7 lg:col-span-6">
        <div className="skeleton h-8 w-80 max-w-full rounded-full" />
        <div className="skeleton h-40 w-full max-w-[560px]" />
        <div className="skeleton h-20 w-full max-w-[520px]" />
        <div className="skeleton h-14 w-80 max-w-full rounded-full" />
      </div>
      <div className="skeleton aspect-[1.08] w-full rounded-full opacity-40 md:col-span-5 lg:col-span-6" />
    </div>
  );
}
