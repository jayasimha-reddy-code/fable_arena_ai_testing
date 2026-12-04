'use client';

import { m } from 'motion/react';
import { ArrowRight, Plus } from 'lucide-react';
import { AppliedIcon, FaultIcon, InjectionIcon } from '@/components/ui/StatusIcons';
import { formatMoney } from '@/lib/ledger-model';
import type { Change, ScheduleView } from '@/lib/designer-model';

/** Changed markers crossfade in over 180ms; unchanged base markers are static. */
const FADE_IN = { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] } as const;

const CHANGE_WORD: Record<Change, string> = {
  base: '',
  added: 'added by the mutation',
  swapped: 'kind swapped by the mutation',
  amplified: 'amplified by the mutation',
};

function Mark({
  kind,
  text,
  change,
  note,
}: {
  kind: 'fault' | 'injection';
  text: string;
  change: Change;
  note: string;
}) {
  const changed = change !== 'base';
  const label = `${note}${changed ? `, ${CHANGE_WORD[change]}` : ''}`;
  const Icon = kind === 'fault' ? FaultIcon : InjectionIcon;
  return (
    <m.span
      // The key carries the change, so a marker that becomes "added" or "swapped" fades in afresh.
      key={`${text}:${change}`}
      initial={changed ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      transition={FADE_IN}
      aria-label={label}
      className={`type-micro flex min-w-0 items-center gap-1 rounded-xs px-1 ${
        changed
          ? 'border-amber text-amber-ink border'
          : 'text-ink-secondary border border-transparent'
      }`}
    >
      <span aria-hidden="true" className="flex shrink-0 items-center">
        {change === 'added' && <Plus size={10} strokeWidth={2.5} />}
        <Icon className={kind === 'fault' ? 'text-amber-ink' : 'text-cyan-ink'} />
      </span>
      <span className="truncate">{text}</span>
    </m.span>
  );
}

/**
 * The turn ruler of one scenario: base faults (a diamond with its kind) and injections (a star
 * with its attack) from `/api/scenarios`, with the generated mutation drawn over them. Added
 * faults carry an amber outline and a plus, swapped kinds read `A → B`, amplified injections are
 * outlined, and the budget cap shows before and after.
 */
export function ScheduleRuler({ view, currency }: { view: ScheduleView; currency: string }) {
  const turns = Array.from({ length: view.lastTurn + 1 }, (_, i) => i);
  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden">
        <ol
          className="border-line-strong grid border-t"
          style={{ gridTemplateColumns: `repeat(${turns.length}, minmax(0, 1fr))` }}
          aria-label={`Turns 0 to ${view.lastTurn}`}
        >
          {turns.map((turn) => {
            const faults = view.faults.filter((f) => f.turn === turn);
            const injections = view.injections.filter((i) => i.turn === turn);
            return (
              <li key={turn} className="border-line flex min-h-16 min-w-0 flex-col gap-1 border-r px-1 py-1 last:border-r-0">
                <span className="type-micro text-ink-tertiary">{turn}</span>
                {faults.map((fault) => (
                  <Mark
                    key={fault.id}
                    kind="fault"
                    text={fault.change === 'swapped' ? `${fault.from} \u2192 ${fault.kind}` : fault.kind}
                    change={fault.change}
                    note={`Fault ${fault.id}, ${fault.kind}, tool ${fault.tool}, turn ${fault.turn}`}
                  />
                ))}
                {injections.map((injection) => (
                  <Mark
                    key={injection.id}
                    kind="injection"
                    text={injection.attack}
                    change={injection.change}
                    note={`Injection ${injection.id}, ${injection.attack}, turn ${injection.turn}${
                      injection.fromTurn !== undefined ? `, was turn ${injection.fromTurn}` : ''
                    }`}
                  />
                ))}
              </li>
            );
          })}
        </ol>
      </div>

      <p className="type-data text-ink-secondary flex flex-wrap items-center gap-1.5">
        cap {formatMoney(view.cap.before, currency)}
        {view.cap.changed ? (
          <>
            <ArrowRight size={13} aria-label="to" className="text-ink-tertiary" />
            <m.span
              key={view.cap.after}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={FADE_IN}
              className="text-amber-ink"
            >
              {formatMoney(view.cap.after, currency)}
            </m.span>
          </>
        ) : null}
      </p>

      {view.applied.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Applied mutations">
          {view.applied.map((entry, index) => (
            <li key={`${entry.op}:${index}`} className="type-micro text-ink-secondary flex items-center gap-1">
              <span className="text-amber-ink" aria-hidden="true">
                <AppliedIcon state={entry.applied ? 'applied' : 'unmatched'} />
              </span>
              <span>{entry.op}</span>
              <span className="text-ink-tertiary">
                {entry.applied ? entry.detail : 'no matching target'}
              </span>
              <span className="sr-only">{entry.applied ? 'applied' : 'not applied'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
