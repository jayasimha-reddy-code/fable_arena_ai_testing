'use client';

import { useSearchParams } from 'next/navigation';
import { PageShell } from '@/components/shell/PageShell';
import { ScenarioDesigner } from './ScenarioDesigner';

/** Reads the shared configuration once; the designer keeps it in state and mirrors it back. */
export function DesignerRoute() {
  const params = useSearchParams();
  return (
    <PageShell title="Scenario designer">
      <ScenarioDesigner initialSearch={params.toString()} />
    </PageShell>
  );
}

/** Static frame while the search params resolve: no shimmer. */
export function DesignerFallback() {
  return (
    <PageShell title="Scenario designer">
      <div aria-hidden="true" className="skeleton h-64 w-full" />
    </PageShell>
  );
}
