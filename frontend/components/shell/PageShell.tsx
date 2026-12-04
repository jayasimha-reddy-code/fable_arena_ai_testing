'use client';

import { m } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface PageShellProps {
  /** Sentence-case view title in the display face. */
  title: string;
  /** One plain-English line under the title. */
  lede?: string;
  icon?: LucideIcon;
  /** Controls at the top right of the header, such as the run pair switcher. */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * Shared frame for the non-arena views under the floating nav: a display title with an optional
 * lede, then the body, with outer margins of 32px at lg, 24px at md and 16px at sm, and generous
 * bottom room so no dev overlay or home indicator covers the last control.
 */
export function PageShell({ title, lede, icon: Icon, actions, children }: PageShellProps) {
  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-6 px-4 pt-4 pb-[calc(80px+var(--dev-inset))] md:px-6 md:pt-6 lg:px-8">
      <m.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
        className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between"
      >
        <div className="flex min-w-0 items-start gap-4">
          {Icon && (
            <span className="bg-indigo-tint text-indigo-ink mt-1 hidden size-12 shrink-0 place-items-center rounded-2xl md:grid">
              <Icon size={22} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="type-display">{title}</h1>
            {lede && <p className="type-lede text-ink-secondary mt-2">{lede}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2 md:pt-2">{actions}</div>}
      </m.header>
      {children}
    </main>
  );
}
