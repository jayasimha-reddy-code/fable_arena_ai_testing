'use client';

import { useMemo, useState } from 'react';
import type { Band } from '@/components/lattice/arenaHeroModel';
import { useRunHistory } from '@/hooks/useRunHistory';
import { useSuite } from '@/hooks/useSuite';
import { groupLaunches } from '@/lib/history';
import { HowItWorks } from './HowItWorks';
import { LandingHero } from './LandingHero';

/**
 * The idle `/`. Health and the suite are fetched once here and shared by the hero, the sculpture
 * and the track cards; `focusBand` links the sculpture and the cards in both directions.
 */
export function LandingPage() {
  const { health, scenarios, retry } = useSuite();
  const history = useRunHistory();
  const launches = useMemo(() => groupLaunches(history), [history]);
  const [focusBand, setFocusBand] = useState<Band | null>(null);
  const latest = history.find((entry) => entry.trace_hash) ?? null;

  return (
    <main>
      <LandingHero
        health={health}
        scenarios={scenarios}
        launches={launches}
        focusBand={focusBand}
        onFocusBand={setFocusBand}
        onRetry={retry}
      />
      <HowItWorks scenarios={scenarios} latest={latest} focusBand={focusBand} onFocusBand={setFocusBand} onRetry={retry} />
    </main>
  );
}
