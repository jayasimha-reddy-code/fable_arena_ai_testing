'use client';

import { useSearchParams } from 'next/navigation';
import { DiffTheater } from '@/components/diff/DiffTheater';
import { PageShell } from './PageShell';

/**
 * `/diff?base=&hard=&s=`. Baseline against Hardened on the same seed. Without both run ids the
 * theater offers the paired runs stored on this device, which is the only list of runs there is:
 * the API cannot enumerate them.
 */
export function DiffRoute() {
  const params = useSearchParams();
  return (
    <PageShell title="Diff theater">
      <DiffTheater base={params.get('base')} hard={params.get('hard')} scenario={params.get('s')} />
    </PageShell>
  );
}
