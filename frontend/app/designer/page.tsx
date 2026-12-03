import type { Metadata } from 'next';
import Link from 'next/link';
import { PageShell, Slot } from '@/components/shell/PageShell';

export const metadata: Metadata = { title: 'Scenario Designer' };

/**
 * `/designer`. Composes a run from the fixed suite: scenarios, fault schedule and run config. The
 * form mounts into these three slots; the layout is the final one (340 | flex | 360 at lg, a 300px
 * picker at md, stacked disclosures at sm).
 */
export default function DesignerPage() {
  return (
    <PageShell title="Scenario designer">
      <p className="type-body-prose text-ink-secondary">
        Compose a run from the fixed suite, preview mutations, then launch. The suite cannot be
        extended from the UI: the API has no endpoint for new scenarios.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[300px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)_360px] lg:gap-6">
        <Slot name="scenario-picker" label="Scenarios" className="md:row-span-2 lg:row-span-1" />
        <Slot name="fault-schedule" label="Fault schedule" />
        <Slot name="run-config" label="Run config" className="md:col-start-2 lg:col-start-auto" />
      </div>
      <Link href="/" className="btn btn-secondary self-start">
        Back to the arena
      </Link>
    </PageShell>
  );
}
