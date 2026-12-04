'use client';

import { GitCompareArrows } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { DiffTheater } from '@/components/diff/DiffTheater';
import { PageShell } from './PageShell';

const LEDE = 'The Naive agent (v1) against the Hardened agent (v2) on the same seed, scenario by scenario.';

/**
 * `/diff?base=&hard=&s=`. Baseline against Hardened on the same seed. Without both run ids the
 * report offers the paired runs stored on this device, which is the only list of runs there is:
 * the API cannot enumerate them.
 */
export function DiffRoute() {
  const params = useSearchParams();
  return (
    <PageShell title="Comparison Report" lede={LEDE} icon={GitCompareArrows}>
      <DiffTheater base={params.get('base')} hard={params.get('hard')} scenario={params.get('s')} />
    </PageShell>
  );
}

/** Static frame while the search params resolve: no shimmer. */
export function DiffFallback() {
  return (
    <PageShell title="Comparison Report" lede={LEDE} icon={GitCompareArrows}>
      <div aria-hidden="true" className="skeleton h-64 w-full" />
    </PageShell>
  );
}
