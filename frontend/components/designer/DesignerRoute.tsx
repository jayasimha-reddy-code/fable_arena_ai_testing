'use client';

import { FlaskConical } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { PageShell } from '@/components/shell/PageShell';
import { ScenarioDesigner } from './ScenarioDesigner';

const TITLE = 'Fault Lab';
const LEDE = 'Pick the disasters, add extra faults and random chaos, preview what changes, then send both agents through the same storm.';

/** Reads the shared configuration once; the designer keeps it in state and mirrors it back. */
export function DesignerRoute() {
  const params = useSearchParams();
  return (
    <PageShell title={TITLE} lede={LEDE} icon={FlaskConical}>
      <ScenarioDesigner initialSearch={params.toString()} />
    </PageShell>
  );
}

/** Static frame while the search params resolve: no shimmer. */
export function DesignerFallback() {
  return (
    <PageShell title={TITLE} lede={LEDE} icon={FlaskConical}>
      <div aria-hidden="true" className="skeleton h-64 w-full" />
    </PageShell>
  );
}
