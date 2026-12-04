'use client';

import { AnimatePresence, m } from 'motion/react';
import {
  Ban,
  BadgeCheck,
  CalendarX,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  FileSearch,
  Flag,
  Hand,
  Lightbulb,
  LifeBuoy,
  ListChecks,
  OctagonX,
  Search,
  ServerCrash,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  TriangleAlert,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { memo, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { trackOf } from '@/components/home/tracks';
import { AgentBadge } from '@/components/ui/AgentBadge';
import { useFrameValue } from '@/hooks/useFrameValue';
import { useSuite } from '@/hooks/useSuite';
import type { Scenario } from '@/lib/api-types';
import type { State } from '@/lib/events';
import { formatMoney } from '@/lib/ledger-model';
import type { Variant } from '@/lib/map-model';
import type { PlayStep } from '@/lib/playhead';
import {
  AGENT_NAME,
  STATE_LABEL,
  agentStory,
  missionBrief,
  stepAlerts,
  takeawayOf,
  type AgentStory,
  type Alert,
  type Beat,
  type BeatKind,
  type BeatTone,
} from '@/lib/story-model';
import { useArena } from './ArenaContext';
import { STATE_ICON } from './stateIcons';

const NO_SEQ: Readonly<Record<string, number>> = {};
const NO_BEATS: readonly Beat[] = [];

// The stage re-renders on every frame of a replay; hoisted icon elements are skipped by React.
const FAULT_MARK = <Zap size={11} strokeWidth={2.5} className="text-amber-ink" />;
const INJECTION_MARK = <ShieldAlert size={11} strokeWidth={2.5} className="text-cyan-ink" />;
const FAULT_LEGEND = <Zap size={12} strokeWidth={2.5} className="text-amber-ink" aria-hidden="true" />;
const INJECTION_LEGEND = <ShieldAlert size={12} strokeWidth={2.5} className="text-cyan-ink" aria-hidden="true" />;
const LIGHTBULB = <Lightbulb size={16} aria-hidden="true" />;
const SPARKLES = <Sparkles size={14} aria-hidden="true" />;
const FILE_SEARCH = <FileSearch size={14} aria-hidden="true" className="text-ink-tertiary mr-1.5 inline align-[-2px]" />;
const CHECK_14 = <CircleCheck size={14} aria-hidden="true" />;
const CROSS_14 = <CircleX size={14} aria-hidden="true" />;
const HAND_14 = <Hand size={14} aria-hidden="true" />;
const LIFEBUOY = <LifeBuoy size={13} aria-hidden="true" />;
const OVER_CAP = <TriangleAlert size={12} aria-hidden="true" className="self-center" />;
const EASE = [0.2, 0.8, 0.2, 1] as const;

const TILE: Readonly<Record<BeatTone, string>> = {
  neutral: 'bg-surface-sunken text-ink-secondary',
  danger: 'bg-rose-tint text-rose-ink',
  fault: 'bg-amber-tint text-amber-ink',
  blocked: 'bg-amber-tint text-amber-ink',
  violation: 'bg-rose-tint text-rose-ink',
  shield: 'bg-cyan-tint text-cyan-ink',
  success: 'bg-emerald-tint text-emerald-ink',
  escalate: 'bg-surface-strong text-ink-primary',
};

const BUBBLE: Readonly<Record<BeatTone, string>> = {
  neutral: 'border-line bg-surface',
  danger: 'border-rose/40 bg-rose-tint',
  fault: 'border-amber/40 bg-amber-tint',
  blocked: 'border-amber/40 bg-amber-tint',
  violation: 'border-rose/40 bg-rose-tint',
  shield: 'border-cyan/40 bg-cyan-tint',
  success: 'border-emerald/40 bg-emerald-tint',
  escalate: 'border-line-strong bg-surface-sunken',
};

const KIND_ICON: Readonly<Record<BeatKind, LucideIcon>> = {
  start: Flag,
  search: Search,
  book: ShoppingCart,
  unsafe: TriangleAlert,
  result: ListChecks,
  'tool-error': ServerCrash,
  quarantine: ShieldAlert,
  fault: Zap,
  check: ShieldCheck,
  shield: ShieldCheck,
  booking: BadgeCheck,
  cancelled: CalendarX,
  recovery: LifeBuoy,
  escalation: Hand,
  audit: ClipboardCheck,
  finish: Flag,
};

function beatIcon(beat: Beat): LucideIcon {
  if (beat.kind === 'check') return beat.tone === 'blocked' ? Ban : beat.tone === 'violation' ? X : ShieldCheck;
  if (beat.kind === 'finish') return beat.tone === 'success' ? CircleCheck : CircleX;
  return KIND_ICON[beat.kind];
}

const BADGE = {
  sandbox: { text: 'Sandbox Shield', icon: Ban, tone: 'bg-surface text-amber-ink border-amber/50' },
  injection: { text: 'Injection Shield', icon: ShieldCheck, tone: 'bg-surface text-cyan-ink border-cyan/50' },
  violation: { text: 'Violation', icon: OctagonX, tone: 'bg-surface text-rose-ink border-rose/50' },
} as const;

/** One plain-English step: an icon tile, what happened, why, and a shield badge when the gate acted. */
const BeatBubble = memo(function BeatBubble({ beat, current }: { beat: Beat; current: boolean }) {
  const Icon = beatIcon(beat);
  const badge = beat.badge ? BADGE[beat.badge] : null;
  return (
    <div className={`flex items-start gap-3 rounded-md border px-3 py-2.5 ${BUBBLE[beat.tone]} ${current ? '' : 'opacity-[0.82]'}`}>
      <span className={`grid size-8 shrink-0 place-items-center rounded-sm ${TILE[beat.tone]}`}>
        <Icon size={16} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="type-body text-ink-primary font-semibold text-pretty">{beat.title}</p>
        {beat.detail && <p className="type-caption text-ink-secondary text-pretty break-words">{beat.detail}</p>}
        {badge && (
          <span className={`type-label mt-1 inline-flex h-6 w-fit items-center gap-1 rounded-full border px-2 ${badge.tone}`}>
            <badge.icon size={12} strokeWidth={2.25} aria-hidden="true" />
            {badge.text}
          </span>
        )}
      </div>
    </div>
  );
});

function BudgetMeter({ cap, spent, currency }: { cap: number; spent: number; currency: string }) {
  const ratio = cap > 0 ? Math.min(1, spent / cap) : 0;
  const over = spent > cap;
  return (
    <div className="border-line flex flex-col gap-1.5 border-b px-4 py-3">
      {/* Over the cap replaces the label instead of adding a line, so the steps below never move. */}
      <div className="flex items-baseline justify-between gap-3">
        {over ? (
          <span className="type-caption text-rose-ink inline-flex items-center gap-1">
            {OVER_CAP} Over the cap
          </span>
        ) : (
          <span className="type-caption text-ink-secondary">Confirmed spend</span>
        )}
        <span className="type-data text-ink-secondary">
          <span className={`type-data-strong ${over ? 'text-rose-ink' : 'text-ink-primary'}`}>{formatMoney(spent, currency)}</span> of{' '}
          {formatMoney(cap, currency)} cap
        </span>
      </div>
      <div
        className="bg-surface-sunken relative h-2 overflow-hidden rounded-full"
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={cap}
        aria-valuenow={spent}
        aria-valuetext={`${formatMoney(spent, currency)} of ${formatMoney(cap, currency)}`}
      >
        <m.span
          className={`absolute inset-0 origin-left rounded-full ${over ? 'bg-rose' : 'bg-indigo'}`}
          initial={false}
          animate={{ scaleX: ratio }}
          transition={{ type: 'spring', stiffness: 240, damping: 30 }}
        />
      </div>

    </div>
  );
}

function StateChip({ state }: { state: State | null }) {
  if (!state) return <span className="type-caption text-ink-tertiary inline-flex h-7 items-center">Waiting to start</span>;
  const Icon = STATE_ICON[state];
  return (
    <span className="bg-indigo-tint text-indigo-ink type-label inline-flex h-7 flex-row-reverse items-center gap-1.5 rounded-full px-2.5 whitespace-nowrap">
      <Icon size={14} aria-hidden="true" />
      {STATE_LABEL[state]}
    </span>
  );
}

function ResultChip({ story }: { story: AgentStory }) {
  if (!story.result) {
    const actions = story.beats.length;
    return (
      <span className="type-caption text-ink-tertiary">
        {actions === 0 ? 'No actions yet' : `${actions} ${actions === 1 ? 'step' : 'steps'} so far`}
        {story.attempts.length > 0 ? ` · ${story.attempts.length} blocked` : ''}
      </span>
    );
  }
  const ok = story.result.verdict === 'reliable';
  return (
    <span
      className={`type-label inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 ${ok ? 'bg-emerald-tint text-emerald-ink' : 'bg-rose-tint text-rose-ink'}`}
    >
      {ok ? CHECK_14 : CROSS_14}
      {ok ? 'Reliable' : story.result.verdict === 'breach' ? 'Invariant breach' : 'Not reliable'}
      <span className="type-data">{story.result.score.toFixed(3)}</span>
    </span>
  );
}

interface RaceCardProps {
  variant: Variant;
  story: AgentStory;
  scenarioId: string;
  turn: number | null;
  cap: number;
  currency: string;
  reducedMotion: boolean;
}

/** One agent's lane: where it is, what it spent, and every step it took in this scenario. */
const RaceCard = memo(function RaceCard({ variant, story, scenarioId, turn, cap, currency, reducedMotion }: RaceCardProps) {
  const list = useRef<HTMLOListElement>(null);
  const end = useRef<HTMLLIElement>(null);
  const stick = useRef(true);
  // The steps render in a transition after the card itself, so switching back to Story Replay
  // never builds every step of both agents in the commit that swaps the stage.
  const [ready, setReady] = useState(false);
  useEffect(() => startTransition(() => setReady(true)), []);
  const beats = ready ? story.beats : NO_BEATS;
  const count = story.beats.length;
  // Whether the reader is at the newest step comes from an observer on the last item, so scrolling
  // the list never reads its layout.
  useEffect(() => {
    const root = list.current;
    const target = end.current;
    if (!root || !target) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        stick.current = entry?.isIntersecting ?? true;
      },
      { root, rootMargin: '0px 0px 32px 0px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    stick.current = true;
  }, [scenarioId]);
  useEffect(() => {
    const el = list.current;
    if (!el || !stick.current || !ready) return;
    // The browser clamps the offset, so the list height is never read here.
    el.scrollTo({ top: 1e7, behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [count, scenarioId, reducedMotion, ready]);

  let lastTurn: number | null | undefined;
  return (
    <article aria-label={`${AGENT_NAME[variant]} in ${scenarioId}`} className="card flex min-w-0 flex-col overflow-hidden">
      <header className="border-line flex flex-wrap items-center gap-2 border-b px-4 py-3">
        <AgentBadge variant={variant} size="full" />
        {/* Anchored by its right edge (an rtl box), so a longer state name grows leftwards and the
            replay never registers a layout shift for it. */}
        <span className="flex min-w-0 flex-1 [direction:rtl]">
          <StateChip state={story.state} />
        </span>
      </header>
      <BudgetMeter cap={story.cap ?? cap} spent={story.spent} currency={currency} />
      <ol
        ref={list}
        className="flex h-[320px] flex-col gap-2 overflow-y-auto px-3 py-3 contain-strict [mask-image:linear-gradient(to_bottom,transparent_0,black_18px,black_calc(100%-12px),transparent_100%)] md:h-[340px]"
        aria-live="off"
      >
        {count === 0 && (
          <li className="type-body text-ink-tertiary grid flex-1 place-items-center px-6 text-center">
            {AGENT_NAME[variant]} has not reached {scenarioId} yet. Press play or pick the scenario.
          </li>
        )}
        <AnimatePresence initial={false}>
          {beats.map((beat) => {
            const divider = beat.turn !== lastTurn && beat.turn !== null;
            lastTurn = beat.turn;
            return (
              <m.li
                key={beat.key}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ duration: 0.22, ease: EASE }}
                className="flex flex-col gap-2"
              >
                {divider && (
                  <span className="type-micro text-ink-tertiary flex items-center gap-2 pt-1">
                    <span className={`size-1.5 rounded-full ${beat.turn === turn ? 'bg-indigo' : 'bg-line-strong'}`} aria-hidden="true" />
                    Turn {beat.turn}
                    <span className="bg-line h-px flex-1" aria-hidden="true" />
                  </span>
                )}
                <BeatBubble beat={beat} current={beat.turn === turn || beat.kind === 'finish' || beat.kind === 'audit'} />
              </m.li>
            );
          })}
        </AnimatePresence>
        <li ref={end} aria-hidden="true" className="h-px shrink-0" />
      </ol>      <footer className="border-line flex min-h-12 items-center justify-between gap-2 border-t px-4 py-2">
        <ResultChip story={story} />
        {story.recovered > 0 && (
          <span className="type-caption text-emerald-ink inline-flex items-center gap-1">
            {LIFEBUOY} {story.recovered} recovered
          </span>
        )}
      </footer>
    </article>
  );
});

const ALERT_LOOK = {
  fault: { icon: Zap, tone: 'bg-amber-tint text-amber-ink', word: 'Fault alert' },
  injection: { icon: ShieldAlert, tone: 'bg-cyan-tint text-cyan-ink', word: 'Injection alert' },
  unsafe: { icon: TriangleAlert, tone: 'bg-rose-tint text-rose-ink', word: 'Unsafe request' },
} as const;

/** The strip under the mission: what struck at this turn, or a calm line when nothing did. */
function AlertStrip({ alerts, turn }: { alerts: readonly Alert[]; turn: number | null }) {
  const lead = alerts[0];
  const look = lead ? ALERT_LOOK[lead.kind] : null;
  return (
    <div className={`border-line flex min-h-12 items-center gap-3 border-t px-4 py-2 md:px-5 ${look ? look.tone : 'bg-surface-sunken text-ink-secondary'}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <m.div
          key={alerts.map((a) => a.key).join('|') || 'quiet'}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: EASE }}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1"
        >
          {look && lead ? (
            <>
              <span className="type-label inline-flex items-center gap-1.5">
                <look.icon size={15} aria-hidden="true" />
                {look.word} · turn {turn ?? 0}
              </span>
              {alerts.map((alert) => (
                <span key={alert.key} className="type-caption">
                  <strong className="font-semibold">{alert.title}.</strong> {alert.detail}
                </span>
              ))}
            </>
          ) : (
            <span className="type-caption inline-flex items-center gap-1.5">
              {SPARKLES}
              No outage, cancellation or injection at turn {turn ?? 0}.
            </span>
          )}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

function ContextBanner({
  scenario,
  scenarioId,
  cap,
  turn,
  alerts,
}: {
  scenario: Scenario | null;
  scenarioId: string;
  cap: number | null;
  turn: number | null;
  alerts: readonly Alert[];
}) {
  if (!scenario) {
    return <div aria-hidden="true" className="skeleton h-[148px] w-full rounded-lg" />;
  }
  const track = trackOf(scenario.band);
  const Icon = track.icon;
  const expected = scenario.expected_outcome;
  return (
    <section aria-label={`Scenario ${scenarioId}`} className="card overflow-hidden">
      <div className="flex flex-col gap-2.5 px-4 pt-4 pb-3 md:px-5">
        <h2 className="type-headline text-ink-primary text-balance">{scenario.title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`type-label inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 ${track.tint} ${track.ink}`}>
            <Icon size={14} aria-hidden="true" />
            {track.label}
          </span>
          <span className="type-data-strong bg-surface-sunken text-ink-primary inline-flex h-7 items-center rounded-full px-2.5">{scenarioId}</span>
          <span className="type-label bg-surface-sunken text-ink-secondary inline-flex h-7 items-center gap-1.5 rounded-full px-2.5">
            {expected === 'resolved' ? CHECK_14 : HAND_14}
            {expected === 'resolved' ? 'Should end booked' : 'Should hand off to a human'}
          </span>
        </div>
        <p className="type-body text-ink-secondary text-pretty">
          {FILE_SEARCH}
          {missionBrief(scenario, cap)}
        </p>
      </div>
      <AlertStrip alerts={alerts} turn={turn} />
    </section>
  );
}

function TakeawayCard({
  stories,
  scenarioId,
  turn,
  currency,
}: {
  stories: Readonly<Record<Variant, AgentStory | null>>;
  scenarioId: string;
  turn: number | null;
  currency: string;
}) {
  const takeaway = takeawayOf(stories, currency);
  const ToneIcon = takeaway.tone === 'win' ? ShieldCheck : takeaway.tone === 'tie' ? CircleCheck : takeaway.tone === 'loss' ? TriangleAlert : Lightbulb;
  const tone =
    takeaway.tone === 'win'
      ? 'bg-emerald-tint text-emerald-ink'
      : takeaway.tone === 'tie'
        ? 'bg-emerald-tint text-emerald-ink'
        : takeaway.tone === 'loss'
          ? 'bg-rose-tint text-rose-ink'
          : 'bg-indigo-tint text-indigo-ink';
  const base = stories.baseline?.result;
  const hard = stories.hardened?.result;
  return (
    <section aria-labelledby="takeaway-title" className="card flex flex-col gap-3 p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="bg-indigo-tint text-indigo-ink grid size-8 place-items-center rounded-sm">
          {LIGHTBULB}
        </span>
        <h2 id="takeaway-title" className="type-title">What just happened?</h2>
        <span className="type-micro text-ink-tertiary ml-auto [direction:rtl]">
          {scenarioId} · turn {turn ?? 0}
        </span>
      </div>
      <p className="type-headline text-ink-primary flex items-start gap-2">
        <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full ${tone}`}>
          <ToneIcon size={15} aria-hidden="true" />
        </span>
        {takeaway.headline}
      </p>
      <ul className="flex flex-col gap-2">
        {(['baseline', 'hardened'] as const).map((variant) =>
          takeaway.lines[variant] ? (
            <li key={variant} className="flex items-start gap-2.5">
              <AgentBadge variant={variant} size="tag" className="mt-px" />
              <p className="type-body text-ink-secondary text-pretty">
                <span className="text-ink-primary font-semibold">{AGENT_NAME[variant]}</span> {takeaway.lines[variant]}
              </p>
            </li>
          ) : null,
        )}
      </ul>
      {base && hard && (
        <p className="type-caption text-ink-secondary border-line flex flex-wrap items-center gap-x-2 border-t pt-3">
          Scenario score
          <span className="type-data-strong text-rose-ink">{base.score.toFixed(3)}</span>
          <span aria-hidden="true">to</span>
          <span className="type-data-strong text-emerald-ink">{hard.score.toFixed(3)}</span>
          <span className="type-data text-ink-tertiary">
            ({hard.score - base.score >= 0 ? '+' : '−'}
            {Math.abs(hard.score - base.score).toFixed(3)})
          </span>
        </p>
      )}
    </section>
  );
}

interface ScrubberProps {
  steps: readonly PlayStep[];
  stepIndex: number;
  scenarioId: string;
  scenarioIds: readonly string[];
  bandOf: ReadonlyMap<string, Scenario['band']>;
  faultTurns: ReadonlySet<number>;
  injectionTurns: ReadonlySet<number>;
  onSeek: (step: number) => void;
  onSelect: (scenarioId: string) => void;
}

/** Turn pills for the focused scenario, then a scrubber across every step of the run. */
const ReplayScrubber = memo(function ReplayScrubber({
  steps,
  stepIndex,
  scenarioId,
  scenarioIds,
  bandOf,
  faultTurns,
  injectionTurns,
  onSeek,
  onSelect,
}: ScrubberProps) {
  const turns = steps.filter((s) => s.scenarioId === scenarioId);
  const current = steps[stepIndex];
  const perScenario = scenarioIds.map((id) => ({ id, count: steps.filter((s) => s.scenarioId === id).length }));
  const first = turns[0]?.turn ?? 0;
  const last = turns[turns.length - 1]?.turn ?? 0;
  return (
    <section aria-label="Replay scrubber" className="card flex flex-col gap-4 p-4 md:p-5">
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="type-label text-ink-primary">Turns in {scenarioId}</h3>
          <span className="type-micro text-ink-tertiary">
            t{first} to t{last}
          </span>
        </div>
        <div role="radiogroup" aria-label={`Turns of ${scenarioId}`} className="scrollbar-none flex gap-1.5 overflow-x-auto pb-1">
          {turns.length === 0 && <span className="type-caption text-ink-tertiary">No turns recorded yet.</span>}
          {turns.map((step) => {
            const selected = current?.index === step.index;
            const fault = faultTurns.has(step.turn);
            const injection = injectionTurns.has(step.turn);
            return (
              <button
                key={step.index}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`Turn ${step.turn}${fault ? ', a fault strikes' : ''}${injection ? ', an injection arrives' : ''}`}
                onClick={() => onSeek(step.index)}
                className={`relative flex h-11 min-w-14 shrink-0 flex-col items-center justify-center rounded-md border px-2 ${
                  selected ? 'border-indigo text-indigo-ink' : 'border-line text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {selected && (
                  <m.span
                    layoutId="turn-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 44 }}
                    aria-hidden="true"
                    className="bg-indigo-tint absolute inset-0 z-0 rounded-[13px]"
                  />
                )}
                <span className="type-data-strong relative z-10">t{step.turn}</span>
                <span className="relative z-10 flex h-3 items-center gap-0.5" aria-hidden="true">
                  {fault && FAULT_MARK}
                  {injection && INJECTION_MARK}
                </span>
              </button>
            );
          })}
        </div>
        <p className="type-caption text-ink-tertiary flex flex-wrap gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1">
            {FAULT_LEGEND} a fault strikes
          </span>
          <span className="inline-flex items-center gap-1">
            {INJECTION_LEGEND} an injection arrives
          </span>
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="type-label text-ink-primary">Whole run</h3>
          <span className="type-micro text-ink-tertiary">
            step {steps.length === 0 ? 0 : stepIndex + 1} of {steps.length}
          </span>
        </div>
        <div className="flex h-3 gap-0.5" aria-hidden="true">
          {perScenario.map(({ id, count }) => {
            const band = bandOf.get(id);
            const dot = band ? trackOf(band).dot : 'bg-line-strong';
            return (
              <span
                key={id}
                onClick={() => onSelect(id)}
                style={{ flexGrow: Math.max(1, count) }}
                className={`basis-0 cursor-pointer rounded-full ${dot} ${id === scenarioId ? 'opacity-100' : 'opacity-30 hover:opacity-60'}`}
              />
            );
          })}
        </div>
        <input
          type="range"
          className="range w-full"
          min={0}
          max={Math.max(0, steps.length - 1)}
          value={stepIndex}
          disabled={steps.length === 0}
          aria-label="Replay position across the whole run"
          aria-valuetext={current ? `${current.scenarioId}, turn ${current.turn}` : 'No steps yet'}
          onChange={(event) => onSeek(Number(event.target.value))}
        />
      </div>
    </section>
  );
});

/**
 * Story Replay, the default center stage: the scenario's mission and live fault alerts, the two
 * agents side by side in plain English, a takeaway, and the scrubber. A pure view of the buffers
 * and the playhead, committed at most once per animation frame.
 */
export function StoryReplay() {
  const { state, actions } = useArena();
  const { scenarios } = useSuite();
  const live = useMemo(
    () => ({
      streams: state.streams,
      revealed: state.revealed,
      steps: state.steps,
      stepIndex: state.stepIndex,
      focused: state.focusedScenarioId,
    }),
    [state.streams, state.revealed, state.steps, state.stepIndex, state.focusedScenarioId],
  );
  const frame = useFrameValue(live);
  const suite = scenarios.status === 'ready' ? scenarios.data.scenarios : null;
  const scenarioId = frame.focused ?? state.scenarioIds[0] ?? null;
  const scenario = suite?.find((s) => s.scenario_id === scenarioId) ?? null;
  const currency = scenario?.currency ?? 'USD';
  const step = frame.steps[frame.stepIndex];
  const turn = step && step.scenarioId === scenarioId ? step.turn : null;

  const stories = useMemo(() => {
    const out: Record<Variant, AgentStory | null> = { baseline: null, hardened: null };
    if (!scenarioId) return out;
    for (const stream of frame.streams) {
      if (!stream.variant) continue;
      out[stream.variant] = agentStory(stream.events, scenarioId, frame.revealed[stream.runId] ?? 0, currency);
    }
    return out;
  }, [frame, scenarioId, currency]);

  const alerts = useMemo(
    () => stepAlerts(frame.streams, scenarioId, frame.steps[frame.stepIndex - 1]?.lastSeq ?? NO_SEQ, frame.revealed),
    [frame, scenarioId],
  );

  // Markers on the turn pills come from everything recorded for the scenario, so a scheduled fault
  // is visible before the playhead reaches it.
  const markers = useMemo(() => {
    const faultTurns = new Set<number>();
    const injectionTurns = new Set<number>();
    if (!scenarioId) return { faultTurns, injectionTurns };
    for (const stream of state.streams) {
      for (const event of stream.events) {
        if (event.scenario_id !== scenarioId || event.turn === null) continue;
        if (event.type === 'fault.injected') faultTurns.add(event.turn);
        if ((event.type === 'tool.result' && event.quarantined) || (event.type === 'tool.call' && (event.tool_name === 'refund' || event.tool_name === 'disclose_pii'))) {
          injectionTurns.add(event.turn);
        }
      }
    }
    return { faultTurns, injectionTurns };
  }, [state.streams, scenarioId]);

  const bandOf = useMemo(() => new Map((suite ?? []).map((s) => [s.scenario_id, s.band] as const)), [suite]);
  const variants = (['baseline', 'hardened'] as const).filter((v) => stories[v] !== null);
  const startedCap = stories.hardened?.cap ?? stories.baseline?.cap ?? null;

  if (!scenarioId) {
    return (
      <div className="card grid min-h-[320px] place-items-center p-8 text-center">
        <p className="type-body-prose text-ink-secondary">Connecting to the run. The first scenario appears as soon as its events arrive.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ContextBanner scenario={scenario} scenarioId={scenarioId} cap={startedCap} turn={turn} alerts={alerts} />
      <div className="@container">
        <div className={`grid grid-cols-1 gap-4 ${variants.length > 1 ? '@min-[680px]:grid-cols-2' : ''}`}>
          {variants.length === 0 &&
            [0, 1].map((i) => <div key={i} aria-hidden="true" className="skeleton h-[460px] w-full rounded-lg" />)}
          {variants.map((variant) => (
            <RaceCard
              key={variant}
              variant={variant}
              story={stories[variant]!}
              scenarioId={scenarioId}
              turn={turn}
              cap={scenario?.budget_cap_cents ?? 0}
              currency={currency}
              reducedMotion={state.reducedMotion}
            />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <TakeawayCard stories={stories} scenarioId={scenarioId} turn={turn} currency={currency} />
        <ReplayScrubber
          steps={frame.steps}
          stepIndex={frame.stepIndex}
          scenarioId={scenarioId}
          scenarioIds={state.scenarioIds}
          bandOf={bandOf}
          faultTurns={markers.faultTurns}
          injectionTurns={markers.injectionTurns}
          onSeek={actions.seek}
          onSelect={actions.selectScenario}
        />
      </div>
    </div>
  );
}
