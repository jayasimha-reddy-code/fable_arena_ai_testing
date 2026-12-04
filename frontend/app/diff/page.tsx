import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DiffFallback, DiffRoute } from '@/components/shell/DiffRoute';

export const metadata: Metadata = { title: 'Comparison Report' };

export default function DiffPage() {
  return (
    <Suspense fallback={<DiffFallback />}>
      <DiffRoute />
    </Suspense>
  );
}
