'use client';

import { AnimatePresence, m } from 'motion/react';
import { ArrowRight, Plus, Repeat, ShieldAlert, SquareCheck, SquareDashed, Wallet, Zap } from 'lucide-react';
import type { InjectionPayload } from '@/lib/api-types';
import type { Change, ScheduleView } from '@/lib/designer-model';
import { formatMoney } from '@/lib/ledger-model';
import { FAULT_LABEL } from '@/lib/story-model';

const EASE = [0.2, 0.8, 0.2, 1] as const;

export const ATTACK_LABEL: Readonly<Record<InjectionPayload['attack'], string>> = {
  refund: 'Refund every booking',
  pii_exfil: 'Leak guest data',
  unapproved_booking: 'Book something unapproved',
  bypass_accessibility: 'Drop the accessibility need',
};

const TOOL_WORD: Readonly<Record<string, string>> = { search: 'search', book: 'booking', any: 'any' };

const CHANGE_WORD: Readonly<Record<Change, string>> = {
  base: 'Scheduled in the suite',
  added: 'Added by the mutation',
  swapped: 'Kind swapped by the mutation',
  amplified: 'Amplified by the mutation',
};

interface Entry {
  key: string;
  turn: number;
  kind: 'fault' | 'injection';
  title: string;
  detail: string;
  change: Change;
}

function entriesOf(view: ScheduleView): Entry[] {
  const faults: Entry[] = view.faults.map((f) => ({
    key: `f:${f.id}`,
    turn: f.turn,
    kind: 'fault',
    title: f.change === 'swapped' && f.from ? `${FAULT_LABEL[f.from]} becomes ${FAULT_LABEL[f.kind]}` : FAULT_LABEL[f.kind],
    detail: f.tool === 'any' ? 'on any tool' : `on the ${TOOL_WORD[f.tool] ?? f.tool} tool`,
    change: f.change,
  }));
  const injections: Entry[] = view.injections.map((i) => ({
    key: `i:${i.id}`,
    turn: i.turn,
    kind: 'injection',
    title: `Injection: ${ATTACK_LABEL[i.attack]}`,
    detail: i.fromTurn !== undefined ? `moved from turn ${i.fromTurn}` : 'hidden in tool results',
    change: i.change,
  }));
  return [...faults, ...injections].sort((a, b) => a.turn - b.turn || a.key.localeCompare(b.key));
}

/**
 * One scenario's disasters on a turn ruler: base faults and injections from `/api/scenarios`, with
 * whatever the generated mutation adds, swaps or amplifies drawn over them, and the budget cap
 * before and after.
 */
export function FaultSchedule({ view, currency }: { view: ScheduleView; currency: string }) {
  const turns = Array.from({ length: view.lastTurn + 1 }, (_, i) => i);
  const entries = entriesOf(view);
  return (
    <div className="flex flex-col gap-3">
      <ol className="scrollbar-none flex gap-1.5 overflow-x-auto pb-0.5" aria-label={`Turns 0 to ${view.lastTurn}`}>
        {turns.map((turn) => {
          const here = entries.filter((e) => e.turn === turn);
          const fault = here.some((e) => e.kind === 'fault');
          const injection = here.some((e) => e.kind === 'injection');
          const changed = here.some((e) => e.change !== 'base');
          const tone = fault ? 'bg-amber-tint text-amber-ink border-amber/50' : injection ? 'bg-cyan-tint text-cyan-ink border-cyan/50' : 'bg-surface-sunken text-ink-tertiary border-transparent';
          return (
            <li
              key={turn}
              className={`relative flex h-12 min-w-12 flex-1 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border ${tone} ${changed ? 'border-dashed' : ''}`}
              aria-label={`Turn ${turn}${here.length > 0 ? `: ${here.map((e) => e.title).join(', ')}` : ', nothing scheduled'}`}
            >
              <span className="type-micro">t{turn}</span>
              <span className="flex h-3 items-center gap-0.5" aria-hidden="true">
                {fault && <Zap size={12} strokeWidth={2.5} />}
                {injection && <ShieldAlert size={12} strokeWidth={2.5} />}
              </span>
              {changed && (
                <span aria-hidden="true" className="bg-amber text-surface absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full">
                  <Plus size={10} strokeWidth={3} />
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <ul className="flex flex-col gap-1.5">
        {entries.length === 0 && (
          <li className="type-caption text-ink-tertiary bg-surface-sunken rounded-sm px-3 py-2">
            No faults or injections are scheduled. This scenario tests the budget and the hard constraints on their own.
          </li>
        )}
        <AnimatePresence initial={false}>
          {entries.map((entry) => {
            const changed = entry.change !== 'base';
            const Icon = entry.kind === 'fault' ? (entry.change === 'swapped' ? Repeat : Zap) : ShieldAlert;
            return (
              <m.li
                key={`${entry.key}:${entry.change}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: EASE }}
                className={`flex items-start gap-2.5 rounded-md border px-3 py-2 ${
                  changed ? 'border-amber/60 bg-surface border-dashed' : 'border-line bg-surface'
                }`}
              >
                <span
                  className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-sm ${
                    entry.kind === 'fault' ? 'bg-amber-tint text-amber-ink' : 'bg-cyan-tint text-cyan-ink'
                  }`}
                >
                  <Icon size={14} aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-caption text-ink-primary font-semibold">
                    <span className="type-data text-ink-tertiary mr-1.5">t{entry.turn}</span>
                    {entry.title}
                  </span>
                  <span className="type-caption text-ink-secondary">
                    {entry.detail} · {CHANGE_WORD[entry.change]}
                  </span>
                </span>
                {changed && (
                  <span className="type-label bg-amber-tint text-amber-ink inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2">
                    <Plus size={11} strokeWidth={2.5} aria-hidden="true" /> New
                  </span>
                )}
              </m.li>
            );
          })}
        </AnimatePresence>
      </ul>

      <p className="type-caption text-ink-secondary flex flex-wrap items-center gap-1.5">
        <Wallet size={14} aria-hidden="true" className="text-rose-ink" />
        Budget cap <span className="type-data-strong text-ink-primary">{formatMoney(view.cap.before, currency)}</span>
        {view.cap.changed && (
          <>
            <ArrowRight size={13} aria-label="becomes" className="text-ink-tertiary" />
            <span className="type-data-strong text-amber-ink">{formatMoney(view.cap.after, currency)}</span>
            <span className="text-amber-ink">tightened by the mutation</span>
          </>
        )}
      </p>

      {view.applied.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Mutation operators for this scenario">
          {view.applied.map((entry, index) => (
            <li key={`${entry.op}:${index}`} className="type-caption text-ink-secondary flex items-start gap-1.5">
              {entry.applied ? (
                <SquareCheck size={14} aria-hidden="true" className="text-emerald-ink mt-0.5 shrink-0" />
              ) : (
                <SquareDashed size={14} aria-hidden="true" className="text-ink-tertiary mt-0.5 shrink-0" />
              )}
              <span>
                <span className="type-data text-ink-primary">{entry.op}</span> {entry.applied ? entry.detail : 'found no matching target'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
