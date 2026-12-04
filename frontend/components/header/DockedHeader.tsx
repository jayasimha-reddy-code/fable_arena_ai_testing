'use client';

import { m } from 'motion/react';
import { CircleAlert, CircleCheck, CircleX, LoaderCircle } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { IntegrityChip } from '@/lib/chips';
import type { PillTone } from '@/lib/lifecycle';

interface FrameProps {
  /** Left-to-right content of the 56px (48px at sm) run bar. */
  children: ReactNode;
  /** Inline detail row that pushes content down. Never an overlay. */
  detail?: ReactNode;
  /** Extra controls shown at the right edge at sm. */
  compact?: ReactNode;
}

/**
 * The arena's run bar under the floating nav: a white strip, 56px at lg and md, 48px and sticky at
 * sm (where the floating nav scrolls away). Route links live in the floating nav, not here.
 */
export function DockedHeaderFrame({ children, detail, compact }: FrameProps) {
  return (
    <header className="bg-surface border-line sticky top-0 z-20 border-b md:static">
      <div className="flex h-[47px] items-center gap-3 px-3 md:h-[55px] md:px-4">
        {children}
        {compact && <div className="ml-auto flex items-center gap-2 md:hidden">{compact}</div>}
      </div>
      {detail}
    </header>
  );
}

const DOT: Record<PillTone, string> = {
  idle: 'bg-ink-tertiary',
  live: 'bg-indigo',
  warn: 'bg-amber',
  fail: 'bg-rose',
};
const PILL: Record<PillTone, string> = {
  idle: 'bg-surface-sunken text-ink-secondary',
  live: 'bg-indigo-tint text-indigo-ink',
  warn: 'bg-amber-tint text-amber-ink',
  fail: 'bg-rose-tint text-rose-ink',
};

/** Numbers stripped: a count or seq ticking up is the same lifecycle state, not a new one. */
const phaseOf = (text: string): string => text.replace(/\d+/g, '#');
/** At sm the replay states drop this clause, so truncation never hides whether it is replaying. */
const SM_HIDDEN_LEAD = 'Stream complete \u00b7 ';

/**
 * The lifecycle in one line, and the one polite live region for lifecycle changes. The visible
 * text tracks every count; the live region and the fade change only when the state itself does,
 * so a streaming run is announced once rather than once per event.
 */
export function StatusPill({ text, tone }: { text: string; tone: PillTone }) {
  const phase = phaseOf(text);
  const [spoken, setSpoken] = useState({ phase, text });
  if (spoken.phase !== phase) setSpoken({ phase, text });
  const lead = text.startsWith(SM_HIDDEN_LEAD) ? SM_HIDDEN_LEAD : '';
  return (
    <div
      className={`inline-flex h-8 min-w-0 shrink items-center gap-2 rounded-full px-3 text-[13px] font-semibold md:shrink-0 ${PILL[tone]}`}
    >
      <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${DOT[tone]}`} />
      <m.span
        key={phase}
        aria-hidden="true"
        initial={{ opacity: 0, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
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
  pending: 'bg-surface-sunken text-ink-secondary',
  ok: 'bg-emerald-tint text-emerald-ink',
  warn: 'bg-amber-tint text-amber-ink',
  fail: 'bg-rose-tint text-rose-ink',
};

const TONE_WORD: Record<IntegrityChip['tone'], string> = {
  pending: 'pending',
  ok: 'verified',
  warn: 'warning',
  fail: 'failed',
};

/** The state icon that carries a chip's tone without colour. */
export function ChipIcon({ tone, size = 14 }: { tone: IntegrityChip['tone']; size?: number }) {
  if (tone === 'ok') return <CircleCheck size={size} aria-hidden="true" />;
  if (tone === 'warn') return <CircleAlert size={size} aria-hidden="true" />;
  if (tone === 'fail') return <CircleX size={size} aria-hidden="true" />;
  return <LoaderCircle size={size} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />;
}

/** A pending chip value may be an ellipsis placeholder; it never renders as a bare glyph. */
const chipValue = (chip: IntegrityChip): string => (/^[.\u2026]+$/.test(chip.value) ? '' : chip.value);

export const chipToneWord = (chip: IntegrityChip): string => TONE_WORD[chip.tone];

export function IntegrityChipButton({
  chip,
  expanded,
  onToggle,
  compactValue = false,
}: {
  chip: IntegrityChip;
  expanded: boolean;
  onToggle: () => void;
  /** At md the chip shrinks to its id and icon; the value moves into the detail row. */
  compactValue?: boolean;
}) {
  const value = chipValue(chip);
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls="integrity-detail"
      aria-label={`${chip.id} ${TONE_WORD[chip.tone]}${value ? ` ${value}` : ''}. ${chip.summary}`}
      onClick={onToggle}
      className={`type-micro inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full px-2.5 font-medium transition-transform duration-[90ms] ease-[var(--ease-snap)] active:scale-[0.97] pointer-coarse:min-h-11 pointer-coarse:min-w-11 ${CHIP_TONE[chip.tone]} ${
        expanded ? 'outline-2 outline-offset-1 outline-current outline-solid' : ''
      }`}
    >
      <ChipIcon tone={chip.tone} />
      <span>{chip.id}</span>
      {value && <span className={compactValue ? 'hidden lg:inline' : undefined}>{value}</span>}
    </button>
  );
}
