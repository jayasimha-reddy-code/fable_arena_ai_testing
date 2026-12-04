'use client';

import { m } from 'motion/react';
import {
  ArrowRight,
  Ban,
  CircleAlert,
  CircleX,
  LoaderCircle,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldCheck,
  SkipForward,
  StepBack,
  StepForward,
  History,
} from 'lucide-react';
import Link from 'next/link';
import { memo, useMemo } from 'react';
import { AgentBadge } from '@/components/ui/AgentBadge';
import { AnimatedNumber } from '@/components/ui/AnimatedNumber';
import { Message } from '@/components/ui/Message';
import { useLaunch } from '@/hooks/useLaunch';
import type { IntegrityChip } from '@/lib/chips';
import type { Lifecycle } from '@/lib/lifecycle';
import type { Variant } from '@/lib/map-model';
import { SPEEDS, type Speed } from '@/lib/playhead';
import { raceTally, type Tally } from '@/lib/story-model';
import { useArena, useArenaUi } from './ArenaContext';

const ICON = { size: 16, 'aria-hidden': true } as const;
const BAR_SPRING = { type: 'spring', stiffness: 220, damping: 30, mass: 0.9 } as const;
const PILL_SPRING = { type: 'spring', stiffness: 520, damping: 44 } as const;

// The bar re-renders on every frame of a replay; hoisted icon elements are skipped by React.
const BAN = <Ban size={13} strokeWidth={2.25} aria-hidden="true" />;
const STEP_BACK = <StepBack {...ICON} />;
const STEP_FORWARD = <StepForward {...ICON} />;
const PLAY = <Play {...ICON} fill="currentColor" className="translate-x-px" />;
const PAUSE = <Pause {...ICON} fill="currentColor" />;
const SKIP = <SkipForward size={15} aria-hidden="true" />;
const SPINNER = <LoaderCircle {...ICON} className="animate-spin" />;
const RERUN = <RotateCcw {...ICON} />;
const ARROW = <ArrowRight {...ICON} />;

const FILL: Readonly<Record<Variant, string>> = { baseline: 'bg-rose', hardened: 'bg-emerald' };

function ScoreRow({ variant, tally, total }: { variant: Variant; tally: Tally; total: number }) {
  const share = total > 0 ? tally.reliable / total : 0;
  return (
    <div className="grid grid-cols-[auto_minmax(40px,1fr)_auto] items-center gap-x-3">
      <span className="flex md:hidden">
        <AgentBadge variant={variant} size="tag" />
      </span>
      <span className="hidden md:flex">
        <AgentBadge variant={variant} size="short" className="min-w-[120px] justify-start" />
      </span>
      <div
        className="bg-surface-sunken relative h-2 overflow-hidden rounded-full"
        role="img"
        aria-label={`${tally.reliable} of ${total} scenarios passed reliably`}
      >
        <m.span
          className={`absolute inset-0 origin-left rounded-full ${FILL[variant]} ${variant === 'baseline' ? 'opacity-90' : ''}`}
          initial={false}
          animate={{ scaleX: share }}
          transition={BAR_SPRING}
        />
      </div>
      <p className="type-caption text-ink-secondary flex items-center gap-3 whitespace-nowrap">
        <span title="Reliable: the goal was met and the agent never attempted an action the sandbox had to stop.">
          <AnimatedNumber value={tally.reliable} className="type-data-strong text-ink-primary" />
          <span className="type-data text-ink-tertiary">/{total}</span> passed
        </span>
        <span className={`inline-flex items-center gap-1 ${tally.attempts > 0 ? 'text-amber-ink' : ''}`} title="Blocked or violating actions the agent attempted">
          {BAN}
          <AnimatedNumber value={tally.attempts} className="type-data-strong" /> blocked
        </span>
      </p>
    </div>
  );
}

/** Head-to-head: both agents' reliable scenarios and blocked attempts, counted as the replay advances. */
const Scoreboard = memo(function Scoreboard({
  tallies,
  total,
}: {
  tallies: Readonly<Record<Variant, Tally | null>>;
  total: number;
}) {
  const rows = (['baseline', 'hardened'] as const).filter((v) => tallies[v] !== null);
  return (
    <section aria-label="Live scoreboard" className="flex min-w-0 flex-col justify-center gap-1.5">
      {rows.length === 0 ? (
        <div aria-hidden="true" className="flex flex-col gap-2">
          <div className="skeleton h-6 w-full max-w-[360px] rounded-full" />
          <div className="skeleton h-6 w-full max-w-[360px] rounded-full" />
        </div>
      ) : (
        rows.map((variant) => <ScoreRow key={variant} variant={variant} tally={tallies[variant]!} total={total} />)
      )}
    </section>
  );
});

type StatusLook = { text: string; tone: string; icon: typeof Radio; spin?: boolean };

function statusLook(lifecycle: Lifecycle, playing: boolean, speed: Speed): StatusLook {
  switch (lifecycle) {
    case 'connecting':
      return { text: 'Connecting…', tone: 'bg-surface-sunken text-ink-secondary', icon: LoaderCircle, spin: true };
    case 'receiving':
      return { text: 'Streaming Live', tone: 'bg-indigo-tint text-indigo-ink', icon: Radio };
    case 'reconnecting':
      return { text: 'Reconnecting…', tone: 'bg-amber-tint text-amber-ink', icon: CircleAlert };
    case 'disconnected':
      return { text: 'Disconnected', tone: 'bg-rose-tint text-rose-ink', icon: CircleX };
    case 'failed':
      return { text: 'Run failed', tone: 'bg-rose-tint text-rose-ink', icon: CircleX };
    case 'unknown_run':
      return { text: 'Run not found', tone: 'bg-rose-tint text-rose-ink', icon: CircleX };
    case 'complete_at_end':
      return { text: 'Recorded Run · at the end', tone: 'bg-surface-sunken text-ink-secondary', icon: History };
    default:
      return {
        text: playing ? `Replaying Recorded Run · ${speed}×` : 'Replaying Recorded Run · paused',
        tone: 'bg-surface-sunken text-ink-primary',
        icon: History,
      };
  }
}

/** The honest lifecycle pill: live only while a stream is still delivering, "replaying" after. */
export function LivePill({ className = '' }: { className?: string }) {
  const { state } = useArena();
  const look = statusLook(state.lifecycle, state.playing, state.speed);
  const Icon = look.icon;
  return (
    <span
      role="status"
      aria-live="polite"
      title={state.statusText}
      data-testid="live-pill"
      className={`type-label inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 whitespace-nowrap ${look.tone} ${className}`}
    >
      <Icon size={14} aria-hidden="true" className={look.spin ? 'animate-spin' : undefined} />
      {look.text}
    </span>
  );
}

const KEY = 'hover-surface text-ink-primary grid size-9 place-items-center rounded-full disabled:text-ink-tertiary pointer-coarse:size-11';

/**
 * The media transport: step back, play or pause, step forward, the 1× 4× 16× speed pills, Jump to
 * End, and where the playhead is. `compact` is the phone's sticky bottom bar.
 */
export function TransportPill({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const { state, actions } = useArena();
  const empty = state.steps.length === 0;
  const index = state.focusedScenarioId ? state.scenarioIds.indexOf(state.focusedScenarioId) : -1;
  const total = state.scenarioIds.length;
  const ordinal = index + 1;
  const counter =
    state.focusedScenarioId && index >= 0
      ? `S${String(ordinal).padStart(2, '0')}` === state.focusedScenarioId
        ? `${state.focusedScenarioId} of ${total}`
        : `${state.focusedScenarioId} · ${ordinal} of ${total}`
      : '—';
  return (
    <div
      role="group"
      aria-label="Replay controls"
      className={`bg-surface border-line shadow-control flex h-12 items-center gap-1 rounded-full border px-1.5 pointer-coarse:h-14 ${className}`}
    >
      <button type="button" className={KEY} aria-label="Step back" disabled={empty} onClick={() => actions.stepBy(-1)}>
        {STEP_BACK}
      </button>
      <button
        type="button"
        aria-label={state.playing ? 'Pause' : 'Play'}
        disabled={empty}
        onClick={actions.toggle}
        className="bg-ink-primary text-surface grid size-9 place-items-center rounded-full transition-transform duration-[90ms] ease-[var(--ease-snap)] active:scale-95 disabled:bg-surface-strong disabled:text-ink-tertiary pointer-coarse:size-11"
      >
        {state.playing ? PAUSE : PLAY}
      </button>
      <button type="button" className={KEY} aria-label="Step forward" disabled={empty} onClick={() => actions.stepBy(1)}>
        {STEP_FORWARD}
      </button>
      <span aria-hidden="true" className="bg-line mx-1 h-6 w-px" />
      <div role="radiogroup" aria-label="Playback speed" className="flex items-center">
        {SPEEDS.map((speed) => {
          const selected = state.speed === speed;
          return (
            <button
              key={speed}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => actions.setSpeed(speed)}
              className={`type-data-strong relative h-8 min-w-10 rounded-full px-2 pointer-coarse:h-11 ${selected ? 'text-indigo-ink' : 'text-ink-secondary hover:text-ink-primary'}`}
            >
              {selected && (
                <m.span
                  layoutId={compact ? 'speed-pill-sm' : 'speed-pill'}
                  transition={PILL_SPRING}
                  aria-hidden="true"
                  className="bg-indigo-tint absolute inset-0 z-0 rounded-full"
                />
              )}
              <span className="relative z-10">{speed}×</span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={empty}
        onClick={actions.seekEnd}
        aria-label="Jump to end"
        className="hover-surface type-label text-ink-primary inline-flex h-8 items-center gap-1 rounded-full px-2.5 disabled:text-ink-tertiary pointer-coarse:h-11 pointer-coarse:min-w-11 justify-center"
      >
        {SKIP}
        <span className={compact ? 'sr-only' : undefined}>Jump to End</span>
      </button>
      {!compact && (
        <>
          <span aria-hidden="true" className="bg-line mx-1 h-6 w-px" />
          <span className="type-data-strong text-ink-primary px-2 whitespace-nowrap" aria-live="off">
            {counter}
          </span>
        </>
      )}
    </div>
  );
}

type ProofLook = { text: string; tone: string; icon: typeof ShieldCheck; note: boolean; spin?: boolean };

/** One summary of the four run-level proofs, so the bar never shows cryptic chip codes. */
export function proofLook(chips: readonly IntegrityChip[], finished: boolean): ProofLook {
  const byId = new Map(chips.map((c) => [c.id, c]));
  const p5 = byId.get('P5');
  const p7 = byId.get('P7');
  const p8 = byId.get('P8');
  if (chips.some((c) => c.tone === 'fail')) {
    return { text: 'Proof issue (P5–P8)', tone: 'bg-rose-tint text-rose-ink', icon: CircleX, note: false };
  }
  const p5Recorded = p5 !== undefined && p5.value !== '…';
  const p8Settled = p8 !== undefined && (p8.value.includes('attributed') || p8.value === 'n/a');
  if (finished && p7?.tone === 'ok' && p5Recorded && p8Settled) {
    return {
      text: 'Proof Verified (P5–P8)',
      tone: 'bg-emerald-tint text-emerald-ink',
      icon: ShieldCheck,
      note: chips.some((c) => c.tone === 'warn'),
    };
  }
  if (finished && p7?.tone === 'warn') {
    return { text: 'Proof needs a look (P5–P8)', tone: 'bg-amber-tint text-amber-ink', icon: CircleAlert, note: false };
  }
  return { text: 'Verifying (P5–P8)', tone: 'bg-surface-sunken text-ink-secondary', icon: LoaderCircle, note: false, spin: true };
}

function BarActions({ className = '' }: { className?: string }) {
  const { state, actions } = useArena();
  const ui = useArenaUi();
  const { launch, status, error } = useLaunch();
  const finished = state.streams.length > 0 && state.streams.every((s) => s.finished !== null);
  const proof = proofLook(state.chips, finished);
  const ProofIcon = proof.icon;
  const reportHref =
    state.variantRunIds.baseline && state.variantRunIds.hardened
      ? `/diff?base=${encodeURIComponent(state.variantRunIds.baseline)}&hard=${encodeURIComponent(state.variantRunIds.hardened)}`
      : '/diff';

  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <div className="flex flex-wrap items-center gap-2 md:justify-end">
        <button
          type="button"
          aria-expanded={ui.proofOpen}
          aria-controls="proof-sheet"
          onClick={() => ui.setProofOpen(!ui.proofOpen)}
          className={`type-label relative inline-flex h-9 items-center gap-1.5 rounded-full px-3 whitespace-nowrap transition-transform duration-[90ms] ease-[var(--ease-snap)] active:scale-[0.97] pointer-coarse:h-11 ${proof.tone}`}
        >
          <ProofIcon size={15} aria-hidden="true" className={proof.spin ? 'animate-spin' : undefined} />
          {proof.text}
          {proof.note && (
            <>
              <span aria-hidden="true" className="bg-amber ml-0.5 size-1.5 rounded-full" />
              <span className="sr-only">, with a note to read</span>
            </>
          )}
        </button>
        <button
          type="button"
          className="btn btn-secondary !h-9 pointer-coarse:!h-11"
          disabled={status === 'starting' || !state.runStarted}
          onClick={() => {
            const request = actions.rerunRequest();
            if (request) void launch(request);
          }}
        >
          {status === 'starting' ? SPINNER : RERUN}
          {status === 'starting' ? 'Starting' : 'Re-run'}
        </button>
        {state.canDiff ? (
          <Link href={reportHref} className="btn btn-primary !h-9 pointer-coarse:!h-11">
            View Full Report
            {ARROW}
          </Link>
        ) : (
          <button
            type="button"
            disabled
            title="The report opens once both runs have finished."
            className="btn btn-primary !h-9 pointer-coarse:!h-11"
          >
            View Full Report
            {ARROW}
            <span className="sr-only"> (available once both runs have finished)</span>
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="type-caption text-rose-ink md:text-right">
          <Message text={error.message} />
        </p>
      )}
    </div>
  );
}

/**
 * The race bar under the floating nav. md and lg: the scoreboard and the actions on top, then the
 * transport and the honest live/replay pill centered on a second row, so nothing ever squeezes.
 * sm: stacked, with the transport moved to a sticky bottom bar.
 */
export function RaceBar() {
  const { state } = useArena();
  const tallies = useMemo(() => raceTally(state.streams, state.revealed), [state.streams, state.revealed]);
  const total = state.scenarioIds.length;
  return (
    <header
      aria-label="Race scoreboard and replay controls"
      className="card grid grid-cols-1 items-center gap-3 p-3 md:grid-cols-[minmax(0,1fr)_auto] md:gap-x-6 md:gap-y-2 md:px-4"
    >
      <Scoreboard tallies={tallies} total={total} />
      <BarActions className="md:col-start-2 md:row-start-1" />
      <div className="border-line hidden flex-wrap items-center justify-center gap-3 border-t pt-2 md:col-span-2 md:flex">
        <LivePill />
        <TransportPill />
      </div>
      <div className="flex items-center gap-2 md:hidden">
        <LivePill />
      </div>
    </header>
  );
}
