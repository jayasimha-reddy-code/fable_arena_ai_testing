'use client';

import { m } from 'motion/react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ViewTransition, useState, type ReactNode } from 'react';
import { IconMenu, QuadrantMark } from '@/components/ui/Icons';
import type { IntegrityChip } from '@/lib/chips';
import type { PillTone } from '@/lib/lifecycle';

const ROUTES = [
  { href: '/', label: 'Arena' },
  { href: '/designer', label: 'Designer' },
  { href: '/diff', label: 'Diff' },
] as const;

/** Arena, Designer and Diff. The current route is `aria-current="page"`. */
export function RouteNav({ className = '', onNavigate }: { className?: string; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Primary" className={className}>
      <ul className="flex items-center gap-1">
        {ROUTES.map((route) => {
          const current = route.href === '/' ? pathname === '/' : pathname.startsWith(route.href);
          return (
            <li key={route.href}>
              <Link
                href={route.href}
                aria-current={current ? 'page' : undefined}
                onClick={onNavigate}
                className={`hover-surface inline-flex h-8 items-center rounded-sm px-2 text-sm pointer-coarse:min-h-11 ${
                  current ? 'bg-slate-2 text-ink-primary' : 'text-ink-secondary'
                }`}
              >
                {route.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * The docked header mark. It shares `name="fable-mark"` with the lattice in the expanded Command
 * Header, so a launch navigation collapses the lattice into this mark. `morph` is false while the
 * live lattice band holds the name, since two mounted elements may not share it.
 */
export function HeaderMark({ children, morph = true }: { children?: ReactNode; morph?: boolean }) {
  const link = (
    <Link href="/" aria-label="FABLE, back to the command header" className="grid size-8 place-items-center pointer-coarse:size-11">
      <QuadrantMark size={16} />
    </Link>
  );
  return (
    <div className="flex shrink-0 items-center gap-2">
      {morph ? (
        <ViewTransition name="fable-mark" share="fable-mark-morph" default="none">
          {link}
        </ViewTransition>
      ) : (
        link
      )}
      {children}
    </div>
  );
}

interface FrameProps {
  /** Left-to-right content of the 56px (48px at sm) docked row. */
  children: ReactNode;
  /** Inline detail row that pushes content down. Never an overlay. */
  detail?: ReactNode;
  /** Extra controls shown next to the menu button at sm. */
  compact?: ReactNode;
}

/**
 * The docked header frame: 56px at lg and md, 48px and sticky at sm. The route nav is inline at
 * lg and folds behind the menu button below that, expanding in place.
 */
export function DockedHeaderFrame({ children, detail, compact }: FrameProps) {
  const [menu, setMenu] = useState(false);
  return (
    <header className="bg-obsidian-1 border-hairline sticky top-0 z-20 border-b md:static">
      <div className="flex h-[47px] items-center gap-3 px-3 md:h-[55px] md:px-4">
        {children}
        <div className="ml-auto flex items-center gap-2 lg:hidden">
          {compact}
          <button
            type="button"
            aria-label="Menu"
            aria-expanded={menu}
            aria-controls="primary-menu"
            onClick={() => setMenu((open) => !open)}
            className="btn btn-ghost size-8 !p-0 pointer-coarse:size-11"
          >
            <IconMenu />
          </button>
        </div>
      </div>
      {menu && (
        <div id="primary-menu" className="border-hairline border-t px-3 py-2 lg:hidden">
          <RouteNav onNavigate={() => setMenu(false)} />
        </div>
      )}
      {detail}
    </header>
  );
}

const DOT: Record<PillTone, string> = {
  idle: 'bg-ink-tertiary',
  live: 'bg-ink-primary',
  warn: 'bg-fault-amber',
  fail: 'bg-fault-crimson-ink',
};
const PILL: Record<PillTone, string> = {
  idle: 'bg-slate-2 text-ink-secondary',
  live: 'bg-slate-2 text-ink-primary',
  warn: 'bg-amber-wash text-fault-amber',
  fail: 'bg-crimson-wash text-fault-crimson-ink',
};

/** Numbers stripped: a count or seq ticking up is the same lifecycle state, not a new one. */
const phaseOf = (text: string): string => text.replace(/\d+/g, '#');
/** At sm the replay states drop this clause, as in the docked sm wireframe ("● replaying 4×"). */
const SM_HIDDEN_LEAD = 'Stream complete \u00b7 ';

/**
 * The lifecycle in one line, and the one polite live region for lifecycle changes. The visible
 * text tracks every count; the live region and the fade change only when the state itself does,
 * so a streaming run is announced once rather than once per event. At sm the replay states show
 * only "replaying 4×" or "paused", so truncation never hides whether the playhead is replaying.
 */
export function StatusPill({ text, tone }: { text: string; tone: PillTone }) {
  const phase = phaseOf(text);
  const [spoken, setSpoken] = useState({ phase, text });
  if (spoken.phase !== phase) setSpoken({ phase, text });
  const lead = text.startsWith(SM_HIDDEN_LEAD) ? SM_HIDDEN_LEAD : '';
  return (
    <div
      className={`type-micro inline-flex h-7 min-w-0 shrink items-center gap-2 rounded-sm px-2.5 md:shrink-0 ${PILL[tone]}`}
    >
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${DOT[tone]}`} />
      <m.span
        key={phase}
        aria-hidden="true"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.14, ease: [0.2, 0.8, 0.2, 1] }}
        className="min-w-0 truncate"
      >
        {lead && <span className="hidden md:inline">{lead}</span>}
        {text.slice(lead.length)}
      </m.span>
      <span role="status" aria-live="polite" className="sr-only">
        {spoken.text}
      </span>
    </div>
  );
}

const CHIP_TONE: Record<IntegrityChip['tone'], string> = {
  pending: 'bg-slate-2 text-ink-secondary',
  ok: 'bg-emerald-wash text-recovery-emerald',
  warn: 'bg-amber-wash text-fault-amber',
  fail: 'bg-crimson-wash text-fault-crimson-ink',
};

export function IntegrityChipButton({
  chip,
  expanded,
  onToggle,
  compactValue = false,
}: {
  chip: IntegrityChip;
  expanded: boolean;
  onToggle: () => void;
  /** At md the chip shrinks to "P5 ✓"; the value moves into the detail row. */
  compactValue?: boolean;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls="integrity-detail"
      aria-label={`${chip.id} ${chip.glyph} ${chip.value}. ${chip.summary}`}
      onClick={onToggle}
      className={`type-micro inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-sm px-2 transition-transform duration-[90ms] ease-[var(--ease-snap)] active:scale-[0.97] pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${CHIP_TONE[chip.tone]} ${
        expanded ? 'outline-ink-secondary outline outline-1 -outline-offset-1' : ''
      }`}
    >
      <span>{chip.id}</span>
      {chip.glyph && <span aria-hidden="true">{chip.glyph}</span>}
      <span className={compactValue ? 'hidden lg:inline' : undefined}>{chip.value}</span>
    </button>
  );
}
