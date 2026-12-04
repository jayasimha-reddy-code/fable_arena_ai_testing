'use client';

import { CircleAlert, CircleCheck, CircleX, Fingerprint, GitCompareArrows, LoaderCircle, Minus, RotateCcw, ShieldCheck, Shuffle, Waves } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { AgentBadge } from '@/components/ui/AgentBadge';
import { Message } from '@/components/ui/Message';
import { SlideOver } from '@/components/ui/SlideOver';
import type { ChipTone, IntegrityChip } from '@/lib/chips';
import { HISTORY_LABEL } from '@/lib/history';
import { summarizeAttribution } from '@/lib/integrity';
import { useArena, useArenaUi } from './ArenaContext';

const TONE: Readonly<Record<ChipTone, { icon: LucideIcon; tone: string; word: string }>> = {
  ok: { icon: CircleCheck, tone: 'bg-emerald-tint text-emerald-ink', word: 'Verified' },
  warn: { icon: CircleAlert, tone: 'bg-amber-tint text-amber-ink', word: 'Note' },
  fail: { icon: CircleX, tone: 'bg-rose-tint text-rose-ink', word: 'Failed' },
  pending: { icon: LoaderCircle, tone: 'bg-surface-sunken text-ink-secondary', word: 'Recorded' },
};

const HASH_WORD = { ok: 'matches', mismatch: 'does not match', pending: 'computing…', unavailable: 'needs a secure context' } as const;

function Section({
  chip,
  icon: Icon,
  title,
  plain,
  children,
}: {
  chip: IntegrityChip | undefined;
  icon: LucideIcon;
  title: string;
  plain: string;
  children?: ReactNode;
}) {
  const look = TONE[chip?.tone ?? 'pending'];
  const settled = chip?.tone === 'pending' && !['…', 'waiting'].includes(chip.value) && !chip.value.startsWith('counting');
  const StateIcon = settled ? Minus : look.icon;
  return (
    <section className="border-line flex flex-col gap-2 border-b px-4 py-4 last:border-b-0" aria-label={title}>
      <div className="flex items-center gap-2">
        <span className="bg-surface-sunken text-ink-primary grid size-8 shrink-0 place-items-center rounded-sm">
          <Icon size={16} aria-hidden="true" />
        </span>
        <h3 className="type-title min-w-0 flex-1">{title}</h3>
        <span className={`type-label inline-flex h-6 items-center gap-1 rounded-full px-2 ${look.tone}`}>
          <StateIcon size={12} strokeWidth={2.25} aria-hidden="true" className={!settled && chip?.tone === 'pending' ? 'animate-spin' : undefined} />
          {chip?.tone === 'pending' && chip.value !== '…' ? chip.value : look.word}
        </span>
      </div>
      <p className="type-caption text-ink-secondary text-pretty">{plain}</p>
      {chip && (
        <p className="type-caption text-ink-primary text-pretty">
          <Message text={chip.summary} />
        </p>
      )}
      {children}
    </section>
  );
}

/**
 * The run-level proof, in plain words first: P5 the replay hash, P6 the mutation, P7 the gapless
 * stream and the client SHA-256 recompute, P8 the diff attribution. The codes live here, not in
 * the race bar.
 */
export function ProofSheet() {
  const { state, actions } = useArena();
  const ui = useArenaUi();
  const chip = (id: IntegrityChip['id']) => state.chips.find((c) => c.id === id);
  const p8 = state.report ? summarizeAttribution(state.report) : null;
  const started = state.runStarted;

  return (
    <SlideOver
      id="proof-sheet"
      open={ui.proofOpen}
      onClose={() => ui.setProofOpen(false)}
      title="Proof of record (P5–P8)"
      description="Four checks your browser runs against the recorded trace."
      icon={ShieldCheck}
      iconTone="bg-emerald-tint text-emerald-ink"
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        {started && (
          <p className="type-micro text-ink-secondary border-line border-b px-4 py-3">
            seed {started.seed} · {started.mode} · {started.suite_version} · chaos {started.chaos_rate.toFixed(2)} ·{' '}
            {started.mutation ? `${started.mutation.ops.length} mutation ops` : 'no mutation'}
          </p>
        )}

        <Section chip={chip('P5')} icon={Fingerprint} title="P5 · Replay hash" plain="The fingerprint of every decision in the run. The same seed and config must always produce the same hash.">
          <ul className="flex flex-col gap-2">
            {state.streams.map((s) => (
              <li key={s.runId} className="flex flex-col gap-1">
                <span className="flex items-center gap-2">
                  {s.variant && <AgentBadge variant={s.variant} size="tag" />}
                  <span className="type-micro text-ink-tertiary">{s.runId}</span>
                </span>
                <code className="type-micro text-ink-primary bg-surface-sunken rounded-xs px-2 py-1 break-all">
                  {s.finished?.trace_hash ?? 'pending until the run finishes'}
                </code>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              className="btn btn-secondary !h-9"
              disabled={state.verify.status === 'starting' || state.verify.status === 'running' || !started}
              onClick={() => void actions.verifyReplay()}
            >
              <RotateCcw size={15} aria-hidden="true" />
              Verify replay
            </button>
            <span className="type-caption text-ink-tertiary">
              {state.verify.status === 'running'
                ? 'New runs are replaying with identical parameters.'
                : state.verify.status === 'error'
                  ? state.verify.message
                  : `Starts new runs with the same seed and config, then compares hashes ${HISTORY_LABEL}.`}
            </span>
          </div>
        </Section>

        <Section chip={chip('P6')} icon={Shuffle} title="P6 · Mutation status" plain="Whether each generated fault operator actually changed a scenario, or found nothing to change.">
          {(chip('P6')?.detail.length ?? 0) > 0 && (
            <ul className="type-micro text-ink-secondary flex max-h-40 flex-col gap-0.5 overflow-y-auto">
              {chip('P6')!.detail.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </Section>

        <Section chip={chip('P7')} icon={Waves} title="P7 · Stream integrity" plain="Every event arrived exactly once and in order, and your browser re-hashed them with SHA-256 to match the recorded hash.">
          <ul className="flex flex-col gap-1.5">
            {state.streams.map((s) => (
              <li key={s.runId} className="type-caption text-ink-secondary flex flex-wrap items-center gap-x-3 gap-y-1">
                {s.variant && <AgentBadge variant={s.variant} size="tag" />}
                <span>
                  <span className="type-data-strong text-ink-primary">{s.events.length}</span> events
                </span>
                <span>{s.gap ? `gap ${s.gap.from} to ${s.gap.to}` : 'seq gapless'}</span>
                <span>SHA-256 {HASH_WORD[s.hash]}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section chip={chip('P8')} icon={GitCompareArrows} title="P8 · Diff attribution" plain="Every score change between the agents should point to the constraint check that caused it.">
          {p8 && p8.unattributed.length > 0 && (
            <div className="bg-amber-tint text-amber-ink flex flex-col gap-1 rounded-sm px-3 py-2">
              <p className="type-caption font-semibold">
                {p8.unattributed.length} of {p8.nonzero} changes have no attribution row
              </p>
              <ul className="type-micro">
                {p8.unattributed.map((u) => (
                  <li key={`${u.scenarioId}:${u.dimension}`}>
                    {u.scenarioId} · {u.dimension}
                  </li>
                ))}
              </ul>
              {p8.unattributed.some((u) => u.scenarioId === 'S14') && (
                <p className="type-caption">
                  The S14 efficiency change is a known open finding: the backend does not record an attribution for it yet, so this
                  note stays until it does.
                </p>
              )}
            </div>
          )}
        </Section>
      </div>
    </SlideOver>
  );
}
