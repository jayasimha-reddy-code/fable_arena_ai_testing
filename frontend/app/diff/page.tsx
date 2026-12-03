import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DiffRoute } from '@/components/shell/DiffRoute';

export const metadata: Metadata = { title: 'Diff Theater' };

export default function DiffPage() {
  return (
    <Suspense fallback={<div className="bg-obsidian-0 min-h-svh" />}>
      <DiffRoute />
    </Suspense>
  );
}
