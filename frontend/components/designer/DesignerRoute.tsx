'use client';

import { FlaskConical } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { PageShell } from '@/components/shell/PageShell';
import { ScenarioDesigner } from './ScenarioDesigner';

const LEDE = 'Pick scenarios, add faults and chaos, then launch both agents into the same storm.';

/** Reads the shared configuration once; the designer keeps it in state and mirrors it back. */
export function DesignerRoute() {
  const params = useSearchParams();
  return (
    <PageShell title="Fault Lab" lede={LEDE} icon={FlaskConical}>
      <ScenarioDesigner initialSearch={params.toString()} />
    </PageShell>
  );
}

/** Static frame while the search params resolve: no shimmer. */
export function DesignerFallback() {
  return (
    <PageShell title="Fault Lab" lede={LEDE} icon={FlaskConical}>
      <div aria-hidden="true" className="skeleton h-64 w-full" />
    </PageShell>
  );
}
