import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DesignerRoute, DesignerFallback } from '@/components/designer/DesignerRoute';

export const metadata: Metadata = { title: 'Fault Lab' };

/**
 * `/designer`, the Fault Lab. Composes a run from the fixed suite: scenarios, fault schedule and
 * run config. The layout is three panes at lg (340 | flex | 360), two at md (a 300px picker), and
 * numbered disclosures at sm with a sticky Launch bar. The configuration is deep-linkable.
 */
export default function DesignerPage() {
  return (
    <Suspense fallback={<DesignerFallback />}>
      <DesignerRoute />
    </Suspense>
  );
}
