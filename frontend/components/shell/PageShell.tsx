'use client';

import type { ReactNode } from 'react';
import { DockedHeaderFrame, HeaderMark, RouteNav } from '@/components/header/DockedHeader';

/** The docked header for `/designer` and `/diff`: mark, route nav, no run state. */
export function PageHeader() {
  return (
    <DockedHeaderFrame>
      <HeaderMark>
        <span className="type-title hidden lg:block">FABLE</span>
      </HeaderMark>
      <RouteNav className="hidden lg:block" />
    </DockedHeaderFrame>
  );
}

interface PageShellProps {
  /** Uppercase view title in the placard face. */
  title: string;
  children: ReactNode;
}

/**
 * Shared frame for the non-arena views: docked header, then a full-bleed body with the outer
 * margins from DESIGN.md (32px at lg, 24px at md, 16px at sm).
 */
export function PageShell({ title, children }: PageShellProps) {
  return (
    <div className="bg-obsidian-0 flex min-h-svh flex-col">
      <PageHeader />
      <main className="flex flex-1 flex-col gap-6 px-4 py-6 md:px-6 lg:px-8 lg:py-8">
        <h1 className="type-placard">{title}</h1>
        {children}
      </main>
    </div>
  );
}

/** A named, sized region for a view that a later task fills. Static, no shimmer. */
export function Slot({
  name,
  label,
  className = '',
  children,
}: {
  name: string;
  label: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section
      data-slot={name}
      aria-labelledby={`slot-${name}`}
      className={`border-hairline bg-obsidian-1 flex min-h-40 flex-col gap-2 border p-4 ${className}`}
    >
      <h2 id={`slot-${name}`} className="type-label text-ink-tertiary">
        {label}
      </h2>
      {children}
    </section>
  );
}
